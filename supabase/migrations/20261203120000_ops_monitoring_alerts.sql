-- F-07: operational alerts (and the backup log used by F-01).
--
-- ops_check() runs every 10 minutes from pg_cron:
--   1. classifies the run-due ticks (F-05),
--   2. evaluates the conditions below,
--   3. keeps ONE row per alert key in ops_alerts (dedup): open -> still open (counter, last_seen) -> resolved,
--   4. sends a JSON webhook for new alerts, again every 6 hours while open, and once when resolved.
-- The webhook URL is read from Vault (name 'mahalli_alert_webhook'). Without it nothing is sent and the
-- alerts are only visible in ops_alerts. Sending is fire-and-forget through pg_net and wrapped in an
-- exception handler: an alert that cannot be delivered never breaks ops_check or any business operation.
-- Payloads carry categories, counts and campaign/business ids only: no customer names, phones or secrets.

create table if not exists public.ops_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.ops_settings enable row level security;
revoke all on public.ops_settings from anon, authenticated;
insert into public.ops_settings(key, value) values
  ('alert_renotify_hours', '6'::jsonb),
  ('alerts_enabled', 'true'::jsonb)
on conflict (key) do nothing;

create table if not exists public.ops_backup_runs (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  status text not null check (status in ('ok', 'failed')),
  kind text not null default 'logical' check (kind in ('logical', 'restore_test')),
  detail jsonb   -- sizes, checksums, row counts; never credentials
);
create index if not exists ops_backup_runs_idx on public.ops_backup_runs(created_at desc);
alter table public.ops_backup_runs enable row level security;
revoke all on public.ops_backup_runs from anon, authenticated;

-- called by the backup job (service role / postgres) after it has verified its own output
create or replace function public.ops_record_backup(p_status text, p_kind text default 'logical', p_detail jsonb default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare rid bigint;
begin
  insert into public.ops_backup_runs(status, kind, detail) values (p_status, p_kind, p_detail) returning id into rid;
  return rid;
end $$;

create table if not exists public.ops_alerts (
  key text primary key,
  category text not null,
  severity text not null check (severity in ('critical', 'warning', 'info')),
  message text not null check (char_length(message) <= 300),
  detail jsonb,
  state text not null default 'open' check (state in ('open', 'resolved')),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  occurrences int not null default 1,
  notified_at timestamptz,
  notify_count int not null default 0,
  resolved_at timestamptz,
  resolved_notified boolean not null default false
);
alter table public.ops_alerts enable row level security;
revoke all on public.ops_alerts from anon, authenticated;

-- every condition that is true right now. Thresholds are deliberately conservative to avoid noise.
create or replace function public._ops_conditions()
returns table(key text, category text, severity text, message text, detail jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare bad int; outs text[]; n int; last_tick timestamptz; ever boolean;
begin
  -- run-due ticks: 2 of the last 3 real ticks failed (a skipped tick = a run was still busy, not a failure)
  select count(*) filter (where t.outcome in ('failed', 'non_2xx', 'timeout', 'http_error', 'no_response', 'enqueue_failed')),
         array_agg(t.outcome order by t.created_at desc)
    into bad, outs
    from (select outcome, created_at from public.ops_cron_ticks
          where job = 'run-due' and classified_at is not null and outcome <> 'skipped'
          order by created_at desc limit 3) t;
  if bad >= 2 then
    return query select 'cron.run_due.failing', 'cron', 'critical',
      format('run-due worker failed in %s of the last 3 runs', bad), jsonb_build_object('outcomes', outs);
  end if;
  -- partial runs (some cards or messages failed) three times in a row
  select count(*) into n from (select outcome from public.ops_cron_ticks
      where job = 'run-due' and classified_at is not null and outcome <> 'skipped'
      order by created_at desc limit 3) t where t.outcome = 'partial';
  if n = 3 then
    return query select 'cron.run_due.partial', 'cron', 'warning',
      'run-due finished with failures in each of the last 3 runs'::text, null::jsonb;
  end if;
  -- the job itself stopped ticking (only once it has ticked at least once)
  select max(created_at), count(*) > 0 into last_tick, ever from public.ops_cron_ticks where job = 'run-due';
  if ever and last_tick < now() - interval '20 minutes' then
    return query select 'cron.run_due.missing', 'cron', 'critical',
      'no run-due tick for more than 20 minutes'::text, jsonb_build_object('last_tick', last_tick);
  end if;
  -- runs that crashed or were killed by the platform time limit
  select count(*) into n from public.ops_worker_runs
    where worker = 'run-due' and status in ('failed', 'abandoned') and started_at > now() - interval '1 hour';
  if n >= 2 then
    return query select 'worker.run_due.failed', 'worker', 'warning',
      format('%s run-due runs failed or were killed in the last hour', n), null::jsonb;
  end if;
  -- Google credentials refused in the last 3 finished runs
  select count(*) into n from (select summary from public.ops_worker_runs
      where worker = 'run-due' and status in ('ok', 'partial', 'failed') order by started_at desc limit 3) r
    where coalesce((r.summary -> 'wallet' ->> 'auth_error')::boolean, false)
       or coalesce((r.summary -> 'campaigns' ->> 'auth_error')::boolean, false);
  if n = 3 then
    return query select 'wallet.google_auth', 'wallet', 'critical',
      'Google refused the Wallet credentials in the last 3 runs'::text, null::jsonb;
  end if;
  -- cards that keep failing to update
  select count(*) into n from public.customers where wallet_dirty and wallet_sync_attempts >= 5;
  if n > 0 then
    return query select 'wallet.sync_failing', 'wallet', 'warning',
      format('%s Wallet cards failed to update 5 or more times', n),
      (select jsonb_object_agg(coalesce(e, 'unknown'), c) from (select wallet_sync_error e, count(*) c from public.customers
         where wallet_dirty and wallet_sync_attempts >= 5 group by 1 order by 2 desc limit 5) x);
  end if;
  select count(*) into n from public.customers where wallet_dirty and wallet_sync_attempts >= 20;
  if n > 0 then
    return query select 'wallet.sync_given_up', 'wallet', 'warning',
      format('%s Wallet cards are no longer retried (20 failures); they refresh on their next change', n), null::jsonb;
  end if;
  -- campaigns stuck or interrupted
  select count(*), coalesce(array_agg(c.id order by c.id), '{}')::text[] into n, outs from (
      select id from public.campaigns
      where status = 'sending' and ((lease_until is not null and lease_until < now() - interval '15 minutes')
                                 or (lease_until is null and coalesce(scheduled_at, created_at) < now() - interval '30 minutes'))
      limit 20) c;
  if n > 0 then
    return query select 'campaign.stuck', 'campaign', 'warning',
      format('%s campaigns have been sending without progress for more than 15 minutes', n), jsonb_build_object('campaign_ids', outs);
  end if;
  select count(*), coalesce(array_agg(c.id order by c.id), '{}')::text[] into n, outs from (
      select id from public.campaigns where outcome = 'interrupted' and finished_at > now() - interval '7 days' limit 20) c;
  if n > 0 then
    return query select 'campaign.interrupted', 'campaign', 'warning',
      format('%s campaigns were interrupted and need a manual check (not resent automatically)', n), jsonb_build_object('campaign_ids', outs);
  end if;
  -- recipients whose delivery outcome is unknown (Google may or may not have delivered it): never resent
  -- automatically, so a person has to look. Visible for 7 days after the campaign closed.
  select count(distinct d.campaign_id), coalesce(array_agg(distinct d.campaign_id::text), '{}')::text[], count(*)
    into n, outs, bad
    from public.campaign_deliveries d join public.campaigns c on c.id = d.campaign_id
    where d.status = 'unknown' and c.finished_at > now() - interval '7 days';
  if n > 0 then
    return query select 'campaign.unknown_delivery', 'campaign', 'warning',
      format('%s recipients in %s campaigns have an unknown delivery outcome (not resent automatically)', bad, n),
      jsonb_build_object('campaign_ids', outs[1:20], 'recipients', bad);
  end if;
  -- registration activity: close to the per-shop cap (60/h) or unusually high overall
  return query
    select 'registration.spike:' || e.business_id, 'registration', 'warning',
      format('%s QR sign-ups in the last hour for one shop (cap 60)', count(*)), jsonb_build_object('business_id', e.business_id)
    from public.events e join public.customers c on c.id = e.customer_id
    where e.kind = 'join' and c.source = 'qr' and e.created_at > now() - interval '1 hour'
    group by e.business_id having count(*) >= 40;
  select count(*) into n from public.events e join public.customers c on c.id = e.customer_id
    where e.kind = 'join' and c.source = 'qr' and e.created_at > now() - interval '1 hour';
  if n >= 300 then
    return query select 'registration.global_spike', 'registration', 'warning',
      format('%s QR sign-ups across all shops in the last hour', n), null::jsonb;
  end if;
  -- backups (F-01): a verified backup is expected at least daily
  if not exists (select 1 from public.ops_backup_runs r where r.status = 'ok' and r.created_at > now() - interval '26 hours'
                   and coalesce(r.detail ->> 'restore_verified', 'true') <> 'false') then   -- an unverified backup does not count
    return query select 'backup.stale', 'backup', 'warning',
      case when exists (select 1 from public.ops_backup_runs where status = 'ok')
        then 'no verified backup in the last 26 hours' else 'no verified backup has ever been recorded' end, null::jsonb;
  end if;
  -- the latest verified backup was taken from data that breaks an invariant: the backup itself is kept (better than none)
  if exists (select 1 from (select r.detail from public.ops_backup_runs r where r.status = 'ok' order by r.created_at desc limit 1) b
             where b.detail ->> 'integrity_ok' = 'false') then
    return query select 'backup.integrity', 'backup', 'warning',
      'the latest backup was taken from data with a counter or sequence inconsistency; see its manifest'::text, null::jsonb;
  end if;
  if exists (select 1 from public.ops_backup_runs where status = 'failed' and created_at > now() - interval '26 hours'
             and created_at > coalesce((select max(created_at) from public.ops_backup_runs where status = 'ok'), '-infinity')) then
    return query select 'backup.failed', 'backup', 'critical', 'the latest backup run failed'::text, null::jsonb;
  end if;
end $$;

-- fire-and-forget delivery; returns false when nothing could be queued
create or replace function public._ops_notify(p_payload jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare url text;
begin
  begin
    select decrypted_secret into url from vault.decrypted_secrets where name = 'mahalli_alert_webhook';
  exception when others then return false; end;
  if url is null or url !~ '^https://[^[:space:]]+$' then return false; end if;
  begin
    perform net.http_post(url := url, body := p_payload,
      headers := jsonb_build_object('Content-Type', 'application/json'), timeout_milliseconds := 10000);
    return true;
  exception when others then return false; end;
end $$;

create or replace function public.ops_check()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cur record; a record; keys text[] := '{}'; renotify interval; sent int := 0; enabled boolean;
begin
  begin perform public.ops_classify_ticks(); exception when others then null; end;
  select coalesce((select (value #>> '{}')::int from public.ops_settings where key = 'alert_renotify_hours'), 6) * interval '1 hour'
    into renotify;
  select coalesce((select (value #>> '{}')::boolean from public.ops_settings where key = 'alerts_enabled'), true) into enabled;

  for cur in select * from public._ops_conditions() loop
    keys := keys || cur.key;
    insert into public.ops_alerts as o(key, category, severity, message, detail)
      values (cur.key, cur.category, cur.severity, left(cur.message, 300), cur.detail)
    on conflict (key) do update set
      severity = excluded.severity, message = excluded.message, detail = excluded.detail, last_seen = now(),
      occurrences = case when o.state = 'open' then o.occurrences + 1 else 1 end,
      first_seen = case when o.state = 'open' then o.first_seen else now() end,
      notified_at = case when o.state = 'open' then o.notified_at else null end,
      state = 'open', resolved_at = null, resolved_notified = false;
  end loop;
  update public.ops_alerts set state = 'resolved', resolved_at = now()
    where state = 'open' and not (key = any(keys));

  if enabled then
    for a in select * from public.ops_alerts
        where (state = 'open' and (notified_at is null or notified_at < now() - renotify))
           or (state = 'resolved' and not resolved_notified and notified_at is not null) loop
      if public._ops_notify(jsonb_build_object('source', 'mahalli', 'key', a.key, 'category', a.category,
           'severity', a.severity, 'state', a.state, 'message', a.message, 'detail', a.detail,
           'first_seen', a.first_seen, 'last_seen', a.last_seen, 'occurrences', a.occurrences)) then
        sent := sent + 1;
        if a.state = 'open' then
          update public.ops_alerts set notified_at = now(), notify_count = notify_count + 1 where key = a.key;
        else
          update public.ops_alerts set resolved_notified = true where key = a.key;
        end if;
      end if;
    end loop;
  end if;

  -- housekeeping
  delete from public.ops_cron_ticks where created_at < now() - interval '14 days';
  delete from public.ops_worker_runs where started_at < now() - interval '30 days';
  delete from public.ops_alerts where state = 'resolved' and resolved_at < now() - interval '30 days';
  return jsonb_build_object('open', (select count(*) from public.ops_alerts where state = 'open'), 'notified', sent);
end $$;

revoke all on function public.ops_record_backup(text, text, jsonb), public._ops_conditions(), public._ops_notify(jsonb),
  public.ops_check() from public, anon, authenticated;
grant execute on function public.ops_record_backup(text, text, jsonb), public.ops_check() to service_role;

do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('mahalli-ops-check', '*/10 * * * *', 'select public.ops_check()');
  end if;
end $$;

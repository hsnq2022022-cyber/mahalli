-- ROLLBACK for 20261203190000_ops_alert_delivery.sql (confirmed alert delivery, Telegram, heartbeat).
-- NOT part of the migration path. Run by an authorized operator in one transaction. Tested locally:
-- supabase/tests/migration_rollback.sh.
--
-- Restores _ops_notify and ops_check exactly as in 20261203120000 (fire-and-forget delivery: an alert counts as notified once the
-- request is queued). Removes _ops_send, ops_classify_alert_deliveries, _ops_heartbeat, the six delivery columns on ops_alerts
-- and the two settings rows. Keeps every alert row, its state, occurrences and notified_at / notify_count / resolved_notified.
-- Alerts that were still 'pending' (never confirmed, notified_at null) are simply sent again by the old code.
-- The Vault secrets (mahalli_alert_webhook, mahalli_telegram_chat_id, mahalli_heartbeat_url) are NOT touched: a Telegram URL
-- left in mahalli_alert_webhook would receive the legacy JSON body and fail, so delete or replace it separately.
begin;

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

revoke all on function public._ops_notify(jsonb), public.ops_check() from public, anon, authenticated;
grant execute on function public.ops_check() to service_role;

drop function if exists public._ops_send(jsonb);
drop function if exists public.ops_classify_alert_deliveries();
drop function if exists public._ops_heartbeat();
alter table public.ops_alerts
  drop column if exists delivery_state, drop column if exists notify_request_id, drop column if exists notify_kind,
  drop column if exists notify_attempts, drop column if exists notify_sent_at, drop column if exists last_delivery_error;
delete from public.ops_settings where key in ('alert_retry_max', 'alert_max_per_run');
commit;

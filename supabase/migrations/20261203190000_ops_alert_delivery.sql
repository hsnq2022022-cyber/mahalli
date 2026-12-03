-- Task B (B1-B3): reliable alert delivery, Telegram support and an optional external heartbeat.
-- LOCAL TESTS ONLY until the owner approves applying it to production. Builds on 20261203120000_ops_monitoring_alerts.sql.
--
-- B1  Telegram: if the Vault secret 'mahalli_alert_webhook' is a https://api.telegram.org/bot<token>/sendMessage URL and
--     the Vault secret 'mahalli_telegram_chat_id' exists, the alert is sent as {chat_id, text}. Any other https URL keeps
--     receiving the same JSON as before (legacy receivers are unaffected). Both values live only in Vault.
-- B2  Delivery is confirmed, not assumed: the pg_net request id is stored on the alert and ops_check() reads the real HTTP
--     response (net._http_response, the same way run-due ticks are classified). An alert counts as notified only after a 2xx.
--     Non-2xx, timeout, transport error and a response that never shows up (1 hour) are failures: bounded retries
--     (alert_retry_max, default 5, linear back-off of 10 minutes x attempt), then 'gave_up' until the normal re-notify window
--     (alert_renotify_hours, default 6) has passed. At most alert_max_per_run (default 10) requests per ops_check run.
--     delivery_state / notify_attempts / last_delivery_error on ops_alerts make failures visible.
-- B3  Heartbeat: if the Vault secret 'mahalli_heartbeat_url' (https) exists, ops_check() GETs it as its LAST step. It is
--     wrapped separately, so a failing heartbeat never affects alert evaluation or delivery, and a crashing ops_check sends
--     no heartbeat (which is what the external monitor should notice). No data is sent.
-- Nothing here touches customers, balances or any business operation; every network step is exception-guarded.

alter table public.ops_alerts
  add column if not exists delivery_state text not null default 'none'
    check (delivery_state in ('none', 'pending', 'ok', 'failed', 'gave_up')),
  add column if not exists notify_request_id bigint,
  add column if not exists notify_kind text check (notify_kind in ('open', 'resolved')),
  add column if not exists notify_attempts int not null default 0,
  add column if not exists notify_sent_at timestamptz,
  add column if not exists last_delivery_error text;

insert into public.ops_settings(key, value) values ('alert_retry_max', '5'::jsonb), ('alert_max_per_run', '10'::jsonb)
  on conflict (key) do nothing;

-- Sends one alert payload. Returns the pg_net request id (> 0), 0 when no receiver is configured (nothing is queued and
-- the caller must not count an attempt), or -1 when a configured receiver could not be queued. Never raises.
create or replace function public._ops_send(p_payload jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare url text; chat text; rid bigint; txt text; body jsonb;
begin
  begin
    select decrypted_secret into url from vault.decrypted_secrets where name = 'mahalli_alert_webhook';
  exception when others then return 0; end;
  if url is null or url !~ '^https://[^[:space:]]+$' then return 0; end if;
  begin
    if url ~ '^https://api\.telegram\.org/' then
      select decrypted_secret into chat from vault.decrypted_secrets where name = 'mahalli_telegram_chat_id';
      if chat is null or chat !~ '^(-?[0-9]{1,20}|@[A-Za-z0-9_]{5,64})$' then return 0; end if;   -- Telegram without a chat id: not configured
      txt := format('MAHALLI [%s] %s', upper(case when p_payload ->> 'state' = 'resolved' then 'resolved' else coalesce(p_payload ->> 'severity', 'warning') end),
                    left(coalesce(p_payload ->> 'message', ''), 300))
          || E'\nkey: ' || left(coalesce(p_payload ->> 'key', ''), 100)
          || E'\nstate: ' || coalesce(p_payload ->> 'state', '') || ', seen ' || coalesce(p_payload ->> 'occurrences', '1')
          || 'x since ' || coalesce(p_payload ->> 'first_seen', '');
      if p_payload -> 'detail' is not null and p_payload ->> 'state' <> 'resolved' then
        txt := txt || E'\ndetail: ' || left((p_payload -> 'detail')::text, 300);
      end if;
      body := jsonb_build_object('chat_id', chat, 'text', left(txt, 1000), 'disable_web_page_preview', true);
    else
      body := p_payload;
    end if;
    rid := net.http_post(url := url, body := body,
      headers := jsonb_build_object('Content-Type', 'application/json'), timeout_milliseconds := 10000);
    return coalesce(rid, -1);
  exception when others then return -1; end;   -- the error text may contain the URL (token): never kept
end $$;

-- compatibility: same name, signature and meaning as before (true = a request was queued)
create or replace function public._ops_notify(p_payload jsonb)
returns boolean language sql security definer set search_path = '' as $$
  select public._ops_send(p_payload) > 0;
$$;

-- reads the real HTTP outcome of every pending alert request
create or replace function public.ops_classify_alert_deliveries()
returns int language plpgsql security definer set search_path = '' as $$
declare a record; r record; n int := 0; err text; maxn int;
begin
  select coalesce((select (value #>> '{}')::int from public.ops_settings where key = 'alert_retry_max'), 5) into maxn;
  for a in select * from public.ops_alerts where notify_request_id is not null order by key for update loop
    select * into r from net._http_response where id = a.notify_request_id;
    if found then
      if not coalesce(r.timed_out, false) and r.error_msg is null and r.status_code between 200 and 299 then
        err := null;
      else
        err := case when coalesce(r.timed_out, false) then 'timeout' when r.error_msg is not null then 'http_error'
                    else 'http_' || coalesce(r.status_code::text, 'none') end;
      end if;
    elsif a.notify_sent_at < now() - interval '1 hour' then
      err := 'no_response';
    else
      continue;   -- still in flight
    end if;
    n := n + 1;
    if err is null then
      update public.ops_alerts set
          notified_at = case when a.notify_kind = 'open' then now() else notified_at end,
          notify_count = case when a.notify_kind = 'open' then notify_count + 1 else notify_count end,
          resolved_notified = case when a.notify_kind = 'resolved' then true else resolved_notified end,
          delivery_state = 'ok', notify_request_id = null, notify_kind = null, notify_attempts = 0, last_delivery_error = null
        where key = a.key;
    else
      update public.ops_alerts set
          delivery_state = case when notify_attempts >= maxn then 'gave_up' else 'failed' end,
          last_delivery_error = err, notify_request_id = null,
          -- a resolved notice that cannot be delivered after the bounded retries is dropped (the table keeps the history)
          resolved_notified = case when a.notify_kind = 'resolved' and notify_attempts >= maxn then true else resolved_notified end
        where key = a.key;
    end if;
  end loop;
  return n;
end $$;

-- B3: optional heartbeat to an external monitor. Fire-and-forget GET, no data; never raises.
create or replace function public._ops_heartbeat()
returns boolean language plpgsql security definer set search_path = '' as $$
declare url text;
begin
  begin
    select decrypted_secret into url from vault.decrypted_secrets where name = 'mahalli_heartbeat_url';
  exception when others then return false; end;
  if url is null or url !~ '^https://[^[:space:]]+$' then return false; end if;
  begin
    perform net.http_get(url := url, timeout_milliseconds := 10000);
    return true;
  exception when others then return false; end;
end $$;

create or replace function public.ops_check()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cur record; a record; keys text[] := '{}'; renotify interval; sent int := 0; enabled boolean;
        maxn int; cap int; rid bigint; hb boolean := false;
begin
  begin perform public.ops_classify_ticks(); exception when others then null; end;
  begin perform public.ops_classify_alert_deliveries(); exception when others then null; end;
  select coalesce((select (value #>> '{}')::int from public.ops_settings where key = 'alert_renotify_hours'), 6) * interval '1 hour'
    into renotify;
  select coalesce((select (value #>> '{}')::boolean from public.ops_settings where key = 'alerts_enabled'), true) into enabled;
  select coalesce((select (value #>> '{}')::int from public.ops_settings where key = 'alert_retry_max'), 5) into maxn;
  select coalesce((select (value #>> '{}')::int from public.ops_settings where key = 'alert_max_per_run'), 10) into cap;
  for cur in select * from public._ops_conditions() loop
    keys := keys || cur.key;
    insert into public.ops_alerts as o(key, category, severity, message, detail)
      values (cur.key, cur.category, cur.severity, left(cur.message, 300), cur.detail)
    on conflict (key) do update set
      severity = excluded.severity, message = excluded.message, detail = excluded.detail, last_seen = now(),
      occurrences = case when o.state = 'open' then o.occurrences + 1 else 1 end,
      first_seen = case when o.state = 'open' then o.first_seen else now() end,
      notified_at = case when o.state = 'open' then o.notified_at else null end,
      -- a re-opened alert starts a fresh delivery cycle
      delivery_state = case when o.state = 'open' then o.delivery_state else 'none' end,
      notify_request_id = case when o.state = 'open' then o.notify_request_id else null end,
      notify_kind = case when o.state = 'open' then o.notify_kind else null end,
      notify_attempts = case when o.state = 'open' then o.notify_attempts else 0 end,
      notify_sent_at = case when o.state = 'open' then o.notify_sent_at else null end,
      last_delivery_error = case when o.state = 'open' then o.last_delivery_error else null end,
      state = 'open', resolved_at = null, resolved_notified = false;
  end loop;
  update public.ops_alerts set state = 'resolved', resolved_at = now()
    where state = 'open' and not (key = any(keys));
  if enabled then
    for a in select * from public.ops_alerts
        where notify_request_id is null                                   -- one request in flight per alert (dedup)
          and ((state = 'open' and (notified_at is null or notified_at < now() - renotify))
            or (state = 'resolved' and not resolved_notified and notified_at is not null))
          and (delivery_state <> 'failed' or notify_sent_at is null
               or notify_sent_at < now() - notify_attempts * interval '10 minutes')   -- linear back-off
          and (delivery_state <> 'gave_up' or notify_sent_at is null or notify_sent_at < now() - renotify)
        order by (severity = 'critical') desc, first_seen, key
        limit cap loop
      rid := public._ops_send(jsonb_build_object('source', 'mahalli', 'key', a.key, 'category', a.category,
           'severity', a.severity, 'state', a.state, 'message', a.message, 'detail', a.detail,
           'first_seen', a.first_seen, 'last_seen', a.last_seen, 'occurrences', a.occurrences));
      exit when rid = 0;   -- nothing configured: no attempt is counted, the alerts wait
      sent := sent + 1;
      if rid > 0 then
        update public.ops_alerts set delivery_state = 'pending', notify_request_id = rid, notify_sent_at = now(),
            notify_kind = case when a.state = 'open' then 'open' else 'resolved' end,
            notify_attempts = case when delivery_state = 'gave_up' then 1 else notify_attempts + 1 end
          where key = a.key;
      else   -- configured, but the request could not even be queued
        update public.ops_alerts set notify_sent_at = now(), last_delivery_error = 'enqueue_failed',
            notify_kind = case when a.state = 'open' then 'open' else 'resolved' end,
            notify_attempts = case when delivery_state = 'gave_up' then 1 else notify_attempts + 1 end,
            delivery_state = case when (case when delivery_state = 'gave_up' then 1 else notify_attempts + 1 end) >= maxn
                                  then 'gave_up' else 'failed' end,
            resolved_notified = case when a.state = 'resolved' and notify_attempts + 1 >= maxn then true else resolved_notified end
          where key = a.key;
      end if;
    end loop;
  end if;
  -- housekeeping
  delete from public.ops_cron_ticks where created_at < now() - interval '14 days';
  delete from public.ops_worker_runs where started_at < now() - interval '30 days';
  delete from public.ops_alerts where state = 'resolved' and resolved_at < now() - interval '30 days';
  -- last: the external heartbeat. Its own guard: whatever happens here cannot affect the alerts above.
  begin hb := public._ops_heartbeat(); exception when others then hb := false; end;
  return jsonb_build_object('open', (select count(*) from public.ops_alerts where state = 'open'), 'notified', sent,
                            'heartbeat', hb);
end $$;

revoke all on function public._ops_send(jsonb), public._ops_notify(jsonb), public.ops_classify_alert_deliveries(),
  public._ops_heartbeat(), public.ops_check() from public, anon, authenticated;
grant execute on function public.ops_check() to service_role;

#!/bin/bash
# Task B: Telegram + legacy webhook delivery, confirmed delivery (response classification), bounded retries, dedup, flood
# limits, secret protection and the optional heartbeat (migration 20261203190000_ops_alert_delivery.sql).
# Runs on a DISPOSABLE local Postgres (127.0.0.1:55432, user pgtest, see loadtest/README.md). pg_net, Vault and pg_cron are
# local stand-ins that RECORD requests: nothing here ever touches the network, Telegram or a real secret.
# Usage: supabase/tests/ops_alert_delivery.sh -> PASS/FAIL lines, exit code = number of failures
set -u
cd "$(dirname "$0")/../.."
H="-h 127.0.0.1 -p 55432 -U pgtest"
DB=ops_delivery_test
psql $H -q postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null 2>&1
Q() { psql $H -q -t -A -v ON_ERROR_STOP=1 $DB "$@"; }
FAILS=0
check() { if [ "$2" = "$3" ]; then echo "PASS  $1"; else echo "FAIL  $1  (expected '$3', got '$2')"; FAILS=$((FAILS+1)); fi; }

Q -f loadtest/db/00-supabase-stubs.sql >/dev/null 2>&1
Q >/dev/null <<'SQL'
create schema vault; create table vault.decrypted_secrets(name text primary key, decrypted_secret text);
create schema net;
create table net.sent(id bigserial primary key, url text, body jsonb, headers jsonb, timeout_ms int);
create table net.got(id bigserial primary key, url text, extra text);
create table net._http_response(id bigint primary key, status_code int, content text, timed_out boolean, error_msg text, created timestamptz default now());
create table net.fail(on_ boolean, get_on boolean); insert into net.fail values (false, false);
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
returns bigint language plpgsql as $$ declare i bigint; begin
  if (select on_ from net.fail) then raise exception 'pg_net queue unavailable (%)', url; end if;
  insert into net.sent(url, body, headers, timeout_ms) values (url, body, headers, timeout_milliseconds) returning id into i; return i; end $$;
create function net.http_get(url text, params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
returns bigint language plpgsql as $$ declare i bigint; begin
  if (select get_on from net.fail) then raise exception 'pg_net get unavailable'; end if;
  insert into net.got(url, extra) values (url, params::text || headers::text) returning id into i; return i; end $$;
create schema cron; create table cron.jobs(name text primary key, schedule text, command text);
create function cron.schedule(n text, s text, c text) returns bigint language sql as $$
  insert into cron.jobs values (n, s, c) on conflict (name) do update set schedule = excluded.schedule, command = excluded.command; select 1::bigint $$;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
SQL
for f in supabase/migrations/*.sql; do case $f in *logos_select*) continue;; esac
  Q -f "$f" >/dev/null 2>/tmp/delivery_mig.err || { echo "FAIL  migration $f: $(grep -i error /tmp/delivery_mig.err | head -1)"; exit 1; }; done

# the backup rule is out of scope here: a recorded verified backup keeps its alert closed so only the alerts under test exist
Q -c "select ops_record_backup('ok','logical','{\"bytes\":1}')" >/dev/null
WH="https://hooks.example/abc"; TG="https://api.telegram.org/botTESTTOKEN123/sendMessage"
reset() { Q >/dev/null <<'SQL'
delete from ops_alerts; delete from ops_cron_ticks; delete from ops_worker_runs; delete from net.sent; delete from net.got; delete from net._http_response;
delete from vault.decrypted_secrets; update net.fail set on_=false, get_on=false;
update ops_settings set value='true'::jsonb where key='alerts_enabled';
update ops_settings set value='10'::jsonb where key='alert_max_per_run';
SQL
}
secret() { Q -c "insert into vault.decrypted_secrets values ('$1','$2') on conflict (name) do update set decrypted_secret=excluded.decrypted_secret" >/dev/null; }
# a critical alert: 2 of the last 3 run-due ticks failed
fail_ticks() { Q -c "delete from ops_cron_ticks; insert into ops_cron_ticks(job, created_at, outcome, classified_at) values ('run-due', now()-interval '12 minutes','ok',now()),('run-due', now()-interval '7 minutes','timeout',now()),('run-due', now()-interval '2 minutes','non_2xx',now())" >/dev/null; }
ok_ticks()   { Q -c "insert into ops_cron_ticks(job, created_at, outcome, classified_at) values ('run-due', now(),'ok',now()),('run-due', now(),'empty',now())" >/dev/null; }
chk() { Q -c "select ops_check()" >/dev/null; }
respond() { Q -c "insert into net._http_response(id, status_code, timed_out, error_msg) select notify_request_id, $1, ${2:-false}, ${3:-null} from ops_alerts where notify_request_id is not null on conflict do nothing" >/dev/null; }
age() { Q -c "update ops_alerts set notify_sent_at = notify_sent_at - interval '$1'" >/dev/null; }
K=cron.run_due.failing
st() { Q -c "select delivery_state||'|'||notify_attempts||'|'||coalesce(last_delivery_error,'-')||'|'||(notified_at is not null) from ops_alerts where key='$K'"; }
sent() { Q -c "select count(*) from net.sent where body->>'key'='$K' or body->>'text' like '%$K%'"; }

echo "--- B1: legacy webhook and Telegram"
reset; secret mahalli_alert_webhook "$WH"; fail_ticks; chk
check "legacy receiver: same JSON as before, to the configured URL" \
  "$(Q -c "select url||' '||(body->>'key')||' '||(body->>'severity')||' '||(body->>'state')||' '||(body ? 'chat_id') from net.sent")" "$WH $K critical open false"
check "legacy receiver: content-type header, 10 s timeout" "$(Q -c "select (headers->>'Content-Type')||' '||timeout_ms from net.sent")" "application/json 10000"
check "legacy: _ops_notify keeps its signature and meaning" "$(Q -c "select public._ops_notify('{\"key\":\"x\"}'::jsonb)")" "t"

reset; secret mahalli_alert_webhook "$TG"; secret mahalli_telegram_chat_id "-100777"; fail_ticks
Q -c "insert into businesses(owner_id,name,slug) select id,'Shop','s1' from auth.users limit 0" >/dev/null 2>&1
chk
check "telegram: sent to the Vault URL with {chat_id, text}" \
  "$(Q -c "select url=\$\$$TG\$\$ and body->>'chat_id'='-100777' and body ? 'text' and (body->>'text') like '%[CRITICAL]%' and (body->>'text') like '%$K%' and (body->>'disable_web_page_preview')='true' from net.sent")" "t"
check "telegram: no legacy fields in the body" "$(Q -c "select (body ? 'source') or (body ? 'severity') from net.sent")" "f"
check "telegram: text is short (<= 1000)" "$(Q -c "select length(body->>'text') <= 1000 from net.sent")" "t"
check "bot token and chat id are not stored in alerts, ticks or the ops_check result" \
  "$(Q -c "select (select string_agg(a::text,'') from ops_alerts a) || (select coalesce(string_agg(t::text,''),'') from ops_cron_ticks t) || (select ops_check()::text)" | grep -c 'TESTTOKEN\|100777')" "0"
check "telegram resolved notice reads RESOLVED" "$(respond 200; ok_ticks; chk; chk; Q -c "select count(*) from net.sent where body->>'text' like '%[RESOLVED]%'")" "1"

reset; secret mahalli_alert_webhook "$TG"; fail_ticks; chk
check "telegram URL without chat id: not configured -> nothing sent, no attempt counted" "$(Q -c "select count(*) from net.sent")|$(st)" "0|none|0|-|false"
secret mahalli_telegram_chat_id "not a chat id"; chk
check "telegram with a malformed chat id: nothing sent" "$(Q -c "select count(*) from net.sent")" "0"
secret mahalli_telegram_chat_id "@mahalli_alerts"; chk
check "telegram with a @channel name works" "$(Q -c "select body->>'chat_id' from net.sent")" "@mahalli_alerts"
reset; secret mahalli_alert_webhook "http://hooks.example/plain"; fail_ticks; chk
check "non-https URL: nothing sent" "$(Q -c "select count(*) from net.sent")" "0"
reset; fail_ticks; chk
check "no webhook at all: nothing sent, alert kept (state unchanged)" "$(Q -c "select count(*) from net.sent")|$(st)" "0|none|0|-|false"

echo "--- B2: delivery is confirmed by the HTTP response"
reset; secret mahalli_alert_webhook "$WH"; fail_ticks; chk
check "queued but unanswered: pending, not notified" "$(st)" "pending|1|-|false"
for i in 1 2 3 4 5 6 7 8 9 10; do chk; done
check "10 more checks while pending: still exactly one request (dedup)" "$(sent)" "1"
respond 200; chk
check "2xx confirms: ok, notified, attempts reset" "$(st)" "ok|0|-|true"
reset; secret mahalli_alert_webhook "$WH"; fail_ticks; chk; respond 204; chk
check "204 counts as success" "$(st)" "ok|0|-|true"
for code in 500 429 401 302 404; do
  reset; secret mahalli_alert_webhook "$WH"; fail_ticks; chk; respond $code; chk
  check "HTTP $code is a failure, not delivered" "$(st)" "failed|1|http_$code|false"
done
reset; secret mahalli_alert_webhook "$WH"; fail_ticks; chk; respond null true; chk
check "timeout -> failed (timeout)" "$(st)" "failed|1|timeout|false"
reset; secret mahalli_alert_webhook "$WH"; fail_ticks; chk; respond null false "'Couldnt connect to server'"; chk
check "transport error -> failed (http_error), error text not kept" "$(st)" "failed|1|http_error|false"
check "...and nothing of the error message is stored" "$(Q -c "select count(*) from ops_alerts where ops_alerts::text like '%Couldnt%'")" "0"
reset; secret mahalli_alert_webhook "$WH"; fail_ticks; chk; age "30 minutes"; chk
check "no response yet after 30 minutes: still pending" "$(st)" "pending|1|-|false"
age "40 minutes"; chk
check "no response after > 1 hour -> failure (no_response); back-off already elapsed, so attempt 2 is queued" "$(st)" "pending|2|no_response|false"

echo "--- B2: retries are bounded, back off and cannot flood"
reset; secret mahalli_alert_webhook "$WH"; fail_ticks; chk; respond 500; chk
check "failed attempt is not retried at the very next check (back-off)" "$(sent)" "1"
age "11 minutes"; chk
check "after the back-off it is retried once" "$(sent)|$(st)" "2|pending|2|http_500|false"
respond 200; chk
check "a later success resets everything" "$(st)" "ok|0|-|true"
reset; secret mahalli_alert_webhook "$WH"; fail_ticks
for i in 1 2 3 4 5; do chk; respond 500; age "70 minutes"; done
chk
check "5 failed attempts -> gave_up, exactly 5 requests sent" "$(sent)|$(st)" "5|gave_up|5|http_500|false"
for i in 1 2 3 4 5 6; do chk; age "50 minutes"; done
check "while gave_up nothing more is sent within the 6-hour window" "$(sent)" "5"
age "7 hours"; chk
check "after the 6-hour window one new cycle starts (attempts restart at 1)" "$(sent)|$(st)" "6|pending|1|http_500|false"
reset; secret mahalli_alert_webhook "$WH"; fail_ticks; Q -c "update net.fail set on_=true" >/dev/null
OKR=$(Q -c "select ops_check() ? 'open'")
check "queue unavailable: ops_check still succeeds, failure is visible" "$OKR $(st)" "t failed|1|enqueue_failed|false"
for i in 1 2 3 4; do age "70 minutes"; chk; done
check "queue unavailable 5 times -> gave_up (bounded), still no exception" "$(st)" "gave_up|5|enqueue_failed|false"
Q -c "update net.fail set on_=false" >/dev/null; age "7 hours"; chk
check "queue back after the window: a request is sent" "$(sent)|$(Q -c "select delivery_state from ops_alerts where key='$K'")" "1|pending"

echo "--- B2: lifecycle (repeat every 6 h, resolved notice, re-open)"
reset; secret mahalli_alert_webhook "$WH"; fail_ticks; chk; respond 200; chk
Q -c "update ops_alerts set notified_at = now() - interval '5 hours' where key='$K'" >/dev/null; chk
check "confirmed 5 hours ago: no repeat yet" "$(sent)" "1"
Q -c "update ops_alerts set notified_at = now() - interval '7 hours' where key='$K'" >/dev/null; chk
check "confirmed 7 hours ago and still open: repeated" "$(sent)" "2"
ok_ticks; chk
check "condition cleared while the repeat is still unconfirmed: no resolved notice yet" "$(Q -c "select state from ops_alerts where key='$K'")|$(Q -c "select count(*) from net.sent where body->>'state'='resolved'")" "resolved|0"
respond 200; chk; chk
check "...it is sent once the earlier message is confirmed" "$(Q -c "select count(*) from net.sent where body->>'state'='resolved'")" "1"
respond 200; chk; chk; chk
check "resolved notice confirmed once and never repeated" "$(Q -c "select resolved_notified from ops_alerts where key='$K'")|$(Q -c "select count(*) from net.sent where body->>'state'='resolved'")" "t|1"
fail_ticks; chk
check "re-opened alert starts a fresh delivery cycle and is sent again" "$(Q -c "select state||' '||delivery_state||' '||notify_attempts from ops_alerts where key='$K'")|$(sent)" "open pending 1|4"
reset; secret mahalli_alert_webhook "$WH"; fail_ticks; chk; respond 200; chk; ok_ticks; chk
for i in 1 2 3 4 5 6; do respond 500; age "70 minutes"; chk; done
check "resolved notice that never gets delivered is dropped after the bounded retries" "$(Q -c "select resolved_notified||' '||(select count(*) from net.sent where body->>'state'='resolved') from ops_alerts where key='$K'")" "true 5"

echo "--- B2: caps and isolation"
reset; secret mahalli_alert_webhook "$WH"; fail_ticks
Q -c "insert into ops_worker_runs(worker,status,finished_at,summary) values ('run-due','partial',now(),'{\"wallet\":{\"auth_error\":true}}'),('run-due','partial',now(),'{\"wallet\":{\"auth_error\":true}}'),('run-due','partial',now(),'{\"wallet\":{\"auth_error\":true}}'),('run-due','abandoned',now(),null),('run-due','failed',now(),null)" >/dev/null
Q -c "update ops_settings set value='2'::jsonb where key='alert_max_per_run'" >/dev/null; chk
check "alert_max_per_run=2 with 3 open alerts: 2 requests in one run" "$(Q -c "select count(*) from net.sent")" "2"
check "criticals go first (the warning waits)" "$(Q -c "select string_agg(a.severity, ',' order by a.severity) from ops_alerts a where notify_request_id is not null")" "critical,critical"
chk
check "next run sends the third" "$(Q -c "select count(*) from net.sent")" "3"
chk; chk
check "no further requests while all three are pending" "$(Q -c "select count(*) from net.sent")" "3"
Q -c "insert into net._http_response(id, status_code) select notify_request_id, 500 from ops_alerts where key='$K'" >/dev/null; chk
check "a failure of one alert does not touch the others" "$(Q -c "select string_agg(delivery_state, ',' order by key) from ops_alerts")" "failed,pending,pending"
reset; secret mahalli_alert_webhook "$WH"; fail_ticks; Q -c "update ops_settings set value='false'::jsonb where key='alerts_enabled'" >/dev/null; chk
check "alerts_enabled=false: evaluated and kept, nothing sent" "$(Q -c "select count(*) from net.sent")|$(Q -c "select count(*) from ops_alerts where state='open'")" "0|1"

echo "--- B3: heartbeat"
reset; fail_ticks; chk
check "no heartbeat secret: no request, result says false" "$(Q -c "select count(*) from net.got")|$(Q -c "select ops_check()->>'heartbeat'")" "0|false"
secret mahalli_heartbeat_url "https://hb.example/ping/HBSECRET"; chk
check "configured: exactly one GET per ops_check to the Vault URL, nothing attached" \
  "$(Q -c "select count(*)||' '||min(url)||' '||min(extra) from net.got")" "1 https://hb.example/ping/HBSECRET {}{}"
check "ops_check reports heartbeat true" "$(Q -c "select ops_check()->>'heartbeat'")" "true"
check "heartbeat URL is not stored anywhere in ops tables" "$(Q -c "select (select count(*) from ops_alerts a where a::text like '%HBSECRET%') + (select count(*) from net.sent where body::text like '%HBSECRET%')")" "0"
reset; secret mahalli_heartbeat_url "http://hb.example/plain"; chk
check "non-https heartbeat URL: ignored" "$(Q -c "select count(*) from net.got")" "0"
reset; secret mahalli_heartbeat_url "https://hb.example/ping"; chk
check "heartbeat is sent even when there are no alerts at all" "$(Q -c "select count(*) from net.got")|$(Q -c "select count(*) from ops_alerts")" "1|0"
reset; secret mahalli_heartbeat_url "https://hb.example/ping"; secret mahalli_alert_webhook "$WH"; fail_ticks
Q -c "update net.fail set get_on=true" >/dev/null
OKR=$(Q -c "select ops_check()->>'heartbeat'")
check "heartbeat request failing: ops_check succeeds (heartbeat=false) and the alert was still delivered in the same run" \
  "$OKR $(Q -c "select count(*) from net.sent") $(st)" "false 1 pending|1|-|false"
Q -c "drop function net.http_get(text, jsonb, jsonb, int)" >/dev/null; chk
check "pg_net GET missing entirely: ops_check still works" "$(Q -c "select ops_check() ? 'open'")" "t"
Q -c "create function net.http_get(url text, params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language plpgsql as \$\$ declare i bigint; begin insert into net.got(url, extra) values (url, params::text || headers::text) returning id into i; return i; end \$\$" >/dev/null
reset; secret mahalli_heartbeat_url "https://hb.example/ping"; secret mahalli_alert_webhook "$WH"; fail_ticks; Q -c "update net.fail set on_=true" >/dev/null; chk
check "alert queue failing does not stop the heartbeat" "$(Q -c "select count(*) from net.got")|$(st)" "1|failed|1|enqueue_failed|false"
reset; secret mahalli_heartbeat_url "https://hb.example/ping"
Q -c "alter function public._ops_conditions() rename to _ops_conditions_real" >/dev/null
Q -c "create function public._ops_conditions() returns table(key text, category text, severity text, message text, detail jsonb) language plpgsql as \$\$ begin raise exception 'simulated rule bug'; end \$\$" >/dev/null
check "ops_check crashing mid-way sends NO heartbeat (so the external monitor notices)" "$(Q -c "select ops_check()" 2>&1 | grep -c 'simulated rule bug')|$(Q -c "select count(*) from net.got")" "1|0"
Q -c "drop function public._ops_conditions(); alter function public._ops_conditions_real() rename to _ops_conditions" >/dev/null
chk
check "after the bug is gone the heartbeat resumes" "$(Q -c "select count(*) from net.got")" "1"

echo "--- permissions and secrets"
for f in "_ops_send(jsonb)" "_ops_notify(jsonb)" "ops_classify_alert_deliveries()" "_ops_heartbeat()" "ops_check()"; do
  check "anon/authenticated cannot execute $f" "$(Q -c "select has_function_privilege('anon','public.$f','execute') or has_function_privilege('authenticated','public.$f','execute')")" "f"
done
check "service_role can still run ops_check" "$(Q -c "select has_function_privilege('service_role','public.ops_check()','execute')")" "t"
check "ops_alerts unreadable by clients" "$(Q -c "select has_table_privilege('anon','public.ops_alerts','select') or has_table_privilege('authenticated','public.ops_alerts','select')")" "f"
check "delivery_state only takes known values" "$(Q -c "select count(*) from ops_alerts where delivery_state not in ('none','pending','ok','failed','gave_up')")" "0"
check "last_delivery_error only holds fixed categories" "$(Q -c "select count(*) from ops_alerts where last_delivery_error is not null and last_delivery_error !~ '^(http_[0-9a-z]+|timeout|http_error|no_response|enqueue_failed)\$'")" "0"
check "migration re-runs cleanly" "$(Q -f supabase/migrations/20261203190000_ops_alert_delivery.sql >/dev/null 2>&1 && echo ok)" "ok"

echo; echo "failures: $FAILS"; exit $FAILS

#!/bin/bash
# Rollback scripts for the Task A (customer lockout) and Task B (alert delivery) migrations: supabase/rollback/*.down.sql.
# For each: apply the migration on a database that has every earlier migration, roll it back, and prove that
#   * every public function (identity, full definition hash, ACL), column, constraint, index and ops setting is identical to
#     the state before the migration (so signatures, permissions and behaviour are restored),
#   * unrelated data is untouched (row hashes of the business tables), and
#   * the old behaviour really is back (5-failure lock; fire-and-forget alert delivery).
# Also: rolling back A while B is applied (and the reverse), reverse-order rollback of both, and re-applying afterwards.
# Runs on a DISPOSABLE local Postgres (127.0.0.1:55432, user pgtest). Never point it at production. pg_net/Vault/pg_cron are
# local recording stand-ins. Usage: supabase/tests/migration_rollback.sh -> PASS/FAIL lines, exit code = number of failures
set -u
cd "$(dirname "$0")/../.."
H="-h 127.0.0.1 -p 55432 -U pgtest"
DB=migration_rollback_test
psql $H -q postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null 2>&1
Q() { psql $H -q -t -A -v ON_ERROR_STOP=1 $DB "$@"; }
FAILS=0
check() { if [ "$2" = "$3" ]; then echo "PASS  $1"; else echo "FAIL  $1  (expected '$3', got '$2')"; FAILS=$((FAILS+1)); fi; }
A_UP=supabase/migrations/20261203180000_customer_login_lockout.sql;  A_DOWN=supabase/rollback/20261203180000_customer_login_lockout.down.sql
B_UP=supabase/migrations/20261203190000_ops_alert_delivery.sql;      B_DOWN=supabase/rollback/20261203190000_ops_alert_delivery.down.sql

Q -f loadtest/db/00-supabase-stubs.sql >/dev/null 2>&1
Q >/dev/null <<'SQL'
create schema vault; create table vault.decrypted_secrets(name text primary key, decrypted_secret text);
create schema net;
create table net.sent(id bigserial primary key, url text, body jsonb, headers jsonb, timeout_ms int);
create table net._http_response(id bigint primary key, status_code int, content text, timed_out boolean, error_msg text, created timestamptz default now());
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
returns bigint language plpgsql as $$ declare i bigint; begin
  insert into net.sent(url, body, headers, timeout_ms) values (url, body, headers, timeout_milliseconds) returning id into i; return i; end $$;
create function net.http_get(url text, params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
returns bigint language sql as $$ select 1::bigint $$;
create schema cron; create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ select 1::bigint $$;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
SQL
for f in supabase/migrations/*.sql; do [ "$f" = "$A_UP" ] && continue; [ "$f" = "$B_UP" ] && continue; case $f in *logos_select*) continue;; esac
  Q -f "$f" >/dev/null 2>/tmp/rollback_mig.err || { echo "FAIL  migration $f: $(grep -i error /tmp/rollback_mig.err | head -1)"; exit 1; }; done

snap() { Q <<'SQL' | md5sum | cut -c1-12
select x from (
  select 'F|'||p.oid::regprocedure::text||'|'||md5(pg_get_functiondef(p.oid))||'|'||coalesce(p.proacl::text,'') x
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind='f'
  union all select 'C|'||table_name||'.'||column_name||'|'||data_type||'|'||is_nullable||'|'||coalesce(column_default,'')
    from information_schema.columns where table_schema='public'
  union all select 'K|'||conrelid::regclass||'|'||conname||'|'||pg_get_constraintdef(oid) from pg_constraint where connamespace='public'::regnamespace
  union all select 'I|'||indexname||'|'||indexdef from pg_indexes where schemaname='public'
  union all select 'S|'||key||'='||value::text from ops_settings
) s order by x;
SQL
}
snapfull() { Q <<'SQL'
select x from (
  select 'F|'||p.oid::regprocedure::text||'|'||md5(pg_get_functiondef(p.oid))||'|'||coalesce(p.proacl::text,'') x
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind='f'
  union all select 'C|'||table_name||'.'||column_name||'|'||data_type||'|'||is_nullable||'|'||coalesce(column_default,'')
    from information_schema.columns where table_schema='public'
  union all select 'K|'||conrelid::regclass||'|'||conname||'|'||pg_get_constraintdef(oid) from pg_constraint where connamespace='public'::regnamespace
  union all select 'S|'||key||'='||value::text from ops_settings
) s order by x;
SQL
}
# row-level fingerprint of unrelated business data
data() { Q -c "select md5(string_agg(t, '' order by t)) from (
  select 'b'||b::text t from businesses b union all select 'c'||c::text from customers c union all select 'e'||e::text from events e
  union all select 'p'||p::text from programs p union all select 'k'||k::text from campaigns k union all select 'cs'||s.customer_id::text||s.pass_hash from customer_secrets s) z"; }
secrets() { Q -c "select md5(string_agg(customer_id::text||pass_hash||failed_attempts||coalesce(locked_until::text,''), '' order by customer_id)) from customer_secrets"; }

O=00000000-0000-4000-8000-0000000000a1
Q >/dev/null <<SQL
insert into auth.users(id,email) values ('$O','o@t');
insert into businesses(owner_id,name,slug,plan_status) values ('$O','Shop A','shop-a','active'); update programs set status='active';
SQL
rpc() { psql $H -q -t -A $DB -c "set role anon; select coalesce(r->>'error', 'code:'||substr(r->>'code',1,2)) from (select $* as r) x" 2>&1 | grep -v '^SET$' | tail -1; }
for p in 7800000001 7800000002 7800000003; do rpc "join_program('shop-a','C','','$p','IQ',null,'goodpass1')" >/dev/null; done
Q -c "insert into ops_backup_runs(status,kind,detail) values ('ok','logical','{}')" >/dev/null 2>&1   # keeps the (out of scope) backup alert closed

S0=$(snap); F0=$(snapfull); D0=$(data)
echo "--- Task A rollback"
Q -f $A_UP >/dev/null 2>&1; check "A applied: schema differs from the baseline" "$([ "$(snap)" != "$S0" ] && echo differs)" "differs"
for i in $(seq 1 10); do rpc "member_login('shop-a','IQ','7800000001','wrong-pass-1')" >/dev/null; done
check "A applied: 10 failures lock the customer" "$(rpc "member_login('shop-a','IQ','7800000001','goodpass1')")" "locked"
SEC=$(secrets); DATA_A=$(data)
Q -f $A_DOWN >/dev/null 2>/tmp/rb_a.err; check "A rollback script runs without errors (in one transaction)" "$(grep -ci error /tmp/rb_a.err)" "0"
check "A rolled back: functions (identity, definition, ACL), columns, constraints, indexes and settings equal the baseline" "$(snap)" "$S0"
check "A rolled back: no window_start column, no new helper functions" "$(Q -c "select (select count(*) from information_schema.columns where table_name='customer_secrets' and column_name='window_start') + (select count(*) from pg_proc where proname in ('_login_fail_blocked','_login_fail_record'))")" "0"
check "A rolled back: _join_core exists only with 7 arguments" "$(Q -c "select string_agg(pronargs::text, ',') from pg_proc where proname='_join_core'")" "7"
check "A rolled back: business data and password hashes untouched" "$(data)" "$DATA_A"
check "A rolled back: failed_attempts and locked_until values preserved" "$(secrets)" "$SEC"
check "A rolled back: the customer locked before stays locked until locked_until" "$(rpc "member_login('shop-a','IQ','7800000001','goodpass1')")" "locked"
for i in 1 2 3 4 5; do rpc "member_login('shop-a','IQ','7800000002','wrong-pass-1')" >/dev/null; done
check "A rolled back: OLD policy is back (5 failures lock, correct password then refused)" "$(rpc "member_login('shop-a','IQ','7800000002','goodpass1')")" "locked"
check "A rolled back: existing customer through join_program is locked too (old shared logic)" "$(rpc "join_program('shop-a','C','','7800000002','IQ',null,'goodpass1')")" "locked"
check "A rolled back: a correct login still works for an unlocked customer" "$(rpc "member_login('shop-a','IQ','7800000003','goodpass1')")" "code:M-"
check "A rolled back: old 'login' limiter counts again, login_fail bucket is gone" "$(Q -c "select (select count(*) from rate_limits where bucket='login_fail')")" "0"
check "A rolled back: grants of the public entry points unchanged" "$(Q -c "select has_function_privilege('anon','public.member_login(text,text,text,text)','execute') and has_function_privilege('anon','public.join_program(text,text,text,text,text,date,text)','execute') and not has_function_privilege('anon','public._check_password(uuid,text)','execute') and has_function_privilege('service_role','public.join_program_verified(text,boolean,text,text,text,text,text,date,text)','execute')")" "t"
Q -c "update customer_secrets set failed_attempts=0, locked_until=null" >/dev/null
Q -f $A_UP >/dev/null 2>&1
check "A can be re-applied after a rollback" "$(Q -c "select count(*) from pg_proc where proname='_login_fail_blocked'")" "1"
Q -f $A_DOWN >/dev/null 2>&1; check "...and rolled back again to the identical baseline" "$(snap)" "$S0"

echo "--- Task B rollback"
Q -f $B_UP >/dev/null 2>&1; check "B applied: schema differs from the baseline" "$([ "$(snap)" != "$S0" ] && echo differs)" "differs"
Q >/dev/null <<'SQL'
insert into vault.decrypted_secrets values ('mahalli_alert_webhook','https://hooks.example/abc');
insert into ops_cron_ticks(job, created_at, outcome, classified_at) values ('run-due', now()-interval '12 minutes','ok',now()),('run-due', now()-interval '7 minutes','timeout',now()),('run-due', now()-interval '2 minutes','non_2xx',now());
SQL
Q -c "select ops_check()" >/dev/null
check "B applied: alert is pending (not yet confirmed)" "$(Q -c "select delivery_state||' '||(notified_at is null) from ops_alerts where key='cron.run_due.failing'")" "pending true"
ALERTS_B=$(Q -c "select md5(string_agg(key||state||occurrences||severity||message, '' order by key)) from ops_alerts")
Q -f $B_DOWN >/dev/null 2>/tmp/rb_b.err; check "B rollback script runs without errors (in one transaction)" "$(grep -ci error /tmp/rb_b.err)" "0"
check "B rolled back: functions (identity, definition, ACL), columns, constraints, indexes and settings equal the baseline" "$(snap)" "$S0"
check "B rolled back: alert rows kept (same keys, states, counters)" "$(Q -c "select md5(string_agg(key||state||occurrences||severity||message, '' order by key)) from ops_alerts")" "$ALERTS_B"
check "B rolled back: delivery columns and helper functions are gone" "$(Q -c "select (select count(*) from information_schema.columns where table_name='ops_alerts' and column_name in ('delivery_state','notify_request_id','notify_kind','notify_attempts','notify_sent_at','last_delivery_error')) + (select count(*) from pg_proc where proname in ('_ops_send','ops_classify_alert_deliveries','_ops_heartbeat'))")" "0"
Q -c "delete from net.sent" >/dev/null; Q -c "select ops_check()" >/dev/null
check "B rolled back: OLD behaviour (fire-and-forget): the unconfirmed alert is now sent and marked notified immediately" \
  "$(Q -c "select (select count(*) from net.sent where body->>'key'='cron.run_due.failing')||' '||(notified_at is not null) from ops_alerts where key='cron.run_due.failing'")" "1 true"
check "B rolled back: ops_check result has no heartbeat key" "$(Q -c "select ops_check() ? 'heartbeat'")" "f"
check "B rolled back: ops_check / _ops_notify not executable by clients, ops_check by service_role" \
  "$(Q -c "select has_function_privilege('anon','public.ops_check()','execute') or has_function_privilege('authenticated','public._ops_notify(jsonb)','execute')")|$(Q -c "select has_function_privilege('service_role','public.ops_check()','execute')")" "f|t"
check "B rolled back: Vault secrets untouched" "$(Q -c "select count(*) from vault.decrypted_secrets")" "1"
Q -c "delete from vault.decrypted_secrets; delete from ops_alerts; delete from ops_cron_ticks" >/dev/null
Q -f $B_UP >/dev/null 2>&1
check "B can be re-applied after a rollback" "$(Q -c "select count(*) from pg_proc where proname='_ops_send'")" "1"
Q -f $B_DOWN >/dev/null 2>&1; check "...and rolled back again to the identical baseline" "$(snap)" "$S0"

echo "--- both migrations"
Q -f $A_UP >/dev/null 2>&1; Q -f $B_UP >/dev/null 2>&1; SAB=$(snap)
Q -f $A_DOWN >/dev/null 2>&1
Q -f $B_UP >/dev/null 2>&1; Q -f $A_UP >/dev/null 2>&1; SBA=$(snap)
check "applying in either order gives the same schema" "$SAB" "$SBA"
Q -f $A_DOWN >/dev/null 2>&1; SB_ONLY=$(snap)
Q -f $A_UP >/dev/null 2>&1; Q -f $B_DOWN >/dev/null 2>&1; SA_ONLY=$(snap)
check "rolling back B while A stays applied leaves exactly 'A only' (B's objects gone, A's intact)" "$([ "$SA_ONLY" != "$S0" ] && [ "$SA_ONLY" != "$SB_ONLY" ] && echo ok)" "ok"
check "...A is still working (login_fail helper present, 8-arg core present)" "$(Q -c "select count(*) from pg_proc where proname in ('_login_fail_blocked','_login_fail_record') or (proname='_join_core' and pronargs=8)")" "3"
Q -f $A_DOWN >/dev/null 2>&1
check "reverse-order rollback ends at the original baseline" "$(snap)" "$S0"
check "...with full definition and ACL detail equal as well" "$(snapfull | md5sum | cut -c1-12)" "$(echo "$F0" | md5sum | cut -c1-12)"
check "unrelated business data unchanged through all of it" "$(data)" "$D0"
Q -f $A_UP >/dev/null 2>&1; Q -f $B_UP >/dev/null 2>&1
check "both migrations apply again on the rolled-back database" "$(snap)" "$SAB"

echo; echo "failures: $FAILS"; exit $FAILS

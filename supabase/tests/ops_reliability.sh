#!/bin/bash
# Pre-launch remediation tests (F-04 join gate, F-05 cron ticks / worker runs, F-06 campaign recovery, F-07 alerts)
# on a DISPOSABLE local Postgres (127.0.0.1:55432, user pgtest, see loadtest/README.md). Never point it at production.
# pg_net, Vault and pg_cron are replaced by small stand-ins that record what would have been sent.
# Usage: supabase/tests/ops_reliability.sh   -> PASS/FAIL lines, exit code = number of failures
set -u
cd "$(dirname "$0")/../.."
H="-h 127.0.0.1 -p 55432 -U pgtest"
DB=ops_rel_test
psql $H -q postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null 2>&1
Q() { psql $H -q -t -A -v ON_ERROR_STOP=1 $DB "$@"; }
FAILS=0
check() { if [ "$2" = "$3" ]; then echo "PASS  $1"; else echo "FAIL  $1  (expected '$3', got '$2')"; FAILS=$((FAILS+1)); fi; }

Q -f loadtest/db/00-supabase-stubs.sql >/dev/null 2>&1
Q >/dev/null <<'SQL'
-- stand-ins: Vault, pg_net (records requests; responses are inserted by the tests), pg_cron (records schedules)
create schema vault; create table vault.decrypted_secrets(name text primary key, decrypted_secret text);
create schema net;
create table net.sent(id bigserial primary key, url text, body jsonb, headers jsonb, timeout_ms int);
create table net._http_response(id bigint primary key, status_code int, content text, timed_out boolean, error_msg text, created timestamptz default now());
create table net.fail(on_ boolean); insert into net.fail values (false);
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
returns bigint language plpgsql as $$ declare i bigint; begin
  if (select on_ from net.fail) then raise exception 'pg_net queue unavailable'; end if;
  insert into net.sent(url, body, headers, timeout_ms) values (url, body, headers, timeout_milliseconds) returning id into i; return i; end $$;
create schema cron; create table cron.jobs(name text primary key, schedule text, command text);
create function cron.schedule(n text, s text, c text) returns bigint language sql as $$
  insert into cron.jobs values (n, s, c) on conflict (name) do update set schedule = excluded.schedule, command = excluded.command; select 1::bigint $$;
insert into vault.decrypted_secrets values ('mahalli_cron_secret', 'cron-secret-value');
-- Supabase grants every new table, sequence and function in public to the API roles by default. Mimic it, so the
-- 'no client access' checks below prove that our migrations take the access away again (without this they are vacuous).
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
SQL
CAMP_MIG=supabase/migrations/20261203110000_campaign_delivery_recovery.sql
apply() { Q -f "$1" >/dev/null 2>/tmp/ops_mig.err || { echo "FAIL  migration $1: $(grep -i error /tmp/ops_mig.err | head -1)"; exit 1; }; }
# everything that exists in production today, then campaigns created the OLD way, then the campaign migration and what follows
for f in supabase/migrations/*.sql; do case $f in *logos_select*) continue;; esac; [[ "$f" < "$CAMP_MIG" ]] && apply "$f"; done
LO=00000000-0000-4000-8000-0000000000e5
Q >/dev/null <<SQL
insert into auth.users(id,email) values ('$LO','legacy@t');
insert into businesses(owner_id,name,slug,plan_status) values ('$LO','Legacy','legacy','active');
update programs set status='active' where business_id=(select id from businesses where slug='legacy');
insert into customers(business_id,code,first_name,phone) select b.id,'M-LEG'||g,'L'||g,'79'||lpad(g::text,8,'0') from businesses b, generate_series(1,2) g where b.slug='legacy';
insert into campaigns(id,business_id,name,text,recipients,delivered,failed,status,customer_ids,scheduled_at)
  select ('11111111-0000-4000-8000-00000000000'||n)::uuid, b.id, 'legacy'||n, 'hi', case when n=1 then 2 else 0 end, case when n=1 then 2 else 0 end, 0,
         case n when 1 then 'sent' when 2 then 'scheduled' else 'sending' end, (select array_agg(id) from customers where business_id=b.id),
         case n when 1 then now()-interval '3 days' when 2 then now()-interval '1 minute' else now()-interval '2 hours' end
  from businesses b, generate_series(1,3) n where b.slug='legacy';
SQL
for f in supabase/migrations/*.sql; do case $f in *logos_select*) continue;; esac; [[ "$f" < "$CAMP_MIG" ]] || apply "$f"; done
echo "--- existing campaigns survive the migration"
LEG=aaaaaaaa-0000-4000-8000-0000000000e5
check "an already 'sent' campaign is untouched (status, counters, no delivery rows)" \
  "$(Q -c "select status||' '||recipients||' '||delivered||' '||attempts||' '||coalesce(outcome,'-')||' '||(select count(*) from campaign_deliveries where campaign_id='11111111-0000-4000-8000-000000000001') from campaigns where id='11111111-0000-4000-8000-000000000001'")" "sent 2 2 0 - 0"
check "an old scheduled campaign is picked up by the new worker (not resumed) and gets its recipients" \
  "$(Q -c "select resumed::text from claim_campaigns('$LEG') where id='11111111-0000-4000-8000-000000000002'")$(Q -c "select count(*) from campaign_deliveries where campaign_id='11111111-0000-4000-8000-000000000002'")" "false2"
check "an old campaign stuck in 'sending' is closed as interrupted and nothing is sent for it" \
  "$(Q -c "select status||' '||outcome||' '||(select count(*) from campaign_deliveries where campaign_id='11111111-0000-4000-8000-000000000003') from campaigns where id='11111111-0000-4000-8000-000000000003'")" "failed interrupted 0"
Q -c "select count(*) from campaign_next_batch('11111111-0000-4000-8000-000000000002','$LEG',10)" >/dev/null
Q -c "select campaign_record('11111111-0000-4000-8000-000000000002','$LEG',(select jsonb_agg(jsonb_build_object('c',customer_id,'o','sent')) from campaign_deliveries where campaign_id='11111111-0000-4000-8000-000000000002'))" >/dev/null
check "...and it completes normally with the UI's fields filled" \
  "$(Q -c "select campaign_finish('11111111-0000-4000-8000-000000000002','$LEG')")$(Q -c "select status||' '||recipients||' '||delivered||' '||failed from campaigns where id='11111111-0000-4000-8000-000000000002'")" "completesent 2 2 0"
check "new migrations re-run cleanly" "$(for f in supabase/migrations/202612031*.sql; do Q -f $f >/dev/null 2>&1 || echo bad; done)" ""

O=00000000-0000-4000-8000-0000000000a1; X=00000000-0000-4000-8000-0000000000d4
Q >/dev/null <<SQL
insert into auth.users(id,email) values ('$O','o@t'),('$X','x@t');
insert into businesses(owner_id,name,slug) values ('$O','Shop','shop'),('$X','Other','other');
update programs set status='active'; update businesses set plan_status='active', plan_until=null;
select set_config('request.jwt.claim.sub','$O',false);
select add_customer((select id from businesses where slug='shop'),'C'||g,'','78000000'||lpad(g::text,2,'0'),'IQ','',null,null) from generate_series(1,8) g;
select set_config('request.jwt.claim.sub','$X',false);
select add_customer((select id from businesses where slug='other'),'Z1','','7900000001','IQ','',null,null);
SQL
SHOP=$(Q -c "select id from businesses where slug='shop'"); OTHER=$(Q -c "select id from businesses where slug='other'")
cid() { Q -c "select id from customers where first_name='$1'"; }

echo "--- F-05: cron ticks and worker runs"
check "cron job now calls run_due_tick()" "$(Q -c "select command from cron.jobs where name='mahalli-run-due-campaigns'")" "select public.run_due_tick()"
check "ops check job scheduled every 10 minutes" "$(Q -c "select schedule||' '||command from cron.jobs where name='mahalli-ops-check'")" "*/10 * * * * select public.ops_check()"
Q -c "select run_due_tick()" >/dev/null
check "tick uses a 155 s timeout, sends the Vault secret, records pg_net's id" \
  "$(Q -c "select s.timeout_ms||' '||(s.headers->>'x-cron-secret')||' '||(t.request_id=s.id) from net.sent s join ops_cron_ticks t on t.request_id=s.id")" "155000 cron-secret-value true"
R1=$(Q -c "select worker_run_begin('run-due')"); R2=$(Q -c "select coalesce(worker_run_begin('run-due')::text,'busy')")
check "second concurrent run is refused (no overlap)" "$R2" "busy"
Q -c "select worker_run_end('$R1','ok','{}')" >/dev/null
check "after the first run ends, a new one may start" "$(Q -c "select worker_run_begin('run-due') is not null")" "t"
Q -c "update ops_worker_runs set started_at=now()-interval '10 minutes' where status='running'" >/dev/null
# (each check reads in a separate statement: a statement does not see the changes of a function it calls)
NEWRUN=$(Q -c "select worker_run_begin('run-due') is not null")
check "a run killed without reporting is marked abandoned and no longer blocks" \
  "$NEWRUN $(Q -c "select count(*) from ops_worker_runs where status='abandoned'")" "t 1"
check "end refuses unknown statuses" "$(Q -c "select worker_run_end('$R1','great','{}')" 2>&1 | grep -c 'bad status')" "1"
Q -c "update ops_worker_runs set status='ok', finished_at=now() where status='running'" >/dev/null

# one tick per kind of answer; response rows are what pg_net would store
Q >/dev/null <<'SQL'
delete from ops_cron_ticks; delete from net.sent;
insert into ops_cron_ticks(id, job, request_id, created_at) select g, 'run-due', 100+g, now() - (g || ' minutes')::interval from generate_series(1,11) g;
insert into net._http_response(id, status_code, content, timed_out, error_msg) values
 (101, 200, '{"status":"ok","campaigns":{"claimed":1},"wallet":{"claimed":3,"failed":0,"aborted":false}}', false, null),
 (102, 200, '{"status":"ok","campaigns":{"claimed":0},"wallet":{"claimed":0,"failed":0,"aborted":false}}', false, null),
 (103, 200, '{"status":"partial","campaigns":{"claimed":1,"unknown":1},"wallet":{"claimed":0}}', false, null),
 (104, 200, '{"status":"busy"}', false, null),
 (105, 500, '{"status":"failed","error":"run_begin"}', false, null),
 (106, null, null, true, null),
 (107, null, null, false, 'Couldn''t resolve host name'),
 (108, 200, '<html>gateway</html>', false, null),
 (109, 200, '{"status":"ok","processed":0,"wallet":{"claimed":0,"failed":0,"aborted":false}}', false, null),
 (110, 200, '{"status":"ok","processed":0,"wallet":{"claimed":2,"failed":1,"aborted":false}}', false, null);
update ops_cron_ticks set created_at = now() - interval '20 minutes' where id = 11;   -- 111: never answered
select setval('ops_cron_ticks_id_seq', 11);
SQL
Q -c "select ops_classify_ticks()" >/dev/null
check "each tick classified truthfully (ok, empty, partial, skipped, non_2xx, timeout, http_error, garbage, old-format empty, old-format partial, no answer)" \
  "$(Q -c "select string_agg(outcome, ',' order by id) from ops_cron_ticks")" "ok,empty,partial,skipped,non_2xx,timeout,http_error,failed,empty,partial,no_response"
check "tick detail never stores more than 200 characters" "$(Q -c "select max(char_length(detail)) <= 200 from ops_cron_ticks")" "t"
Q -c "update net.fail set on_=true" >/dev/null; Q -c "select run_due_tick()" >/dev/null; Q -c "update net.fail set on_=false" >/dev/null
check "a tick that cannot even be queued is recorded as enqueue_failed (cron would still say succeeded)" \
  "$(Q -c "select outcome from ops_cron_ticks order by id desc limit 1")" "enqueue_failed"

echo "--- F-06: campaign delivery and recovery"
mk() {  # mk <name> <ids...>  -> scheduled campaign due now
  local n=$1; shift; local arr=$(printf "'%s'," "$@"); arr="array[${arr%,}]::uuid[]"
  Q -c "insert into campaigns(business_id,name,text,status,scheduled_at,customer_ids) values ('$SHOP','$n','hello','scheduled',now()-interval '1 minute',$arr) returning id"
}
A=aaaaaaaa-0000-4000-8000-000000000001; B=bbbbbbbb-0000-4000-8000-000000000002
K1=$(mk k1 $(cid C1) $(cid C2) $(cid Z1))
check "first claim fixes the audience: own customers only" \
  "$(Q -c "select count(*)||' '||(select count(*) from claim_campaigns('$A')) from campaign_deliveries where campaign_id::text not like '11111111-%'")" "0 1"
check "deliveries created for the 2 own customers, not the other shop's" "$(Q -c "select count(*) from campaign_deliveries where campaign_id='$K1'")" "2"
check "another worker cannot claim a leased campaign" "$(Q -c "select count(*) from claim_campaigns('$B')")" "0"
check "another worker gets no recipients from it" "$(Q -c "select count(*) from campaign_next_batch('$K1','$B')")" "0"
check "the owner gets its recipients, marked in flight" "$(Q -c "select count(*) from campaign_next_batch('$K1','$A')")" "2"
Q -c "select campaign_record('$K1','$A',jsonb_build_array(jsonb_build_object('c','$(cid C1)','o','sent'),jsonb_build_object('c','$(cid C2)','o','unknown','e','timeout')))" >/dev/null
check "finish: something delivered, something unknown -> partial" "$(Q -c "select campaign_finish('$K1','$A')")" "partial"
check "UI-visible fields keep their meaning (status sent, recipients=delivered=1, failed=1)" \
  "$(Q -c "select status||' '||outcome||' '||recipients||' '||delivered||' '||failed||' '||(lease_owner is null) from campaigns where id='$K1'")" "sent partial 1 1 1 true"

# crash and resume
K2=$(mk k2 $(cid C3) $(cid C4) $(cid C5) $(cid C6))
Q -c "select * from claim_campaigns('$A')" >/dev/null
Q -c "select * from campaign_next_batch('$K2','$A',2)" >/dev/null    # 2 in flight, then the worker dies
Q -c "update campaigns set lease_until=now()-interval '1 second' where id='$K2'" >/dev/null
check "expired lease -> resumable by the next run (resumed=true)" "$(Q -c "select resumed from claim_campaigns('$B')")" "t"
check "the dead run's in-flight recipients became unknown, the rest stay pending" \
  "$(Q -c "select string_agg(status,',' order by status) from campaign_deliveries where campaign_id='$K2'")" "pending,pending,unknown,unknown"
check "the new owner is never handed the unknown ones again" "$(Q -c "select count(*) from campaign_next_batch('$K2','$B',10) where customer_id in (select customer_id from campaign_deliveries where campaign_id='$K2' and last_error='interrupted')")" "0"
UNK=$(Q -c "select customer_id from campaign_deliveries where campaign_id='$K2' and last_error='interrupted' limit 1")
Q -c "select campaign_record('$K2','$A',jsonb_build_array(jsonb_build_object('c','$UNK','o','sent')))" >/dev/null
check "a late but definitive answer from the old worker is still recorded (sent)" "$(Q -c "select status from campaign_deliveries where campaign_id='$K2' and customer_id='$UNK'")" "sent"
check "the old worker can no longer push its rows back to pending" \
  "$(Q -c "select campaign_record('$K2','$A',(select jsonb_agg(jsonb_build_object('c',customer_id,'o','release')) from campaign_deliveries where campaign_id='$K2'))")" "0"

# time budget release
K3=$(mk k3 $(cid C7) $(cid C8))
Q -c "select * from claim_campaigns('$A')" >/dev/null; Q -c "select * from campaign_next_batch('$K3','$A',1)" >/dev/null
Q -c "select campaign_record('$K3','$A',(select jsonb_agg(jsonb_build_object('c',customer_id,'o','sent')) from campaign_deliveries where campaign_id='$K3' and status='sending'))" >/dev/null
FIN=$(Q -c "select campaign_finish('$K3','$A',true,'time_budget')")
check "time budget: finish(release) keeps it sending and resumable at once, attempt not spent" \
  "$FIN $(Q -c "select attempts||' '||(lease_until<now()) from campaigns where id='$K3'")" "sending 0 true"
check "next run continues with the remaining recipient only" "$(Q -c "select count(*) from claim_campaigns('$B') c join lateral campaign_next_batch(c.id,'$B') b on true where c.id='$K3'")" "1"

# retries
K4=$(mk k4 $(cid C1))
Q -c "select * from claim_campaigns('$A')" >/dev/null
for i in 1 2 3; do Q -c "select * from campaign_next_batch('$K4','$A')" >/dev/null
  Q -c "select campaign_record('$K4','$A',jsonb_build_array(jsonb_build_object('c','$(cid C1)','o','retry','e','HTTP 503')))" >/dev/null; done
check "Google 5xx retried at most 3 times, then failed" "$(Q -c "select status||' '||attempts from campaign_deliveries where campaign_id='$K4'")" "failed 3"
FIN=$(Q -c "select campaign_finish('$K4','$A')")
check "all recipients failed -> campaign failed" "$FIN $(Q -c "select status from campaigns where id='$K4'")" "partial failed"

# a worker that lost its lease (stalled past it) finishes: it must hand the campaign back, not close it
K9=$(mk k9 $(cid C6) $(cid C7) $(cid C8))
Q -c "select * from claim_campaigns('$A')" >/dev/null; Q -c "select * from campaign_next_batch('$K9','$A',1)" >/dev/null
Q -c "select campaign_record('$K9','$A',(select jsonb_agg(jsonb_build_object('c',customer_id,'o','sent')) from campaign_deliveries where campaign_id='$K9' and status='sending'))" >/dev/null
Q -c "update campaigns set lease_until=now()-interval '1 second' where id='$K9'" >/dev/null
check "lease lost: no recipients are handed out any more" "$(Q -c "select count(*) from campaign_next_batch('$K9','$A',10)")" "0"
FIN=$(Q -c "select campaign_finish('$K9','$A')")
check "lease lost: finishing hands the campaign back instead of closing it" \
  "$FIN $(Q -c "select status||' '||attempts from campaigns where id='$K9'") $(Q -c "select string_agg(status,',' order by status) from campaign_deliveries where campaign_id='$K9'")" "sending sending 1 pending,pending,sent"
check "lease lost: untouched recipients are NOT marked failed and the campaign has no outcome yet" "$(Q -c "select count(*) from campaign_deliveries where campaign_id='$K9' and status='failed'")$(Q -c "select coalesce(outcome,'-') from campaigns where id='$K9'")" "0-"
check "the next run resumes it and delivers exactly the two remaining recipients" \
  "$(Q -c "select resumed from claim_campaigns('$B') where id='$K9'") $(Q -c "select count(*) from campaign_next_batch('$K9','$B',10)")" "t 2"
Q -c "update campaigns set status='failed' where id='$K9'" >/dev/null

# tenants (API roles) cannot write worker-owned state
TENANT="set role authenticated; select set_config('request.jwt.claim.sub','$O',false);"
Q -c "insert into campaigns(id,business_id,text,status,scheduled_at,customer_ids) values ('99999999-0000-4000-8000-000000000009','$SHOP','guard','sending',now(),'{}')" >/dev/null
Q -c "update campaigns set status='scheduled', lease_owner='$B', lease_until=now()+interval '1 day', attempts=3, outcome='complete', last_error='x' where id='99999999-0000-4000-8000-000000000009'" >/dev/null
G=$(Q <<SQL 2>&1
$TENANT
insert into campaigns(business_id,text,status,scheduled_at,customer_ids,lease_owner,lease_until,attempts,outcome,last_error,started_at,finished_at)
  values ('$SHOP','guard','scheduled',now()+interval '1 day','{}','$A',now(),4,'interrupted','x',now(),now())
  returning (lease_owner is null)::text||' '||attempts||' '||(outcome is null)::text||' '||(last_error is null)::text||' '||(started_at is null)::text||' '||(finished_at is null)::text;
SQL
)
check "tenant INSERT: worker-owned columns are forced to empty" "$(echo "$G" | grep -v '^SET\|^$\|set_config\|^ *$' | tail -1)" "true 0 true true true true"
check "tenant cannot create a campaign that is already 'sending'" "$(Q <<SQL 2>&1 | grep -c 'not allowed'
$TENANT
insert into campaigns(business_id,text,status,scheduled_at,customer_ids) values ('$SHOP','guard','sending',now(),'{}');
SQL
)" "1"
Q -c "update campaigns set lease_owner='$B', lease_until=now()+interval '5 minutes', attempts=2, outcome='partial', last_error='worker', started_at=now() where id='99999999-0000-4000-8000-000000000009'" >/dev/null
Q <<SQL >/dev/null 2>&1
$TENANT
update campaigns set lease_owner=null, lease_until=null, attempts=0, outcome='interrupted', last_error='forged', started_at=null, status='scheduled', name='renamed'
  where id='99999999-0000-4000-8000-000000000009';
SQL
check "tenant UPDATE cannot change lease, attempts, outcome, error or timestamps" \
  "$(Q -c "select (lease_owner='$B')::text||' '||attempts||' '||outcome||' '||last_error||' '||(started_at is not null)::text from campaigns where id='99999999-0000-4000-8000-000000000009'")" "true 2 partial worker true"
check "tenant UPDATE of ordinary fields still works (the app's behaviour is unchanged)" \
  "$(Q -c "select name||' '||status from campaigns where id='99999999-0000-4000-8000-000000000009'")" "renamed scheduled"
Q <<SQL >/dev/null 2>&1
$TENANT
delete from campaigns where id='99999999-0000-4000-8000-000000000009';
SQL
check "tenant can still delete (cancel) their own campaign" "$(Q -c "select count(*) from campaigns where id='99999999-0000-4000-8000-000000000009'")" "0"

# exhausted, legacy, plan inactive, deleted
K5=$(mk k5 $(cid C2))
Q -c "select * from claim_campaigns('$A')" >/dev/null
Q -c "update campaigns set attempts=5, lease_until=now()-interval '1 second' where id='$K5'" >/dev/null
Q -c "select * from claim_campaigns('$B')" >/dev/null
check "resumed 5 times -> closed with what was delivered, pending recipient marked failed" \
  "$(Q -c "select c.status||' '||c.last_error||' '||d.status from campaigns c join campaign_deliveries d on d.campaign_id=c.id where c.id='$K5'")" "failed attempts_exhausted failed"
L=$(Q -c "insert into campaigns(business_id,text,status,scheduled_at,customer_ids) values ('$SHOP','old','sending',now()-interval '2 hours',array['$(cid C3)']::uuid[]) returning id")
Q -c "select * from claim_campaigns('$A')" >/dev/null
check "left 'sending' by the previous worker -> closed as interrupted, never resent" \
  "$(Q -c "select status||' '||outcome||' '||(select count(*) from campaign_deliveries where campaign_id='$L') from campaigns where id='$L'")" "failed interrupted 0"
Q -c "update businesses set plan_status='suspended' where id='$SHOP'" >/dev/null; K6=$(mk k6 $(cid C4))
Q -c "select * from claim_campaigns('$A')" >/dev/null; Q -c "update businesses set plan_status='active' where id='$SHOP'" >/dev/null
check "shop not active -> due campaign not sent" "$(Q -c "select status||' '||outcome from campaigns where id='$K6'")" "failed plan_inactive"
K7=$(mk k7 $(cid C5)); Q -c "select * from claim_campaigns('$A')" >/dev/null; Q -c "delete from campaigns where id='$K7'" >/dev/null
check "owner cancels mid-send -> worker calls are harmless" \
  "$(Q -c "select campaign_record('$K7','$A','[{\"c\":\"$(cid C5)\",\"o\":\"sent\"}]')||' '||campaign_finish('$K7','$A')||' '||(select count(*) from campaign_next_batch('$K7','$A'))")" "0 not_owner 0"

# concurrent workers: two claims at the same moment never share a campaign
K8=$(mk k8 $(cid C6))
( psql $H -q -t -A $DB -c "begin; select count(*) from claim_campaigns('$A'); select pg_sleep(1.5); commit;" > /tmp/ops_c1.out ) &
sleep 0.3
( psql $H -q -t -A $DB -c "select count(*) from claim_campaigns('$B');" > /tmp/ops_c2.out ) &
wait
check "two workers at once: the campaign is claimed exactly once" "$(( $(head -1 /tmp/ops_c1.out) + $(head -1 /tmp/ops_c2.out) ))" "1"

echo "--- F-07: alerts"
Q >/dev/null <<'SQL'
delete from ops_cron_ticks; delete from net.sent; delete from net._http_response; delete from ops_alerts;
insert into ops_cron_ticks(job, request_id, created_at, outcome, classified_at) values
  ('run-due', null, now()-interval '12 minutes', 'ok', now()), ('run-due', null, now()-interval '7 minutes', 'timeout', now()),
  ('run-due', null, now()-interval '2 minutes', 'non_2xx', now());
SQL
Q -c "select ops_check()" >/dev/null
check "2 of the last 3 ticks failed -> critical alert opened" "$(Q -c "select severity||' '||state from ops_alerts where key='cron.run_due.failing'")" "critical open"
check "no webhook configured -> nothing sent, alert kept for later delivery" "$(Q -c "select count(*)||' '||(select count(*) from ops_alerts where notified_at is not null) from net.sent")" "0 0"
Q -c "insert into vault.decrypted_secrets values ('mahalli_alert_webhook','https://hooks.example/abc')" >/dev/null
Q -c "select ops_check()" >/dev/null; Q -c "select ops_check()" >/dev/null; Q -c "select ops_check()" >/dev/null
check "webhook set -> each open alert sent once, not on every check (dedup)" "$(Q -c "select count(*) from net.sent where body->>'key'='cron.run_due.failing'")" "1"
check "occurrences keep counting while open" "$(Q -c "select occurrences >= 4 from ops_alerts where key='cron.run_due.failing'")" "t"
# B2: an alert counts as delivered only after a 2xx response is seen; acknowledge the pending requests like pg_net would
ack() { Q -c "insert into net._http_response(id, status_code) select notify_request_id, 200 from ops_alerts where notify_request_id is not null on conflict do nothing" >/dev/null; }
check "before any response the alert is pending, not delivered" "$(Q -c "select delivery_state||' '||(notified_at is null) from ops_alerts where key='cron.run_due.failing'")" "pending true"
ack; Q -c "select ops_check()" >/dev/null
check "a 2xx response confirms delivery" "$(Q -c "select delivery_state||' '||(notified_at is not null) from ops_alerts where key='cron.run_due.failing'")" "ok true"
Q -c "update ops_alerts set notified_at=now()-interval '7 hours' where key='cron.run_due.failing'" >/dev/null; Q -c "select ops_check()" >/dev/null
check "still open after 6 hours -> sent again" "$(Q -c "select count(*) from net.sent where body->>'key'='cron.run_due.failing'")" "2"
ack; Q -c "select ops_check()" >/dev/null   # the re-notification above is confirmed
Q -c "insert into ops_cron_ticks(job, created_at, outcome, classified_at) values ('run-due', now(), 'ok', now()), ('run-due', now(), 'empty', now())" >/dev/null
Q -c "select ops_check()" >/dev/null; Q -c "select ops_check()" >/dev/null
check "condition cleared -> resolved and one 'resolved' message" \
  "$(Q -c "select state||' '||(select count(*) from net.sent where body->>'key'='cron.run_due.failing' and body->>'state'='resolved') from ops_alerts where key='cron.run_due.failing'")" "resolved 1"
Q -c "update net.fail set on_=true" >/dev/null; Q -c "update customers set wallet_issued_at=now(), wallet_dirty=true, wallet_sync_attempts=6, wallet_sync_error='HTTP 500' where first_name='C1'" >/dev/null
OK=$(Q -c "select ops_check() ? 'open'")
check "webhook delivery failing -> ops_check still succeeds, alert stays unsent" \
  "$OK $(Q -c "select notified_at is null from ops_alerts where key='wallet.sync_failing'")" "t t"
Q -c "update net.fail set on_=false" >/dev/null; Q -c "update ops_alerts set notify_sent_at = now() - interval '11 minutes' where key='wallet.sync_failing'" >/dev/null   # back-off elapsed
Q -c "select ops_check()" >/dev/null
check "payload carries counts and error categories, no customer name or phone" \
  "$(Q -c "select count(*) from net.sent where body->>'key'='wallet.sync_failing' and body::text not like '%C1%' and body::text not like '%7800000001%' and body->'detail'->>'HTTP 500'='1'")" "1"
Q -c "insert into ops_worker_runs(worker,status,finished_at,summary) select 'run-due','partial',now(),'{\"wallet\":{\"auth_error\":true}}' from generate_series(1,3)" >/dev/null
Q -c "select ops_check()" >/dev/null
check "Google credentials refused 3 runs in a row -> critical" "$(Q -c "select severity from ops_alerts where key='wallet.google_auth' and state='open'")" "critical"
Q -c "insert into campaigns(business_id,text,status,scheduled_at,lease_owner,lease_until) values ('$SHOP','x','sending',now()-interval '1 hour','$A',now()-interval '20 minutes')" >/dev/null
Q -c "select ops_check()" >/dev/null
check "campaign sending without progress -> stuck alert with campaign ids only" "$(Q -c "select jsonb_array_length(detail->'campaign_ids') from ops_alerts where key='campaign.stuck' and state='open'")" "1"
check "interrupted legacy campaign -> manual-check alert" "$(Q -c "select state from ops_alerts where key='campaign.interrupted'")" "open"
Q -c "insert into customers(business_id,code,first_name,phone,source) select '$OTHER','M-SPIKE'||g,'S','77'||lpad(g::text,8,'0'),'qr' from generate_series(1,40) g" >/dev/null
Q -c "insert into events(business_id,customer_id,kind) select '$OTHER',id,'join' from customers where code like 'M-SPIKE%'" >/dev/null
Q -c "select ops_check()" >/dev/null
check "40 QR sign-ups in an hour for one shop -> registration alert for that shop" "$(Q -c "select count(*) from ops_alerts where key='registration.spike:$OTHER' and state='open'")" "1"
check "no verified backup recorded -> backup alert" "$(Q -c "select state from ops_alerts where key='backup.stale'")" "open"
Q -c "select ops_record_backup('ok','logical','{\"bytes\":1}')" >/dev/null; Q -c "select ops_check()" >/dev/null
check "verified backup recorded -> backup alert resolved" "$(Q -c "select state from ops_alerts where key='backup.stale'")" "resolved"
Q -c "select ops_record_backup('failed','logical',null)" >/dev/null; Q -c "select ops_check()" >/dev/null
check "a failed backup after the last good one -> critical" "$(Q -c "select severity||' '||state from ops_alerts where key='backup.failed'")" "critical open"

echo "--- F-07b: every remaining rule"
Q >/dev/null <<'SQL'
delete from ops_cron_ticks; delete from net.sent; delete from ops_worker_runs;
SQL
Q -c "select ops_check()" >/dev/null
check "no tick has ever been recorded -> 'job stopped' does not fire" "$(Q -c "select count(*) from ops_alerts where key='cron.run_due.missing' and state='open'")" "0"
Q -c "insert into ops_cron_ticks(job, created_at, outcome, classified_at) values ('run-due', now()-interval '30 minutes', 'ok', now())" >/dev/null
Q -c "select ops_check()" >/dev/null
check "ticks stopped for 30 minutes -> critical" "$(Q -c "select severity from ops_alerts where key='cron.run_due.missing' and state='open'")" "critical"
Q -c "insert into ops_cron_ticks(job, created_at, outcome, classified_at) select 'run-due', now()-(g||' minutes')::interval, 'partial', now() from generate_series(1,3) g" >/dev/null
Q -c "select ops_check()" >/dev/null
check "3 partial runs in a row -> warning (not critical)" "$(Q -c "select severity from ops_alerts where key='cron.run_due.partial' and state='open'")" "warning"
check "'job stopped' resolves once ticks are recent" "$(Q -c "select state from ops_alerts where key='cron.run_due.missing'")" "resolved"
Q -c "insert into ops_cron_ticks(job, created_at, outcome, classified_at) values ('run-due', now(), 'skipped', now()), ('run-due', now(), 'skipped', now())" >/dev/null
Q -c "select ops_check()" >/dev/null
check "skipped ticks (a run was still busy) are neither failures nor successes: the partial alert stays" "$(Q -c "select state from ops_alerts where key='cron.run_due.partial'")" "open"
Q -c "insert into ops_worker_runs(worker,status,finished_at) values ('run-due','failed',now()),('run-due','abandoned',now())" >/dev/null
Q -c "select ops_check()" >/dev/null
check "2 failed or killed runs within an hour -> warning" "$(Q -c "select severity from ops_alerts where key='worker.run_due.failed' and state='open'")" "warning"
Q -c "update customers set wallet_issued_at=now(), wallet_dirty=true, wallet_sync_attempts=20, wallet_sync_error='HTTP 500' where first_name='C2'" >/dev/null
Q -c "select ops_check()" >/dev/null
check "cards at the 20-attempt cap -> warning, nothing personal in it" \
  "$(Q -c "select (message ~ '^[0-9]+ Wallet cards')::text||' '||(detail is null)::text from ops_alerts where key='wallet.sync_given_up' and state='open'")" "true true"
Q -c "insert into customers(business_id,code,first_name,phone,source) select '$OTHER','M-GS'||g,'S','75'||lpad(g::text,8,'0'),'qr' from generate_series(1,270) g" >/dev/null
Q -c "insert into events(business_id,customer_id,kind) select '$OTHER',id,'join' from customers where code like 'M-GS%'" >/dev/null
Q -c "select ops_check()" >/dev/null
check "300+ QR sign-ups in an hour overall -> global registration alert" "$(Q -c "select state from ops_alerts where key='registration.global_spike'")" "open"
check "the unknown delivery outcomes of the campaigns above are an alert with campaign ids and a count only" \
  "$(Q -c "select (state='open')::text||' '||(detail->>'recipients' ~ '^[0-9]+$')::text||' '||(jsonb_typeof(detail->'campaign_ids'))||' '||(message !~* '(name|phone)')::text from ops_alerts where key='campaign.unknown_delivery'")" "true true array true"
Q -c "select ops_record_backup('ok','logical','{\"integrity_ok\":false,\"rows\":3}')" >/dev/null; Q -c "select ops_check()" >/dev/null
check "a backup taken from inconsistent data is kept but flagged" "$(Q -c "select severity||' '||state from ops_alerts where key='backup.integrity'")" "warning open"
Q -c "select ops_record_backup('ok','logical','{\"integrity_ok\":true,\"rows\":3}')" >/dev/null; Q -c "select ops_check()" >/dev/null
check "next clean backup clears the flag" "$(Q -c "select state from ops_alerts where key='backup.integrity'")" "resolved"
check "all 15 rules have fired at least once in this run" \
  "$(Q -c "select count(distinct regexp_replace(key, ':.*', '')) from ops_alerts")" "15"
echo "--- F-04: sign-up gate"
J="select join_program('shop','New','','7700000099','IQ',null,'password1')"
check "flag off: sign-up through the page works exactly as before" "$(Q -c "select set_config('request.headers','{\"cf-connecting-ip\":\"10.0.0.1\"}',false); $J" | tail -1 | grep -c '"code"')" "1"
Q -c "update ops_settings set value='true' where key='captcha_required'" >/dev/null
check "flag on: direct sign-up refused with captcha_required" "$(Q -c "select set_config('request.headers','{\"cf-connecting-ip\":\"10.0.0.2\"}',false); $J" | tail -1)" '{"error": "captcha_required"}'
V="select join_program_verified('10.0.0.3',false,'shop','Ver','','7700000098','IQ',null,'password1')"
check "flag on: verified path (service role) signs up" "$(Q -c "$V" | grep -c '"code"')" "1"
check "verified path keeps per-IP limit (30/h on the real client IP)" \
  "$(Q -c "select count(*) filter (where r->>'error'='rate_limited') from (select join_program_verified('10.0.0.4',false,'shop','R'||g,'','77100000'||lpad(g::text,2,'0'),'IQ',null,'password1') r from generate_series(1,31) g) x")" "1"
check "provider down -> strict limit (5/h) on that IP" \
  "$(Q -c "select count(*) filter (where r->>'error'='rate_limited') from (select join_program_verified('10.0.0.5',true,'shop','S'||g,'','77200000'||lpad(g::text,2,'0'),'IQ',null,'password1') r from generate_series(1,7) g) x")" "2"
check "another IP is not affected" "$(Q -c "select join_program_verified('10.0.0.6',true,'shop','T','','7730000001','IQ',null,'password1') ? 'code'")" "t"
check "existing member, wrong password -> wrong_password (unchanged rules)" \
  "$(Q -c "select join_program_verified('10.0.0.7',false,'shop','Ver','','7700000098','IQ',null,'password2')->>'error'")" "wrong_password"
check "member added by the merchant cannot be claimed (unchanged rules)" \
  "$(Q -c "select join_program_verified('10.0.0.7',false,'shop','X','','7800000001','IQ',null,'password1')->>'error'")" "added_by_merchant"
Q -c "update ops_settings set value='false' where key='captcha_required'" >/dev/null
Q -c "insert into businesses(owner_id,name,slug,plan_status) values ('$X','Third','third','active')" >/dev/null; Q -c "update programs set status='active'" >/dev/null
check "anon page path still rate-limited per IP (31st call refused)" \
  "$(Q -c "select set_config('request.headers','{\"cf-connecting-ip\":\"10.9.9.9\"}',false); select count(*) filter (where r->>'error'='rate_limited') from (select join_program('third','P'||g,'','77400000'||lpad(g::text,2,'0'),'IQ',null,'password1') r from generate_series(1,31) g) x" | tail -1)" "1"
Q -c "insert into customers(business_id,code,first_name,phone,source) select '$OTHER','M-CAP'||g,'S','76'||lpad(g::text,8,'0'),'qr' from generate_series(1,20) g" >/dev/null
Q -c "insert into events(business_id,customer_id,kind) select '$OTHER',id,'join' from customers where code like 'M-CAP%'" >/dev/null
check "per-shop cap still enforced on the verified path (shop 'other' now has 60 QR sign-ups this hour)" \
  "$(Q -c "select join_program_verified('10.1.1.1',false,'other','Cap','','7750000001','IQ',null,'password1')" 2>&1 | grep -c 'too many joins')" "1"

echo "--- grants"
for f in "join_program_verified(text,boolean,text,text,text,text,text,date,text)" "_join_core(text,text,text,text,text,text,date,text)" "claim_campaigns(uuid,int,int)" \
         "campaign_record(uuid,uuid,jsonb)" "worker_run_begin(text,int)" "ops_check()" "ops_record_backup(text,text,jsonb)" "run_due_tick()"; do
  check "anon and authenticated cannot execute $f" \
    "$(Q -c "select has_function_privilege('anon','public.$f','execute') or has_function_privilege('authenticated','public.$f','execute')")" "f"
done
check "join_program still executable by anon (the page uses it)" "$(Q -c "select has_function_privilege('anon','public.join_program(text,text,text,text,text,date,text)','execute')")" "t"
for tb in ops_worker_runs ops_cron_ticks campaign_deliveries ops_alerts ops_settings ops_backup_runs; do
  check "no client access to $tb" "$(Q -c "select has_table_privilege('anon','public.$tb','select') or has_table_privilege('authenticated','public.$tb','select')")" "f"
done

echo "failures: $FAILS"
psql $H -q postgres -c "drop database if exists $DB" >/dev/null 2>&1
exit $FAILS

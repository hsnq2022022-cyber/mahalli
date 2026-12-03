#!/bin/bash
# Stamp integrity tests: one successful scan = exactly one stamp; no duplicates; designs never touch balances.
# Runs on a DISPOSABLE local Postgres (127.0.0.1:55432, user pgtest, see loadtest/README.md). Never point it at production.
# Calls are made as the 'authenticated' role with a JWT subject, like PostgREST does for the app.
# Usage: supabase/tests/stamp_integrity.sh   -> PASS/FAIL lines, exit code = number of failures
set -u
cd "$(dirname "$0")/../.."
H="-h 127.0.0.1 -p 55432 -U pgtest"
DB=stamp_integrity_test
psql $H -q postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null 2>&1
Q() { psql $H -q -t -A -v ON_ERROR_STOP=1 $DB "$@"; }
FAILS=0
check() { if [ "$2" = "$3" ]; then echo "PASS  $1"; else echo "FAIL  $1  (expected '$3', got '$2')"; FAILS=$((FAILS+1)); fi; }

O=00000000-0000-4000-8000-0000000000a1; X=00000000-0000-4000-8000-0000000000d4; P=00000000-0000-4000-8000-0000000000e5
own()  { psql $H -q -t -A $DB -c "set role authenticated; select set_config('request.jwt.claim.sub','$O',false); $1" 2>&1; }
other(){ psql $H -q -t -A $DB -c "set role authenticated; select set_config('request.jwt.claim.sub','$X',false); $1" 2>&1; }
ptsown(){ psql $H -q -t -A $DB -c "set role authenticated; select set_config('request.jwt.claim.sub','$P',false); $1" 2>&1; }
uid() { Q -c "select gen_random_uuid()"; }
cust() { Q -c "select id from customers where first_name='$1'"; }
bal()  { Q -c "select balance||'/'||earned||'/'||rewards||'/'||redeemed from customers where first_name='$1'"; }
nev()  { Q -c "select count(*) from events e join customers c on c.id=e.customer_id where c.first_name='$1' and e.kind='earn'"; }
age_stamps() { Q -c "update events set created_at = created_at - interval '1 minute' where kind='earn' and customer_id=(select id from customers where first_name='$1')" >/dev/null; }

Q -f loadtest/db/00-supabase-stubs.sql >/dev/null 2>&1
Q >/dev/null <<'SQL'
create schema vault; create table vault.decrypted_secrets(name text primary key, decrypted_secret text);
create schema net; create table net._http_response(id bigint primary key, status_code int, content text, timed_out boolean, error_msg text, created timestamptz default now());
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$ select 1::bigint $$;
create schema cron; create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ select 1::bigint $$;
-- Supabase grants every new table and function in public to the API roles by default: mimic it
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
SQL
NEW=supabase/migrations/20261203140000_one_stamp_per_scan.sql
for f in supabase/migrations/*.sql; do case $f in *logos_select*) continue;; esac; [[ "$f" < "$NEW" ]] || continue
  Q -f "$f" >/dev/null 2>/tmp/stamp_mig.err || { echo "FAIL  migration $f: $(grep -i error /tmp/stamp_mig.err | head -1)"; exit 1; }; done

echo "--- existing data before the stamp migration (made with the OLD earn: quantities up to 10)"
Q >/dev/null <<SQL
insert into auth.users(id,email) values ('$O','o@t'),('$X','x@t'),('$P','p@t');
insert into businesses(owner_id,name,slug,plan_status) values ('$O','Shop','shop','active'),('$X','Other','other','active'),('$P','Points','pts','active');
update programs set status='active', required=8 where business_id in (select id from businesses where slug in ('shop','other'));
update programs set status='active', type='points', required=100, points_per_unit=1000 where business_id=(select id from businesses where slug='pts');
select set_config('request.jwt.claim.sub','$O',false);
select add_customer((select id from businesses where slug='shop'),'L'||g,'','78000000'||lpad(g::text,2,'0'),'IQ','',null,null) from generate_series(1,3) g;
select earn((select id from customers where first_name='L1'),3);
select earn((select id from customers where first_name='L2'),8);
select earn((select id from customers where first_name='L3'),10);
select redeem((select id from customers where first_name='L2'));
select set_config('request.jwt.claim.sub','$X',false);
select add_customer((select id from businesses where slug='other'),'Z1','','7900000001','IQ','',null,null);
select set_config('request.jwt.claim.sub','$P',false);
select add_customer((select id from businesses where slug='pts'),'P1','','7700000001','IQ','',null,null);
SQL
SNAP="select md5(string_agg(concat_ws(':',id,balance,earned,rewards,redeemed,expired,last_visit,wallet_version),',' order by id)) from customers"
SNAPE="select count(*)||'/'||md5(string_agg(concat_ws(':',id,kind,amount,delta,customer_id,request_id,created_at),',' order by id)) from events"
SNAPG="select count(*)||'/'||md5(string_agg(concat_ws(':',id,status,customer_id,expires_at),',' order by id)) from reward_grants"
b0=$(Q -c "$SNAP"); e0=$(Q -c "$SNAPE"); g0=$(Q -c "$SNAPG"); old=$(Q -c "select string_agg(first_name||'='||balance||'/'||earned||'/'||rewards||'/'||redeemed,' ' order by first_name) from customers where first_name like 'L%'")
check "fixture built with the old rules" "$old" "L1=3/3/0/0 L2=0/8/0/1 L3=2/10/1/0"
Q -f $NEW >/dev/null 2>/tmp/stamp_mig.err || { echo "FAIL  migration $NEW: $(grep -i error /tmp/stamp_mig.err | head -1)"; exit 1; }
check "applying the stamp migration keeps every customer balance, counter and wallet version" "$(Q -c "$SNAP")" "$b0"
check "...every ledger event (incl. the old 8- and 10-stamp events)" "$(Q -c "$SNAPE")" "$e0"
check "...and every reward grant" "$(Q -c "$SNAPG")" "$g0"
Q -f $NEW >/dev/null 2>&1; check "the migration can be run twice (idempotent)" "$?" "0"
check "the stamp-interval setting exists with the default of 10 seconds" "$(Q -c "select value::text from ops_settings where key='stamp_min_interval_seconds'")" "10"

echo "--- one valid scan = exactly one stamp"
own "select add_customer((select id from businesses where slug='shop'),'N1','','7800000011','IQ','',null,null);" >/dev/null
N1=$(cust N1); R1=$(uid)
own "select earn('$N1',1,'$R1');" >/dev/null
check "one scan -> balance 1, earned 1, one earn event of amount 1" "$(bal N1) $(nev N1) $(Q -c "select amount from events where request_id='$R1'")" "1/1/0/0 1 1"

echo "--- the same request again (double-click, retry, timeout + resubmit)"
own "select earn('$N1',1,'$R1');" >/dev/null; own "select earn('$N1',1,'$R1');" >/dev/null
check "repeating the same request adds nothing" "$(bal N1) $(nev N1)" "1/1/0/0 1"
age_stamps N1
own "select earn('$N1',1,'$R1');" >/dev/null
check "a retry long after the stamp (outside the interval) adds nothing either" "$(bal N1) $(nev N1)" "1/1/0/0 1"
out=$(own "select earn('$N1',1,'$R1') ;"); check "...and returns the card as it is" "$(echo "$out" | grep -c ERROR)" "0"

echo "--- the cashier cannot choose a quantity"
for a in 2 3 8 10 100000 0 -1; do
  out=$(own "select earn('$N1',$a,'$(uid)');"); check "amount $a is refused by the server" "$(echo "$out" | grep -c 'invalid amount')" "1"
done
check "...and nothing was stamped by those attempts" "$(bal N1) $(nev N1)" "1/1/0/0 1"
out=$(own "select earn('$N1',2,'$R1');"); check "same request id with another amount is refused (not silently re-applied)" "$(echo "$out" | grep -c 'request_id reused\|invalid amount')" "1"

echo "--- a second scan of the same customer a moment later (repeated QR scan, second device)"
own "select earn('$N1',1,'$(uid)');" >/dev/null          # a normal, new scan: allowed (the earlier stamp is a minute old)
check "a new scan a minute after the previous one is a normal new stamp" "$(bal N1) $(nev N1)" "2/2/0/0 2"
R2=$(uid); out=$(own "select earn('$N1',1,'$R2');")
check "a NEW request id within 10 seconds of that stamp is refused as a duplicate scan" "$(echo "$out" | grep -c duplicate_scan)" "1"
check "...and awards nothing" "$(bal N1) $(nev N1)" "2/2/0/0 2"
check "...and no ledger row exists for the refused request" "$(Q -c "select count(*) from events where request_id='$R2'")" "0"
age_stamps N1
own "select earn('$N1',1,'$R2');" >/dev/null
check "the same cashier action after the interval is accepted" "$(bal N1) $(nev N1)" "3/3/0/0 3"
Q -c "update ops_settings set value='0'::jsonb where key='stamp_min_interval_seconds'" >/dev/null
own "select earn('$N1',1,'$(uid)');" >/dev/null
check "interval 0 switches the duplicate guard off (the one-stamp rule still applies)" "$(bal N1)" "4/4/0/0"
Q -c "update ops_settings set value='10'::jsonb where key='stamp_min_interval_seconds'" >/dev/null

echo "--- concurrent requests"
own "select add_customer((select id from businesses where slug='shop'),'N2','','7800000012','IQ','',null,null);" >/dev/null; N2=$(cust N2)
for i in $(seq 1 12); do ( own "select earn('$N2',1,'$(uid)');" > /tmp/stamp_c$i.out ) & done; wait
check "12 simultaneous scans with different ids -> exactly ONE stamp" "$(bal N2) $(nev N2)" "1/1/0/0 1"
check "...the other 11 were refused as duplicates" "$(cat /tmp/stamp_c*.out | grep -c duplicate_scan)" "11"
age_stamps N2; RS=$(uid)
for i in $(seq 1 12); do ( own "select earn('$N2',1,'$RS');" > /tmp/stamp_s$i.out ) & done; wait
check "12 simultaneous copies of ONE request -> exactly one stamp, no errors" "$(bal N2) $(nev N2) $(cat /tmp/stamp_s*.out | grep -c ERROR)" "2/2/0/0 2 0"
check "...and exactly one ledger row carries that request id" "$(Q -c "select count(*) from events where request_id='$RS'")" "1"
rm -f /tmp/stamp_c*.out /tmp/stamp_s*.out
out=$(Q -c "insert into events(business_id,customer_id,kind,amount,delta,request_id) select business_id,id,'earn',1,1,'$RS' from customers where first_name='N2'" 2>&1)
check "the database itself rejects a second ledger row with the same request id (unique index)" "$(echo "$out" | grep -c 'duplicate key')" "1"

echo "--- a retry after a lost answer, then a genuinely new scan"
own "select add_customer((select id from businesses where slug='shop'),'N3','','7800000013','IQ','',null,null);" >/dev/null; N3=$(cust N3); RT=$(uid)
own "select earn('$N3',1,'$RT');" >/dev/null    # applied, the answer was lost
own "select earn('$N3',1,'$RT');" >/dev/null    # the cashier presses again: same operation
check "applied once although it was sent twice" "$(bal N3) $(nev N3)" "1/1/0/0 1"
age_stamps N3; own "select earn('$N3',1,'$(uid)');" >/dev/null
check "a later scan is a new stamp" "$(bal N3) $(nev N3)" "2/2/0/0 2"

echo "--- failed scans award nothing"
own "select add_customer((select id from businesses where slug='shop'),'F1','','7800000014','IQ','',null,null);" >/dev/null; F1=$(cust F1)
b=$(Q -c "$SNAP"); e=$(Q -c "$SNAPE")
out=$(other "select earn('$F1',1,'$(uid)');"); check "another shop's cashier -> not allowed" "$(echo "$out" | grep -c 'not allowed')" "1"
out=$(psql $H -q -t -A $DB -c "set role anon; select earn('$F1',1,'$(uid)');" 2>&1); check "a visitor (anon) -> no permission" "$(echo "$out" | grep -c 'permission denied')" "1"
out=$(own "select earn('00000000-0000-4000-8000-000000000999',1,'$(uid)');"); check "unknown customer -> not allowed" "$(echo "$out" | grep -c 'not allowed')" "1"
RC=$(uid); own "select resolve_request('$F1','$RC');" >/dev/null
out=$(own "select earn('$F1',1,'$RC');"); check "a request the server already cancelled -> refused" "$(echo "$out" | grep -c request_cancelled)" "1"
Q -c "update programs set status='draft' where business_id=(select id from businesses where slug='shop')" >/dev/null
out=$(own "select earn('$F1',1,'$(uid)');"); check "inactive program -> refused" "$(echo "$out" | grep -c 'program is not active')" "1"
Q -c "update programs set status='active' where business_id=(select id from businesses where slug='shop'); update businesses set plan_status='suspended' where slug='shop'" >/dev/null
out=$(own "select earn('$F1',1,'$(uid)');"); check "suspended shop -> refused" "$(echo "$out" | grep -c plan_inactive)" "1"
Q -c "update businesses set plan_status='active' where slug='shop'" >/dev/null
check "none of those attempts changed a balance or wrote an event" "$(Q -c "$SNAP") $(Q -c "$SNAPE")" "$b $e"
check "the customer can still be stamped normally afterwards" "$(own "select earn('$F1',1,'$(uid)');" | grep -c ERROR) $(bal F1)" "0 1/1/0/0"

echo "--- completing a card, and redeeming, are separate and unchanged"
own "select add_customer((select id from businesses where slug='shop'),'C1','','7800000015','IQ','',null,null);" >/dev/null; C1=$(cust C1)
for i in 1 2 3 4 5 6 7 8; do own "select earn('$C1',1,'$(uid)');" >/dev/null; age_stamps C1; done
check "8 scans of one stamp each complete the card: balance 0, one reward, 8 events + 1 reward_issued" \
  "$(bal C1) $(nev C1) $(Q -c "select count(*) from events where kind='reward_issued' and customer_id='$C1'")" "0/8/1/0 8 1"
out=$(own "select redeem('$C1','$(uid)');"); check "redeeming straight after a stamp is not blocked by the stamp interval" "$(echo "$out" | grep -c ERROR) $(bal C1)" "0 0/8/0/1"

echo "--- points programs keep their behaviour (amount comes from the purchase value)"
ptsown "select earn((select id from customers where first_name='P1'),37,'$(uid)');" >/dev/null
ptsown "select earn((select id from customers where first_name='P1'),5,'$(uid)');" >/dev/null
check "points: any amount, back to back, accepted" "$(Q -c "select balance||'/'||earned from customers where first_name='P1'")" "42/42"

echo "--- design and program edits never touch customer data"
b=$(Q -c "$SNAP"); e=$(Q -c "$SNAPE"); g=$(Q -c "$SNAPG"); rt=$(Q -c "select count(*) from request_tombstones")
own "update card_designs set shape='progress', bg='#112233', fg='#ffffff', accent='#ff9900', emoji='x', logo_url=null, published=true, updated_at=now() where business_id=(select id from businesses where slug='shop');
     update card_designs set shape='number', published=false where business_id=(select id from businesses where slug='shop');
     update card_designs set shape='balance', emoji='y' where business_id=(select id from businesses where slug='shop');
     update card_designs set shape='stamps', bg='#0F52BA', published=true where business_id=(select id from businesses where slug='shop');
     update businesses set name='Shop renamed' where slug='shop';
     update programs set reward_name='Free cake', reward_value='1', reward_validity='always' where business_id=(select id from businesses where slug='shop');" >/dev/null
check "design (shape, colours, icon, logo), publish/unpublish, shop rename and reward text: customers unchanged" "$(Q -c "$SNAP")" "$b"
check "...ledger unchanged (history, reward progress)" "$(Q -c "$SNAPE")" "$e"
check "...reward grants unchanged" "$(Q -c "$SNAPG")" "$g"
check "...and nothing was queued for the Wallet worker because of the design" "$(Q -c "select count(*) from customers where wallet_dirty")" "0"
Q -c "select public._expire()" >/dev/null; Q -c "select public.expire_business((select id from businesses where slug='shop'))" >/dev/null 2>&1; own "select expire_business((select id from businesses where slug='shop'));" >/dev/null
check "the hourly expiry job and the dashboard-load call keep every balance while stamps never expire" "$(Q -c "$SNAP")" "$b"
echo "--- other everyday flows keep balances"
own "select add_customer((select id from businesses where slug='shop'),'R9','','7800000019','IQ','',null,null);" >/dev/null; R9=$(cust R9)
own "select earn('$R9',1,'$(uid)');" >/dev/null
own "select update_customer('$R9','Renamed','',null);" >/dev/null
check "renaming a customer keeps balance and history" "$(Q -c "select balance||'/'||earned from customers where id='$R9'") $(Q -c "select count(*) from events where customer_id='$R9' and kind='earn'")" "1/1 1"
check "reading the reports keeps working and changes nothing" "$(own "select (business_report((select id from businesses where slug='shop'),30)->'totals'->>'visits')::int > 0" | tail -1) $(Q -c "$SNAPE")" "t $(Q -c "$SNAPE")"
b=$(Q -c "$SNAP")   # a rename legitimately bumps the customer's wallet version: compare from here

echo "--- the one setting that could wipe stamps: expiry days"
out=$(own "update programs set stamps_expire_days=0 where business_id=(select id from businesses where slug='shop');"); check "0 days is refused by the database" "$(echo "$out" | grep -c 'programs_stamps_expire_days_chk')" "1"
out=$(own "update programs set stamps_expire_days=-5 where business_id=(select id from businesses where slug='shop');"); check "negative days are refused" "$(echo "$out" | grep -c 'programs_stamps_expire_days_chk')" "1"
check "...and the stored value is unchanged (180)" "$(Q -c "select stamps_expire_days from programs where business_id=(select id from businesses where slug='shop')")" "180"
own "update programs set stamps_expire='days', stamps_expire_days=30 where business_id=(select id from businesses where slug='shop');" >/dev/null
Q -c "select public._expire()" >/dev/null
check "with a real window (30 days) customers who visited recently keep their stamps" "$(Q -c "$SNAP")" "$b"
Q -c "update programs set stamps_expire='never'" >/dev/null

echo "--- permissions"
check "earn() is callable by signed-in users only" "$(Q -c "select has_function_privilege('authenticated','public.earn(uuid,int,uuid)','execute')::text||has_function_privilege('anon','public.earn(uuid,int,uuid)','execute')::text")" "truefalse"
check "no second stamping function exists (only earn, reverse_earn and the internal expiry write balances)" \
  "$(Q -c "select string_agg(proname,',' order by proname) from pg_proc where pronamespace='public'::regnamespace and prosrc ~* 'balance\s*[:=]|set balance'")" "_expire,earn,reverse_earn"

echo "--- the stamp migration works on the schema production has today (without the unapplied operations migrations)"
DB2=stamp_integrity_prodstate
psql $H -q postgres -c "drop database if exists $DB2" -c "create database $DB2" >/dev/null 2>&1
Q2() { psql $H -q -t -A -v ON_ERROR_STOP=1 $DB2 "$@"; }
Q2 -f loadtest/db/00-supabase-stubs.sql >/dev/null 2>&1
Q2 -c "alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant all on functions to anon, authenticated, service_role" >/dev/null
for f in supabase/migrations/*.sql; do case $f in *logos_select*) continue;; esac; [[ "$f" < "supabase/migrations/20261203100000" ]] || continue; Q2 -f "$f" >/dev/null 2>&1 || { echo "FAIL  prod-state migration $f"; exit 1; }; done
check "production-state schema built (no ops_settings, no campaign_deliveries yet)" "$(Q2 -c "select (to_regclass('public.ops_settings') is null)::text||(to_regclass('public.campaign_deliveries') is null)::text")" "truetrue"
Q2 -c "insert into auth.users(id,email) values ('$O','o@t'); insert into businesses(owner_id,name,slug,plan_status) values ('$O','Shop','shop','active'); update programs set status='active', required=8; select set_config('request.jwt.claim.sub','$O',false); select add_customer((select id from businesses),'A','','7800000001','IQ','',null,null); select earn((select id from customers),3);" >/dev/null
before=$(Q2 -c "select balance||'/'||earned from customers")
Q2 -f $NEW >/dev/null 2>/tmp/stamp_mig.err; check "the stamp migration applies on its own" "$?" "0"
Q2 -f $NEW >/dev/null 2>&1; check "...and twice" "$?" "0"
check "...the existing customer keeps the balance made with the old rules" "$(Q2 -c "select balance||'/'||earned from customers")" "$before"
own2() { psql $H -q -t -A $DB2 -c "set role authenticated; select set_config('request.jwt.claim.sub','$O',false); $1" 2>&1; }
check "...and the new rules are in force: 2 stamps refused" "$(own2 "select earn((select id from customers),2,gen_random_uuid());" | grep -c 'invalid amount')" "1"
Q2 -c "update events set created_at = created_at - interval '1 minute' where kind='earn'" >/dev/null   # the old stamp is a minute old, like a real customer's
own2 "select earn((select id from customers),1,gen_random_uuid());" >/dev/null
check "...one stamp accepted" "$(Q2 -c "select balance||'/'||earned from customers")" "4/4"
check "...an immediate second scan is refused as a duplicate" "$(own2 "select earn((select id from customers),1,gen_random_uuid());" | grep -c duplicate_scan)" "1"
Q2 -f supabase/migrations/20261203120000_ops_monitoring_alerts.sql >/dev/null 2>&1 || true
psql $H -q postgres -c "drop database if exists $DB2" >/dev/null 2>&1

echo "failures: $FAILS"
psql $H -q postgres -c "drop database if exists $DB" >/dev/null 2>&1
exit $FAILS

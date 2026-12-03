#!/bin/bash
# Wallet design sync tests: a card-design or program change that alters what a saved pass shows (stamp picture, "n/N"
# progress) marks that business's saved passes pending, so the existing worker pushes them; nothing else changes.
# Runs on a DISPOSABLE local Postgres (127.0.0.1:55432, user pgtest, see loadtest/README.md). Never point it at production.
# Writes are made as the 'authenticated' role with a JWT subject, like PostgREST does (RLS applies).
# Usage: supabase/tests/wallet_design_sync.sh   -> PASS/FAIL lines, exit code = number of failures
set -u
cd "$(dirname "$0")/../.."
H="-h 127.0.0.1 -p 55432 -U pgtest"
DB=wallet_design_test
psql $H -q postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null 2>&1
Q() { psql $H -q -t -A -v ON_ERROR_STOP=1 $DB "$@"; }
FAILS=0
check() { if [ "$2" = "$3" ]; then echo "PASS  $1"; else echo "FAIL  $1  (expected '$3', got '$2')"; FAILS=$((FAILS+1)); fi; }
O=00000000-0000-4000-8000-0000000000a1; X=00000000-0000-4000-8000-0000000000d4
own()  { psql $H -q -t -A $DB -c "set role authenticated; select set_config('request.jwt.claim.sub','$O',false); $1" 2>&1; }
other(){ psql $H -q -t -A $DB -c "set role authenticated; select set_config('request.jwt.claim.sub','$X',false); $1" 2>&1; }

Q -f loadtest/db/00-supabase-stubs.sql >/dev/null 2>&1
Q >/dev/null <<'SQL'
create schema vault; create table vault.decrypted_secrets(name text primary key, decrypted_secret text);
create schema net; create table net._http_response(id bigint primary key, status_code int, content text, timed_out boolean, error_msg text, created timestamptz default now());
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$ select 1::bigint $$;
create schema cron; create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ select 1::bigint $$;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
SQL
for f in supabase/migrations/*.sql; do case $f in *logos_select*) continue;; esac
  Q -f "$f" >/dev/null 2>/tmp/wd_mig.err || { echo "FAIL  migration $f: $(grep -i error /tmp/wd_mig.err | head -1)"; exit 1; }; done

Q >/dev/null <<SQL
insert into auth.users(id,email) values ('$O','o@t'),('$X','x@t');
insert into businesses(owner_id,name,slug,plan_status) values ('$O','Shop','shop','active'),('$X','Other','other','active');
update programs set status='active', required=8;
select set_config('request.jwt.claim.sub','$O',false);
select add_customer((select id from businesses where slug='shop'),'Saved1','','7800000001','IQ','',null,null);
select add_customer((select id from businesses where slug='shop'),'Saved2','','7800000002','IQ','',null,null);
select add_customer((select id from businesses where slug='shop'),'NoCard','','7800000003','IQ','',null,null);
select earn((select id from customers where first_name='Saved1'),1,gen_random_uuid());
select set_config('request.jwt.claim.sub','$X',false);
select add_customer((select id from businesses where slug='other'),'Foreign','','7900000001','IQ','',null,null);
SQL
Q -c "update customers set wallet_issued_at=now() where first_name in ('Saved1','Saved2','Foreign')" >/dev/null
clean() { Q -c "update customers set wallet_dirty=false, wallet_sync_attempts=0, wallet_next_attempt_at=null, wallet_lease_until=null" >/dev/null; }
pending() { Q -c "select coalesce(string_agg(first_name, ',' order by first_name), '-') from customers where wallet_dirty"; }
SB=$(Q -c "select id from businesses where slug='shop'"); XB=$(Q -c "select id from businesses where slug='other'")
SNAP="select md5(string_agg(concat_ws(':',id,balance,earned,rewards,redeemed,expired,last_visit),',' order by id)) from customers"
SNAPE="select count(*)||'/'||md5(string_agg(concat_ws(':',id,kind,amount,customer_id),',' order by id)) from events"
SNAPG="select count(*)||'/'||md5(string_agg(concat_ws(':',id,status,customer_id,expires_at),',' order by id)) from reward_grants"
b0=$(Q -c "$SNAP"); e0=$(Q -c "$SNAPE"); g0=$(Q -c "$SNAPG")
check "setup: default design is the 'stamps' shape" "$(Q -c "select shape from card_designs where business_id='$SB'")" "stamps"
clean; v0=$(Q -c "select wallet_version from customers where first_name='Saved1'")

echo "--- card design (stamp program, 'stamps' shape)"
for col in "emoji='🍩'" "bg='#112233'" "fg='#FFFFFF'" "accent='#FF8800'"; do
  clean; own "update card_designs set $col where business_id='$SB'" >/dev/null
  check "$col: saved passes of this business pending" "$(pending)" "Saved1,Saved2"
done
check "...version +1 per change (4 changes)" "$(Q -c "select wallet_version from customers where first_name='Saved1'")" "$((v0+4))"
check "...the customer without a saved card is never marked" "$(Q -c "select wallet_dirty from customers where first_name='NoCard'")" "f"
clean
own "update card_designs set emoji='🍩', bg='#112233' where business_id='$SB'" >/dev/null
check "same values written again: nothing pending" "$(pending)" "-"
own "update card_designs set logo_url=null, published=true where business_id='$SB'" >/dev/null
check "logo / published only: nothing pending (not on the picture)" "$(pending)" "-"
own "update card_designs set shape='number' where business_id='$SB'" >/dev/null
check "shape stamps -> number: pending (the picture goes away)" "$(pending)" "Saved1,Saved2"
clean
own "update card_designs set bg='#445566', emoji='☕' where business_id='$SB'" >/dev/null
check "colour / icon change on a 'number' card: nothing pending" "$(pending)" "-"
own "update card_designs set shape='progress' where business_id='$SB'" >/dev/null
check "number -> progress (neither shows the grid): nothing pending" "$(pending)" "-"
own "update card_designs set shape='stamps' where business_id='$SB'" >/dev/null
check "progress -> stamps: pending (the picture appears)" "$(pending)" "Saved1,Saved2"

echo "--- program"
clean
own "update programs set required=10 where business_id='$SB'" >/dev/null
check "required 8 -> 10: pending" "$(pending)" "Saved1,Saved2"
clean
own "update programs set required=10, reward_name='Free cake' where business_id='$SB'" >/dev/null
check "same required written again, reward name changed: nothing pending" "$(pending)" "-"
own "update programs set type='points', required=100 where business_id='$SB'" >/dev/null
check "stamps -> points: pending" "$(pending)" "Saved1,Saved2"
clean
own "update card_designs set accent='#00AA00', emoji='🌸' where business_id='$SB'" >/dev/null
check "design change on a points program: nothing pending" "$(pending)" "-"
own "update programs set type='stamps', required=6 where business_id='$SB'" >/dev/null
check "points -> stamps: pending" "$(pending)" "Saved1,Saved2"

echo "--- ownership"
clean
other "update card_designs set bg='#000000' where business_id='$SB'" >/dev/null
other "update programs set required=3 where business_id='$SB'" >/dev/null
check "another owner cannot change my design or program" "$(Q -c "select d.bg||d.accent||'/'||p.required from card_designs d join programs p using (business_id) where business_id='$SB'")" "#445566#00AA00/6"
check "...and nothing became pending" "$(pending)" "-"
other "update card_designs set emoji='🍕' where business_id='$XB'" >/dev/null
check "another business's own design change only marks its own passes" "$(pending)" "Foreign"
clean
other "update programs set required=12 where business_id='$XB'" >/dev/null
check "another business's own program change only marks its own passes" "$(pending)" "Foreign"

echo "--- worker picks them up; nothing else changed"
clean
own "update card_designs set fg='#FAFAFA' where business_id='$SB'" >/dev/null
check "claim_wallet_sync returns the pending passes" "$(Q -c "select count(*) from claim_wallet_sync(100, 60)")" "2"
V=$(Q -c "select wallet_version from customers where first_name='Saved1'")
own "update card_designs set fg='#F0F0F0' where business_id='$SB'" >/dev/null
Q -c "select wallet_sync_done((select id from customers where first_name='Saved1'), $V, null)" >/dev/null
check "a design change during the push keeps the card pending (version check)" "$(Q -c "select wallet_dirty from customers where first_name='Saved1'")" "t"
check "balances, earned, rewards, expiry untouched" "$(Q -c "$SNAP")" "$b0"
check "events untouched" "$(Q -c "$SNAPE")" "$e0"
check "reward grants untouched" "$(Q -c "$SNAPG")" "$g0"
for fn in "_wallet_mark_design()" "_wallet_mark_program()" "_wallet_mark_business('$SB')"; do
  check "$fn is not callable by clients" "$(own "select $fn" | grep -ci 'permission denied')" "1"
done

echo "failures: $FAILS"
psql $H -q postgres -c "drop database if exists $DB" >/dev/null 2>&1
exit $FAILS

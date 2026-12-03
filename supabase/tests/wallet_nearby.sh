#!/bin/bash
# Wallet proximity sync tests: a branch change that alters the pass locations marks that business's saved passes
# pending (so the existing worker pushes the new merchantLocations); nothing else changes.
# Runs on a DISPOSABLE local Postgres (127.0.0.1:55432, user pgtest, see loadtest/README.md). Never point it at production.
# Branch writes are made as the 'authenticated' role with a JWT subject, like PostgREST does (RLS applies).
# Usage: supabase/tests/wallet_nearby.sh   -> PASS/FAIL lines, exit code = number of failures
set -u
cd "$(dirname "$0")/../.."
H="-h 127.0.0.1 -p 55432 -U pgtest"
DB=wallet_nearby_test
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
  Q -f "$f" >/dev/null 2>/tmp/wn_mig.err || { echo "FAIL  migration $f: $(grep -i error /tmp/wn_mig.err | head -1)"; exit 1; }; done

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
st() { Q -c "select string_agg(first_name||'='||wallet_dirty||'/'||wallet_version, ' ' order by first_name) from customers"; }
SB=$(Q -c "select id from businesses where slug='shop'"); XB=$(Q -c "select id from businesses where slug='other'")
SNAP="select md5(string_agg(concat_ws(':',id,balance,earned,rewards,redeemed,expired,last_visit),',' order by id)) from customers"
SNAPE="select count(*)||'/'||md5(string_agg(concat_ws(':',id,kind,amount,customer_id),',' order by id)) from events"
SNAPG="select count(*)||'/'||md5(string_agg(concat_ws(':',id,status,customer_id,expires_at),',' order by id)) from reward_grants"
b0=$(Q -c "$SNAP"); e0=$(Q -c "$SNAPE"); g0=$(Q -c "$SNAPG")
clean; v0=$(Q -c "select wallet_version from customers where first_name='Saved1'")

echo "--- insert"
own "insert into branches(business_id,name) values ('$SB','No coords')" >/dev/null
check "branch without coordinates: nothing pending" "$(Q -c "select count(*) from customers where wallet_dirty")" "0"
own "insert into branches(business_id,name,nearby,lat,lng) values ('$SB','Main',true,33.31,44.36)" >/dev/null
B=$(Q -c "select id from branches where name='Main'")
check "new nearby branch with coordinates: saved passes pending, version +1" "$(st)" "Foreign=false/0 NoCard=false/0 Saved1=true/$((v0+1)) Saved2=true/1"
check "...not the customer who never saved the card, not another business" "$(Q -c "select count(*) from customers where wallet_dirty and (first_name in ('NoCard','Foreign'))")" "0"

echo "--- update"
clean
own "update branches set name='Renamed', msg='Hi', phone='07700000000', address='Street' where id='$B'" >/dev/null
check "name / phone / address change: nothing pending" "$(Q -c "select count(*) from customers where wallet_dirty")" "0"
own "update branches set lat=33.5, lng=44.5 where id='$B'" >/dev/null
check "coordinates moved: saved passes pending" "$(Q -c "select count(*) from customers where wallet_dirty and business_id='$SB'")" "2"
clean
own "update branches set lat=33.5, lng=44.5 where id='$B'" >/dev/null
check "same coordinates written again: nothing pending" "$(Q -c "select count(*) from customers where wallet_dirty")" "0"
own "update branches set nearby=false where id='$B'" >/dev/null
check "nearby switched off: saved passes pending (locations must be removed)" "$(Q -c "select count(*) from customers where wallet_dirty and business_id='$SB'")" "2"
clean
own "update branches set lat=33.9, lng=44.9 where id='$B'" >/dev/null
check "coordinates moved while nearby is off: nothing pending" "$(Q -c "select count(*) from customers where wallet_dirty")" "0"
own "update branches set nearby=true where id='$B'" >/dev/null
check "nearby switched on again: saved passes pending" "$(Q -c "select count(*) from customers where wallet_dirty and business_id='$SB'")" "2"
clean
own "update branches set active=false where id='$B'" >/dev/null
check "branch deactivated: saved passes pending" "$(Q -c "select count(*) from customers where wallet_dirty and business_id='$SB'")" "2"
clean
own "update branches set active=true, lat=33.5, lng=44.5 where id='$B'" >/dev/null; clean
own "update branches set lat=0, lng=0 where id='$B'" >/dev/null
check "moved to the (0,0) placeholder: pending (the branch leaves the pass)" "$(Q -c "select count(*) from customers where wallet_dirty and business_id='$SB'")" "2"
clean
own "update branches set lat=0.0, lng=0.0, name='x' where id='$B'" >/dev/null
check "still invalid: nothing pending" "$(Q -c "select count(*) from customers where wallet_dirty")" "0"
own "update branches set lat=95 where id='$B'" 2>&1 | grep -q "check constraint" && r=refused || r=accepted
check "latitude 95 is refused by the table constraint" "$r" "refused"
own "update branches set lng=33.0, lat=36 where id='$B'" >/dev/null; clean

echo "--- delete"
own "insert into branches(business_id,name,nearby) values ('$SB','Off',false)" >/dev/null; clean
own "delete from branches where name='Off'" >/dev/null
check "deleting a branch that was not on the pass: nothing pending" "$(Q -c "select count(*) from customers where wallet_dirty")" "0"
own "delete from branches where id='$B'" >/dev/null
check "deleting a branch that was on the pass: saved passes pending" "$(Q -c "select count(*) from customers where wallet_dirty and business_id='$SB'")" "2"

echo "--- ownership"
clean
own "insert into branches(business_id,name,nearby,lat,lng) values ('$SB','Main2',true,33.31,44.36)" >/dev/null; clean
B2=$(Q -c "select id from branches where name='Main2'")
other "update branches set lat=10, lng=10 where id='$B2'" >/dev/null
check "another owner cannot move my branch" "$(Q -c "select lat||','||lng from branches where id='$B2'")" "33.31,44.36"
check "...and nothing became pending" "$(Q -c "select count(*) from customers where wallet_dirty")" "0"
check "another owner cannot insert a branch into my business" "$(other "insert into branches(business_id,name,nearby,lat,lng) values ('$SB','Evil',true,1,1)" | grep -ci 'row-level security')" "1"
other "delete from branches where id='$B2'" >/dev/null
check "...nor delete it" "$(Q -c "select count(*) from branches where id='$B2'")" "1"
other "insert into branches(business_id,name,nearby,lat,lng) values ('$XB','Theirs',true,31,41)" >/dev/null
check "another business's own branch only marks its own passes" "$(Q -c "select string_agg(first_name,',' order by first_name) from customers where wallet_dirty")" "Foreign"

echo "--- worker picks them up; nothing else changed"
clean
own "update branches set lat=34, lng=45 where id='$B2'" >/dev/null
check "claim_wallet_sync returns the pending passes" "$(Q -c "select count(*) from claim_wallet_sync(100, 60)")" "2"
check "balances, earned, rewards, expiry untouched" "$(Q -c "$SNAP")" "$b0"
check "events untouched" "$(Q -c "$SNAPE")" "$e0"
check "reward grants untouched" "$(Q -c "$SNAPG")" "$g0"
check "the trigger function is not callable by clients" "$(own "select _wallet_mark_branch()" | grep -ci 'permission denied')" "1"

echo "failures: $FAILS"
psql $H -q postgres -c "drop database if exists $DB" >/dev/null 2>&1
exit $FAILS

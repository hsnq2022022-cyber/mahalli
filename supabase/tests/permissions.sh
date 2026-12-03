#!/bin/bash
# Dashboard permission tests: owner vs manager vs cashier, direct API (table + RPC) access, cross-merchant isolation.
# Runs on a DISPOSABLE local Postgres (127.0.0.1:55432, user pgtest, see loadtest/README.md). Never point it at production.
# Every call is made as the 'authenticated' (or 'anon') role with a JWT subject, exactly like PostgREST does for the app,
# so RLS and function grants apply. Usage: supabase/tests/permissions.sh -> PASS/FAIL lines, exit code = number of failures
set -u
cd "$(dirname "$0")/../.."
H="-h 127.0.0.1 -p 55432 -U pgtest"
DB=permissions_test
psql $H -q postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null 2>&1
Q() { psql $H -q -t -A -v ON_ERROR_STOP=1 $DB "$@"; }
FAILS=0
check() { if [ "$2" = "$3" ]; then echo "PASS  $1"; else echo "FAIL  $1  (expected '$3', got '$2')"; FAILS=$((FAILS+1)); fi; }
# denied: the statement must raise (RPC / INSERT policy) -- prints 'denied' or 'allowed'
as() { local sub=$1; shift; psql $H -q -t -A $DB -c "set role ${ROLE:-authenticated}; select set_config('request.jwt.claim.sub','$sub',false); $*" 2>&1; }
denied() { local out; out=$(as "$2" "$3"); if echo "$out" | grep -qi "error"; then echo "PASS  $1"; else echo "FAIL  $1  (was allowed: $(echo "$out" | tr '\n' ' ' | cut -c1-100))"; FAILS=$((FAILS+1)); fi; }
allowed() { local out; out=$(as "$2" "$3"); if echo "$out" | grep -qi "error"; then echo "FAIL  $1  ($(echo "$out" | grep -i error | head -1 | cut -c1-120))"; FAILS=$((FAILS+1)); else echo "PASS  $1"; fi; }
# value: result of a SELECT as a given user
val() { as "$1" "$2" | grep -v '^set_config\|^SET$\|^$\|^[[:space:]]*$' | tail -1; }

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
for f in supabase/migrations/*.sql; do case $f in *logos_select*) ;; esac
  Q -f "$f" >/dev/null 2>/tmp/perm_mig.err || { echo "FAIL  migration $f: $(grep -i error /tmp/perm_mig.err | head -1)"; exit 1; }; done

O=00000000-0000-4000-8000-0000000000a1   # owner of shop A
C=00000000-0000-4000-8000-0000000000c1   # cashier of A
M=00000000-0000-4000-8000-0000000000c2   # manager of A
I=00000000-0000-4000-8000-0000000000c3   # deactivated cashier of A
X=00000000-0000-4000-8000-0000000000d4   # owner of shop B (outsider to A)
N=00000000-0000-4000-8000-0000000000e5   # signed-in user with no shop
Q >/dev/null <<SQL
insert into auth.users(id,email) values ('$O','o@t'),('$C','c@t'),('$M','m@t'),('$I','i@t'),('$X','x@t'),('$N','n@t');
insert into businesses(owner_id,name,slug,plan_status) values ('$O','Shop A','shop-a','active'),('$X','Shop B','shop-b','active');
update programs set status='active', required=8;
insert into branches(business_id,name) select id,'A main' from businesses where slug='shop-a';
insert into branches(business_id,name) select id,'B main' from businesses where slug='shop-b';
insert into team_members(business_id,user_id,name,role) select id,'$C','Cash','cashier' from businesses where slug='shop-a';
insert into team_members(business_id,user_id,name,role) select id,'$M','Mgr','manager' from businesses where slug='shop-a';
insert into team_members(business_id,user_id,name,role,active) select id,'$I','Gone','cashier',false from businesses where slug='shop-a';
insert into team_members(business_id,name,role) select id,'Pending','cashier' from businesses where slug='shop-a';
update team_members set invite_code=null where user_id is not null;   -- as claim_team_invite() does
insert into campaigns(business_id,text) select id,'hello' from businesses;
insert into segments(business_id,base,title) select id,'all','All' from businesses;
SQL
A=$(Q -c "select id from businesses where slug='shop-a'"); B=$(Q -c "select id from businesses where slug='shop-b'")
BRA=$(Q -c "select id from branches where business_id='$A'"); BRB=$(Q -c "select id from branches where business_id='$B'")
as "$O" "select add_customer('$A','Ann','','7800000001','IQ','',null,null); select add_customer('$A','Bob','','7800000002','IQ','',null,null);" >/dev/null
as "$X" "select add_customer('$B','Zed','','7900000001','IQ','',null,null);" >/dev/null
CA=$(Q -c "select id from customers where first_name='Ann'"); CB=$(Q -c "select id from customers where first_name='Bob'"); CZ=$(Q -c "select id from customers where first_name='Zed'")
as "$O" "select earn('$CA',1);" >/dev/null
EV=$(Q -c "select id from events where customer_id='$CA' and kind='earn' limit 1")
SNAP="select md5(string_agg(t,',' order by t)) from (
 select concat_ws(':','b',id,name,slug,owner_id,plan_status) t from businesses union all
 select concat_ws(':','p',business_id,type,required,reward_name,status) from programs union all
 select concat_ws(':','d',business_id,bg,logo_url,published) from card_designs union all
 select concat_ws(':','br',id,business_id,name,active,nearby) from branches union all
 select concat_ws(':','t',id,business_id,user_id,role,active,branch_id,invite_code) from team_members union all
 select concat_ws(':','c',id,business_id,balance,earned,rewards,first_name) from customers union all
 select concat_ws(':','e',id,kind,amount) from events union all
 select concat_ws(':','m',id,business_id,text) from campaigns union all
 select concat_ws(':','s',id,business_id,title) from segments) z"
S0=$(Q -c "$SNAP")

echo "--- cashier (staff) cannot write owner-only tables directly (RLS)"
for who in cashier:$C manager:$M; do n=${who%%:*}; u=${who##*:}
  denied "$n: insert branch"            "$u" "insert into branches(business_id,name) values ('$A','x');"
  denied "$n: insert team member"       "$u" "insert into team_members(business_id,user_id,name,role) values ('$A','$N','x','manager');"
  denied "$n: insert campaign"          "$u" "insert into campaigns(business_id,text) values ('$A','spam');"
  denied "$n: insert segment"           "$u" "insert into segments(business_id,base,title) values ('$A','b','t');"
  denied "$n: insert program"           "$u" "insert into programs(business_id) values ('$A');"
  denied "$n: insert event"             "$u" "insert into events(business_id,customer_id,kind) values ('$A','$CA','earn');"
  denied "$n: insert customer"          "$u" "insert into customers(business_id,code,first_name,phone) values ('$A','M-ZZZZZZZZ','x','7811111111');"
  as "$u" "update branches set name='hacked' where business_id='$A'; update programs set required=1 where business_id='$A';
    update card_designs set bg='#000000' where business_id='$A'; update businesses set name='hacked' where id='$A';
    update team_members set role='manager', active=true where business_id='$A'; update campaigns set text='x' where business_id='$A';
    update segments set title='x' where business_id='$A'; update customers set balance=999, rewards=9 where business_id='$A';
    update events set amount=99 where business_id='$A';
    delete from branches where business_id='$A'; delete from programs where business_id='$A'; delete from team_members where business_id='$A';
    delete from campaigns where business_id='$A'; delete from segments where business_id='$A'; delete from customers where business_id='$A';
    delete from businesses where id='$A'; delete from events where business_id='$A';" >/dev/null
  check "$n: direct UPDATE/DELETE on every table changed nothing" "$(Q -c "$SNAP")" "$S0"
done

echo "--- cashier owner-only RPCs and plan columns"
denied "cashier: reverse_earn"          "$C" "select reverse_earn('$EV','x');"
denied "manager: reverse_earn"          "$M" "select reverse_earn('$EV','x');"
denied "cashier: delete_customer"       "$C" "select delete_customer('$CA');"
denied "manager: delete_customer"       "$M" "select delete_customer('$CA');"
denied "cashier: business_report"       "$C" "select business_report('$A',30);"
allowed "manager: business_report"      "$M" "select business_report('$A',30);"
allowed "owner: business_report"        "$O" "select business_report('$A',30);"
denied "cashier: admin_businesses"      "$C" "select admin_businesses();"
denied "owner: admin_businesses"        "$O" "select admin_businesses();"
denied "owner: admin_set_plan"          "$O" "select admin_set_plan('$A','active',3650,'x');"
denied "owner: set own plan_status"     "$O" "update businesses set plan_status='trial', plan_until=now()+interval '3650 days' where id='$A';"
denied "owner: set own plan_note"       "$O" "update businesses set plan_note='free forever' where id='$A';"
denied "cashier: claim team invite while not holding a code" "$N" "select claim_team_invite('NOPE');"
check  "cashier sees only own team row, no invite codes" "$(val $C "select count(*)||'/'||count(invite_code) from team_members")" "1/0"
check  "manager sees only own team row"  "$(val $M "select count(*) from team_members")" "1"
check  "owner sees the whole team"        "$(val $O "select count(*) from team_members")" "4"

echo "--- legitimate staff workflows keep working"
Q -c "update events set created_at = created_at - interval '1 hour' where kind='earn'" >/dev/null
allowed "cashier: stamp customer"        "$C" "select earn('$CB',1);"
allowed "cashier: add customer"          "$C" "select add_customer('$A','Cat','','7800000003','IQ','',null,null);"
allowed "manager: stamp customer"        "$M" "select earn('$CA',1);"
allowed "cashier: update customer name"  "$C" "select update_customer('$CB','Bobby','',null);"
allowed "cashier: reset customer password" "$C" "select reset_member_password('$CB');"
allowed "cashier: expire_business"       "$C" "select expire_business('$A');"
check  "cashier reads customers of own shop" "$(val $C "select count(*) from customers where business_id='$A'")" "3"
check  "cashier reads program"           "$(val $C "select count(*) from programs")" "1"
check  "owner can still write every owner table" "$(as $O "insert into branches(business_id,name) values ('$A','2nd'); update programs set required=9 where business_id='$A'; delete from branches where name='2nd'; select 'ok'" | tail -1)" "ok"
allowed "owner: delete_customer"         "$O" "select delete_customer('$CB');"

echo "--- deactivated team member has no access (checked live, not at login)"
check  "inactive: sees no customers"     "$(val $I "select count(*) from customers")" "0"
check  "inactive: sees no business"      "$(val $I "select count(*) from businesses")" "0"
denied "inactive: earn"                  "$I" "select earn('$CA',1);"
denied "inactive: add_customer"          "$I" "select add_customer('$A','Q','','7800000009','IQ','',null,null);"

echo "--- cross-merchant isolation: owner of B and a shop-less user against shop A"
for who in outsider:$X noshop:$N; do n=${who%%:*}; u=${who##*:}
  check  "$n: sees no shop-A rows"       "$(val $u "select (select count(*) from customers where business_id='$A')+(select count(*) from events where business_id='$A')+(select count(*) from branches where business_id='$A')+(select count(*) from team_members where business_id='$A')+(select count(*) from campaigns where business_id='$A')+(select count(*) from segments where business_id='$A')+(select count(*) from programs where business_id='$A')+(select count(*) from card_designs where business_id='$A')+(select count(*) from businesses where id='$A')")" "0"
  denied "$n: earn on A customer"        "$u" "select earn('$CA',1);"
  denied "$n: redeem A customer"         "$u" "select redeem('$CA');"
  denied "$n: add_customer into A"       "$u" "select add_customer('$A','Evil','','7855555555','IQ','',null,null);"
  denied "$n: update_customer of A"      "$u" "select update_customer('$CA','Evil','',null);"
  denied "$n: reset A customer password" "$u" "select reset_member_password('$CA');"
  denied "$n: delete_customer of A"      "$u" "select delete_customer('$CA');"
  denied "$n: reverse_earn of A event"   "$u" "select reverse_earn('$EV','x');"
  denied "$n: resolve_request on A"      "$u" "select resolve_request('$CA', gen_random_uuid());"
  denied "$n: expire_business A"         "$u" "select expire_business('$A');"
  denied "$n: business_report A"         "$u" "select business_report('$A',30);"
  denied "$n: insert branch into A"      "$u" "insert into branches(business_id,name) values ('$A','x');"
  denied "$n: insert team member into A" "$u" "insert into team_members(business_id,user_id,name,role) values ('$A','$u','x','manager');"
  denied "$n: insert campaign into A"    "$u" "insert into campaigns(business_id,text) values ('$A','x');"
  denied "$n: create a business owned by someone else" "$u" "insert into businesses(owner_id,name,slug) values ('$O','x','steal-$n');"
  denied "$n: logo upload into A's folder" "$u" "insert into storage.objects(bucket_id,name,owner) values ('logos','$A/logo.png','$u');"
done
denied "owner of B: move own branch into A"  "$X" "update branches set business_id='$A' where id='$BRB';"
denied "owner of B: move own team row into A" "$X" "insert into team_members(business_id,name) values ('$B','x'); update team_members set business_id='$A' where business_id='$B';"
denied "owner of A: hand shop A to another user" "$O" "update businesses set owner_id='$N' where id='$A';"
check  "customer data of A untouched by outsider attempts" "$(Q -c "select count(*) from customers where business_id='$A' and first_name='Evil'")" "0"

echo "--- cross-business references written by an owner"
denied "owner A: assign own cashier to shop B's branch (update)" "$O" "update team_members set branch_id='$BRB' where user_id='$C';"
Q -c "delete from team_members where name='Pending'" >/dev/null   # free a slot: the 4-member limit must not be what refuses the next insert
denied "owner A: add team member on shop B's branch (insert)"     "$O" "insert into team_members(business_id,name,branch_id) values ('$A','x','$BRB');"
allowed "owner A: assign own cashier to own branch"               "$O" "update team_members set branch_id='$BRA' where user_id='$C';"
check  "cashier's events record the shop's own branch" "$(as $C "select earn('$CB',1);" >/dev/null; Q -c "select count(*) from events where actor='$C' and branch_id='$BRB'")" "0"

echo "--- anonymous (no login): no table or merchant RPC access"
for fn in "earn('$CA',1)" "redeem('$CA')" "add_customer('$A','x','','7811111112','IQ','',null,null)" "update_customer('$CA','x','',null)" "delete_customer('$CA')" "reset_member_password('$CA')" "reverse_earn('$EV','x')" "business_report('$A',30)" "expire_business('$A')" "admin_businesses()" "claim_team_invite('X')" "is_owner('$A')"; do
  ROLE=anon denied "anon: $fn" "$N" "select $fn;"; done
for tb in businesses programs card_designs branches team_members customers events campaigns segments; do
  ROLE=anon denied "anon: select $tb" "$N" "select count(*) from $tb;"; done
ROLE=anon denied "anon: select customer_secrets" "$N" "select count(*) from customer_secrets;"
echo "--- customer-facing RPCs stay available without login"
ROLE=anon allowed "anon: public_program" "$N" "select public_program('shop-a');"

echo; echo "failures: $FAILS"; exit $FAILS

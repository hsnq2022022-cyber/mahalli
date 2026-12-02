#!/bin/bash
# Local-only test of server-side expiry (migration 20261202160000). Needs the local Postgres on :55432 (see loadtest/README.md).
set -e; cd "$(dirname "$0")/../.."
P="psql -h 127.0.0.1 -p 55432 -U pgtest -q -t -A"
$P postgres -c "drop database if exists exp_t" -c "create database exp_t" 2>&1 | grep -v NOTICE || true
P="$P -v ON_ERROR_STOP=1 exp_t"
$P -f loadtest/db/00-supabase-stubs.sql >/dev/null 2>&1
for f in supabase/migrations/2026120[2]1[0-5]*.sql; do $P -f $f >/dev/null; done      # everything BEFORE the expiry migration
O=00000000-0000-4000-8000-0000000000a1
$P <<SQL >/dev/null
insert into auth.users(id,email) values ('$O','o@t');
insert into businesses(owner_id,name,slug) values ('$O','Shop','shop');
update programs set status='active', required=3, stamps_expire='days', stamps_expire_days=30, reward_validity='limited', reward_days=10;
insert into customers(business_id,code,first_name,phone,balance,rewards,last_visit)
  select id,'M-OLD','Old','7801000001',2,2,now()-interval '100 days' from businesses;   -- pre-existing rewards (backfill)
SQL
$P -f supabase/migrations/20261202160000_server_expiry.sql >/dev/null
$P <<SQL
select 'backfill grants (expect 2): ' || count(*) from reward_grants;
select id as cid from customers where code='M-OLD' \\gset
select id as bid from businesses limit 1 \\gset
-- stamps expire (last visit 100 days ago, limit 30): earn clears the old balance first
set role authenticated; select set_config('request.jwt.claim.sub','$O',false) as x \gset
select 'balance after earn 1 (expect 1, not 3): ' || (earn(:'cid',1)).balance;
reset role; select 'expired counter (expect 2): ' || expired from customers where code='M-OLD';
-- reward expiry: age the grants
update reward_grants set expires_at = now() - interval '1 day' where id in (select id from reward_grants limit 1);
select 'member_card rewards after 1 expired (expect 1): ' || (member_card('M-OLD')->>'rewards');
update reward_grants set expires_at = now() - interval '1 day';
set role authenticated; select set_config('request.jwt.claim.sub','$O',false) as x \gset
select 'redeem with all expired -> error expected';
\set ON_ERROR_STOP off
select redeem(:'cid');
\set ON_ERROR_STOP on
select expire_business(:'bid') as _x \\gset
reset role; select 'rewards after expire_business (expect 0): ' || rewards from customers where code='M-OLD'; set role authenticated; select set_config('request.jwt.claim.sub','$O',false) as x \\gset
-- new reward gets expires_at = granted + reward_days
select earn(:'cid',3);
reset role;
select 'new grant window days (expect 10): ' || round(extract(epoch from (expires_at-granted_at))/86400) from reward_grants where status='active';
-- redeem uses it
set role authenticated; select set_config('request.jwt.claim.sub','$O',false) as x \gset
select 'redeem ok, rewards left (expect 0): ' || (redeem(:'cid')).rewards;
-- always-valid rewards never expire
reset role; update programs set reward_validity='always';
set role authenticated; select set_config('request.jwt.claim.sub','$O',false) as x \gset
select earn(:'cid',3); reset role;
select 'always-valid grant has no expiry (expect t): ' || (expires_at is null) from reward_grants where status='active';
select _expire(); select 'sweep ok';
SQL

#!/bin/bash
# Loyalty reliability tests (idempotency, ledger, retention, Wallet sync) on a DISPOSABLE local Postgres.
# Needs the local cluster from loadtest/README.md on 127.0.0.1:55432 (user pgtest). Never point it at production.
# Usage: supabase/tests/loyalty_reliability.sh        -> prints PASS/FAIL lines, exit code = number of failures
set -u
cd "$(dirname "$0")/../.."
H="-h 127.0.0.1 -p 55432 -U pgtest"
DB=loyalty_rel_test
psql $H -q postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null 2>&1
Q() { psql $H -q -t -A -v ON_ERROR_STOP=1 $DB "$@"; }
FAILS=0
check() { if [ "$2" = "$3" ]; then echo "PASS  $1"; else echo "FAIL  $1  (expected '$3', got '$2')"; FAILS=$((FAILS+1)); fi; }

Q -f loadtest/db/00-supabase-stubs.sql >/dev/null 2>&1
NEW1=supabase/migrations/20261202300000_loyalty_ledger_idempotency.sql
NEW2=supabase/migrations/20261202310000_wallet_sync_reliability.sql
NEW3=supabase/migrations/20261202320000_report_returning_excludes_deleted.sql
# 1) everything BEFORE this work (production state)
for f in supabase/migrations/*.sql; do
  case $f in *logos_select*|$NEW1|$NEW2|$NEW3) continue;; esac
  [[ "$f" > "$NEW3" ]] && continue   # later migrations are applied after this work (below)
  Q -f "$f" >/dev/null 2>&1 || { echo "FAIL  migration $f"; exit 1; }
done
O=00000000-0000-4000-8000-0000000000a1; X=00000000-0000-4000-8000-0000000000d4
Q >/dev/null <<SQL
insert into auth.users(id,email) values ('$O','o@t'),('$X','x@t');
insert into businesses(owner_id,name,slug) values ('$O','Shop','shop'),('$X','Other','other');
update programs set status='active', required=8, reward_validity='limited', reward_days=30;
update businesses set plan_status='active', plan_until=null;
select set_config('request.jwt.claim.sub','$O',false);
select add_customer((select id from businesses where slug='shop'),'C'||g,'','78000000'||lpad(g::text,2,'0'),'IQ','',null,null) from generate_series(1,6) g;
select earn((select id from customers where first_name='C1'),5);
select earn((select id from customers where first_name='C2'),9);
select earn((select id from customers where first_name='C3'),8); select redeem((select id from customers where first_name='C3'));
update customers set wallet_issued_at = now() where first_name in ('C4','C5','C6');
SQL
SNAP="select string_agg(code||':'||balance||'/'||rewards||'/'||redeemed||'/'||earned, ',' order by code) from customers"
SNAPG="select string_agg(status||':'||coalesce(expires_at::text,'-'), ',' order by id) from reward_grants"
before=$(Q -c "$SNAP"); beforeg=$(Q -c "$SNAPG"); beforee=$(Q -c "select count(*) from events")
# 2) apply the new migrations to that data
Q -f $NEW1 >/dev/null && Q -f $NEW2 >/dev/null && Q -f $NEW3 >/dev/null || { echo "FAIL  applying new migrations"; exit 1; }
check "migration keeps every balance/reward/redeemed/earned counter" "$(Q -c "$SNAP")" "$before"
check "migration keeps every reward grant" "$(Q -c "$SNAPG")" "$beforeg"
check "migration keeps every existing event" "$(Q -c "select count(*) from events")" "$beforee"
Q -f $NEW1 >/dev/null 2>/tmp/rerun.err && Q -f $NEW2 >/dev/null 2>>/tmp/rerun.err && Q -f $NEW3 >/dev/null 2>>/tmp/rerun.err; check "migrations re-run cleanly (idempotent DDL)" "$?" "0"; [ -s /tmp/rerun.err ] && grep -i error /tmp/rerun.err | head -2
# everything that came after this work (ops / campaigns / join gate) must apply on top and keep all of the below green
later=0; for f in supabase/migrations/*.sql; do
  [[ "$f" > "$NEW3" ]] || continue
  Q -f "$f" >/dev/null 2>/tmp/later.err || { later=1; echo "      $f: $(grep -i error /tmp/later.err | head -1)"; }
done
check "later migrations apply on top of the loyalty engine" "$later" "0"
# This suite tests the ledger, idempotency and Wallet mechanics with many stamps per customer in a few seconds.
# The duplicate-scan interval (supabase/tests/stamp_integrity.sh covers it) would refuse those, so it is switched off here.
Q -c "update ops_settings set value='0'::jsonb where key='stamp_min_interval_seconds'" >/dev/null 2>&1

AS="select set_config('request.jwt.claim.sub','$O',false);"
C4=$(Q -c "select id from customers where first_name='C4'"); C5=$(Q -c "select id from customers where first_name='C5'"); C6=$(Q -c "select id from customers where first_name='C6'")
R1=11111111-1111-4111-8111-111111111111

# ---------- idempotency ----------
Q -c "$AS select earn('$C4',1,'$R1');" >/dev/null; Q -c "$AS select earn('$C4',1,'$R1');" >/dev/null
check "same request_id twice -> applied once" "$(Q -c "select balance||'/'||(select count(*) from events where request_id='$R1') from customers where id='$C4'")" "1/1"
out=$(Q -c "$AS select earn('$C4',2,'$R1');" 2>&1); check "same request_id with different payload is rejected" "$(echo "$out" | grep -c 'request_id reused')" "1"

R2=22222222-2222-4222-8222-222222222222
( psql $H -q -t -A $DB -c "begin; $AS select earn('$C4',1,'$R2'); select pg_sleep(1.5); commit;" >/dev/null ) &
sleep 0.3
( psql $H -q -t -A $DB -c "$AS select earn('$C4',1,'$R2');" >/dev/null ) &
wait
check "same request_id concurrently -> applied once" "$(Q -c "select balance||'/'||(select count(*) from events where request_id='$R2') from customers where id='$C4'")" "2/1"

for i in $(seq 1 20); do ( psql $H -q -t -A $DB -c "$AS select earn('$C5',1,gen_random_uuid());" >/dev/null ) & done; wait
check "20 different request_ids concurrently -> all applied (20 stamps = 2 rewards + 4)" "$(Q -c "select balance||'/'||rewards||'/'||earned from customers where id='$C5'")" "4/2/20"
check "...and exactly 2 reward grants + 2 reward_issued events" "$(Q -c "select (select count(*) from reward_grants where customer_id='$C5')||'/'||(select count(*) from events where customer_id='$C5' and kind='reward_issued')")" "2/2"

R3=33333333-3333-4333-8333-333333333333
Q -c "begin; $AS select earn('$C6',1,'$R3'); rollback;" >/dev/null
check "failed transaction leaves nothing behind" "$(Q -c "select balance||'/'||(select count(*) from events where request_id='$R3') from customers where id='$C6'")" "0/0"
Q -c "$AS select earn('$C6',1,'$R3');" >/dev/null
check "retry after the failed transaction applies once" "$(Q -c "select balance||'/'||(select count(*) from events where request_id='$R3') from customers where id='$C6'")" "1/1"

R4=44444444-4444-4444-8444-444444444444
Q -c "$AS select redeem('$C5','$R4');" >/dev/null; Q -c "$AS select redeem('$C5','$R4');" >/dev/null
check "duplicate redemption request -> one reward used" "$(Q -c "select rewards||'/'||redeemed from customers where id='$C5'")" "1/1"
R5=55555555-5555-4555-8555-555555555555
( psql $H -q -t -A $DB -c "$AS select redeem('$C5','$R5');" >/dev/null 2>&1 ) & ( psql $H -q -t -A $DB -c "$AS select redeem('$C5','$R5');" >/dev/null 2>&1 ) & wait
check "same redemption concurrently -> one reward used" "$(Q -c "select rewards||'/'||redeemed||'/'||(select count(*) from events where request_id='$R5') from customers where id='$C5'")" "0/2/1"
out=$(Q -c "$AS select redeem('$C5');" 2>&1); check "no reward left -> refused" "$(echo "$out" | grep -c 'no reward available')" "1"
Q -c "$AS select earn('$C6',1);" >/dev/null; check "legacy callers (no request_id) still work" "$(Q -c "select balance from customers where id='$C6'")" "2"

# ---------- ledger ----------
C2=$(Q -c "select id from customers where first_name='C7'" ); Q -c "$AS select add_customer((select id from businesses where slug='shop'),'C7','','7800000077','IQ','',null,null);" >/dev/null
C7=$(Q -c "select id from customers where first_name='C7'")
for i in 1 2 3 4 5 6 7 8; do Q -c "$AS select earn('$C7',1);" >/dev/null; done   # 8 separate scans of one stamp (a scan cannot carry several); the 8th completes the card
check "reward issuance recorded with its grant and parent earn" "$(Q -c "select count(*) from events r join events p on p.id=r.parent_event_id join reward_grants g on g.id=r.reward_grant_id where r.customer_id='$C7' and r.kind='reward_issued' and p.kind='earn' and r.delta=-8")" "1"
check "sum of deltas equals the balance for a card created after the migration" "$(Q -c "select (select sum(delta) from events where customer_id='$C7')=balance from customers where id='$C7'")" "t"
E=$(Q -c "select id from events where customer_id='$C7' and kind='earn' order by created_at desc limit 1")
out=$(Q -c "$AS select reverse_earn('$E','mistake');" 2>&1); check "reversing stamps already turned into a reward is refused" "$(echo "$out" | grep -c 'reversal_needs_adjustment')" "1"
Q -c "$AS select earn('$C7',1);" >/dev/null
E2=$(Q -c "select id from events where customer_id='$C7' and kind='earn' order by created_at desc limit 1")
Q -c "$AS select reverse_earn('$E2','wrong customer');" >/dev/null
check "reversal references the original event and restores the balance" "$(Q -c "select (select count(*) from events where kind='reversal' and reverses_event_id='$E2' and delta=-1)||'/'||balance from customers where id='$C7'")" "1/0"
out=$(Q -c "$AS select reverse_earn('$E2','again');" 2>&1); check "an event cannot be reversed twice" "$(echo "$out" | grep -c 'already reversed')" "1"
out=$(Q -c "select set_config('request.jwt.claim.sub','$X',false); select reverse_earn('$E2','x');" 2>&1); check "another shop's owner cannot reverse" "$(echo "$out" | grep -c 'not allowed')" "1"

nev=$(Q -c "select count(*) from events where customer_id='$C7'")
Q -c "$AS select delete_customer('$C7');" >/dev/null
check "customer deleted, its history kept without the customer link" "$(Q -c "select count(*) from events where customer_id is null and business_id=(select id from businesses where slug='shop') and kind in ('earn','reward_issued','reversal','join')")" "$nev"
check "deleted customer's unredeemed reward is voided, not deleted" "$(Q -c "select count(*) from reward_grants where customer_id is null and status='void'")" "1"
check "history rows hold no personal data" "$(Q -c "select count(*) from information_schema.columns where table_name='events' and column_name in ('first_name','last_name','phone','email')")" "0"

# ---------- Wallet sync ----------
Q -c "update customers set wallet_dirty=false, wallet_sync_attempts=0, wallet_next_attempt_at=null, wallet_lease_until=null;" >/dev/null
v0=$(Q -c "select wallet_version from customers where id='$C4'")
Q -c "$AS select earn('$C4',1); select earn('$C4',1);" >/dev/null
check "two stamps before sync -> dirty, version +2" "$(Q -c "select wallet_dirty||'/'||(wallet_version-$v0) from customers where id='$C4'")" "true/2"
nw=$(Q -c "select wallet_version from customers where first_name='C1'"); Q -c "$AS select earn((select id from customers where first_name='C1'),1);" >/dev/null
check "a card never sent to Wallet is not queued" "$(Q -c "select wallet_dirty from customers where first_name='C1'")" "f"
claim=$(Q -c "select id||' '||version from claim_wallet_sync(10,120) where id='$C4'"); ver=${claim#* }
check "claim leases the dirty card with its version" "$(Q -c "select (wallet_lease_until>now())||'/'||$ver from customers where id='$C4'")" "true/$((v0+2))"
check "a leased card is not claimed again (second worker)" "$(Q -c "select count(*) from claim_wallet_sync(10,120) where id='$C4'")" "0"
Q -c "select wallet_sync_failed('$C4','HTTP 500');" >/dev/null
check "failure keeps it pending with backoff and the error" "$(Q -c "select wallet_dirty||'/'||wallet_sync_attempts||'/'||(wallet_next_attempt_at>now())||'/'||wallet_sync_error from customers where id='$C4'")" "true/1/true/HTTP 500"
check "not retried before the backoff ends" "$(Q -c "select count(*) from claim_wallet_sync(10,120) where id='$C4'")" "0"
Q -c "update customers set wallet_next_attempt_at=now()-interval '1 second' where id='$C4'" >/dev/null
claim=$(Q -c "select version from claim_wallet_sync(10,120) where id='$C4'")
Q -c "$AS select earn('$C4',1);" >/dev/null
check "success reported for an OLD version keeps it dirty (stamp arrived during sync)" "$(Q -c "select wallet_sync_done('$C4',$claim)")/$(Q -c "select wallet_dirty from customers where id='$C4'")" "f/t"
claim=$(Q -c "select version from claim_wallet_sync(10,120) where id='$C4'")
check "success for the current version clears it" "$(Q -c "select wallet_sync_done('$C4',$claim)")/$(Q -c "select wallet_dirty||'/'||wallet_sync_attempts from customers where id='$C4'")" "t/false/0"
Q -c "$AS select redeem('$C5');" >/dev/null 2>&1; for i in 1 2 3 4 5 6 7 8; do Q -c "$AS select earn('$C5',1);" >/dev/null; done
check "reward issued -> card queued" "$(Q -c "select wallet_dirty from customers where id='$C5'")" "t"
Q -c "select claim_wallet_sync(10,120);" >/dev/null; Q -c "update customers set wallet_lease_until=now()-interval '1 second' where id='$C5'" >/dev/null
check "worker died mid-way: lease expires, card is claimed again" "$(Q -c "select count(*) from claim_wallet_sync(10,120) where id='$C5'")" "1"
Q -c "update customers set wallet_lease_until=null, wallet_next_attempt_at=null where id='$C6'; $AS select earn('$C6',1);" >/dev/null
a=$( (psql $H -q -t -A $DB -c "select id from claim_wallet_sync(100,120)") & (psql $H -q -t -A $DB -c "select id from claim_wallet_sync(100,120)") & wait )
check "two workers at once never claim the same card" "$(echo "$a" | grep -v '^$' | sort | uniq -d | wc -l)" "0"
Q -c "select wallet_sync_done('$C6',(select wallet_version from customers where id='$C6'),'not_in_wallet')" >/dev/null
check "card missing in Google is settled with a note (no endless retry)" "$(Q -c "select wallet_dirty||'/'||wallet_sync_error from customers where id='$C6'")" "false/not_in_wallet"
Q -c "update customers set wallet_sync_attempts=20, wallet_next_attempt_at=null, wallet_lease_until=null where id='$C5'" >/dev/null
check "after 20 failures it waits for the next change" "$(Q -c "select count(*) from claim_wallet_sync(10,120) where id='$C5'")" "0"
Q -c "$AS select earn('$C5',1);" >/dev/null
check "...and the next change re-arms it" "$(Q -c "select wallet_dirty||'/'||wallet_sync_attempts from customers where id='$C5'")" "true/0"
out=$(psql $H -q -t -A $DB -c "set role authenticated; select claim_wallet_sync(1,120);" 2>&1); check "browsers cannot call the worker functions" "$(echo "$out" | grep -c 'permission denied')" "1"


# ---------- resolve_request + tombstones ----------
RA=66666666-6666-4666-8666-666666666666; RB=77777777-7777-4777-8777-777777777777
Q -c "$AS select earn('$C6',1,'$RA');" >/dev/null
check "resolve_request: applied request is reported as applied" "$(Q -c "$AS select resolve_request('$C6','$RA')->>'status'" | tail -1)" "applied"
b0=$(Q -c "select balance from customers where id='$C6'")
check "resolve_request: unknown request is cancelled" "$(Q -c "$AS select resolve_request('$C6','$RB')->>'status'" | tail -1)" "cancelled"
out=$(Q -c "$AS select earn('$C6',1,'$RB');" 2>&1); check "a late copy of a cancelled request is refused" "$(echo "$out" | grep -c 'request_cancelled')" "1"
out=$(Q -c "$AS select redeem('$C6','$RB');" 2>&1); check "...for redeem too" "$(echo "$out" | grep -c 'request_cancelled')" "1"
check "...and nothing was applied" "$(Q -c "select balance from customers where id='$C6'")" "$b0"
out=$(Q -c "select set_config('request.jwt.claim.sub','$X',false); select resolve_request('$C6','$RB');" 2>&1); check "another shop cannot resolve" "$(echo "$out" | grep -c 'not allowed')" "1"
# race: earn and resolve for the same id at the same moment -> exactly one outcome, never both
for k in 1 2 3 4 5 6; do
  RR=$(Q -c "select gen_random_uuid()"); b1=$(Q -c "select balance from customers where id='$C6'")
  ( psql $H -q -t -A $DB -c "$AS select earn('$C6',1,'$RR');" >/dev/null 2>&1 ) & ( psql $H -q -t -A $DB -c "$AS select resolve_request('$C6','$RR');" > /tmp/race_$k.out 2>&1 ) & wait
  st=$(grep -o '"status": "[a-z]*"' /tmp/race_$k.out | cut -d'"' -f4); b2=$(Q -c "select balance from customers where id='$C6'")
  ev=$(Q -c "select count(*) from events where request_id='$RR'"); tb=$(Q -c "select count(*) from request_tombstones where request_id='$RR'")
  # the program needs 8 stamps: a stamp that completes the card rolls over (balance 7 -> 0 and a reward), so compare modulo 8
  if [ "$st" = applied ]; then exp="1/0/$(( (b1+1) % 8 ))"; else exp="0/1/$b1"; fi
  check "race $k (resolve said $st): event/tombstone/balance consistent" "$ev/$tb/$b2" "$exp"
done

# ---------- returning customers exclude deleted (customer_id NULL) ----------
Q -c "$AS select add_customer((select id from businesses where slug='shop'),'R1','','7800000091','IQ','',null,null);" >/dev/null
R1C=$(Q -c "select id from customers where first_name='R1'"); Q -c "$AS select earn('$R1C',1); select earn('$R1C',1); select delete_customer('$R1C');" >/dev/null
nulls=$(Q -c "select count(*) from events where customer_id is null and kind='earn'")
real=$(Q -c "select count(*) from (select customer_id from events where kind='earn' and customer_id is not null and business_id=(select id from businesses where slug='shop') group by 1 having count(*)>=2) x")
oldf=$(Q -c "select count(*) from (select customer_id from events where kind='earn' and business_id=(select id from businesses where slug='shop') group by 1 having count(*)>=2) x")
check "the old formula would have counted the anonymous group (test is discriminating)" "$oldf" "$((real+1))"
check "deleted customer's visits are kept but not counted as a returning customer ($nulls anonymous visits)" "$(Q -c "$AS select business_report((select id from businesses where slug='shop'),30)->'totals'->>'returning'" | tail -1)" "$real"

# ---------- wallet_sync_release ----------
Q -c "update customers set wallet_lease_until=null, wallet_next_attempt_at=null, wallet_sync_attempts=0 where id='$C4'; $AS select earn('$C4',1);" >/dev/null
Q -c "select claim_wallet_sync(10,120);" >/dev/null; Q -c "select wallet_sync_release('$C4');" >/dev/null
check "release gives the lease back without counting an attempt" "$(Q -c "select (wallet_lease_until is null)||'/'||wallet_sync_attempts||'/'||wallet_dirty from customers where id='$C4'")" "true/0/true"

echo "failures: $FAILS"
psql $H -q postgres -c "drop database if exists $DB" >/dev/null 2>&1
exit $FAILS

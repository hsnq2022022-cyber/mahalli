#!/bin/bash
# Customer password lockout (10 wrong / 15-minute window / 15-minute lock) and per-IP failed-login limit
# (bucket 'login_fail', 30 per 15 minutes), for member_login and existing-customer join_program, incl. concurrency.
# Runs on a DISPOSABLE local Postgres (127.0.0.1:55432, user pgtest, see loadtest/README.md). Never point it at production.
# Calls are made as the 'anon' role with a cf-connecting-ip header, like PostgREST. Time is simulated by moving the stored
# timestamps (no sleeping). Usage: supabase/tests/customer_lockout.sh -> PASS/FAIL lines, exit code = number of failures
set -u
cd "$(dirname "$0")/../.."
H="-h 127.0.0.1 -p 55432 -U pgtest"
DB=customer_lockout_test
psql $H -q postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null 2>&1
Q() { psql $H -q -t -A -v ON_ERROR_STOP=1 $DB "$@"; }
FAILS=0
check() { if [ "$2" = "$3" ]; then echo "PASS  $1"; else echo "FAIL  $1  (expected '$3', got '$2')"; FAILS=$((FAILS+1)); fi; }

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
  Q -f "$f" >/dev/null 2>/tmp/lockout_mig.err || { echo "FAIL  migration $f: $(grep -i error /tmp/lockout_mig.err | head -1)"; exit 1; }; done

# RPC as anon from a given IP ('-' = no header, i.e. not an HTTP call). Prints the error value or the card code.
rpc() { local ip=$1; shift
  local hdr="select set_config('request.headers', '{\"cf-connecting-ip\":\"$ip\"}', false);"; [ "$ip" = "-" ] && hdr=""
  psql $H -q -t -A $DB -c "set role anon; $hdr select coalesce(r->>'error', 'code:'||(r->>'code')) from (select $* as r) x" 2>&1 | grep -v '^SET$\|^set_config\|^{' | grep -v '^$' | tail -1; }
login() { rpc "$1" "member_login('shop-a','IQ','$2','$3')"; }                       # ip phone password
joinp() { rpc "$1" "join_program('shop-a','X','','$2','IQ',null,'$3')"; }          # ip phone password
st() { Q -c "select failed_attempts||'|'||(window_start is not null)||'|'||(locked_until is not null) from customer_secrets s join customers c on c.id=s.customer_id where c.phone='$1'"; }
many() { local n=$1; shift; for i in $(seq 1 "$n"); do "$@" >/dev/null; done; }
ips() { Q -c "select coalesce(max(hits),0) from rate_limits where bucket='login_fail' and ip='$1'"; }

# The per-IP buckets use fixed windows aligned to the clock (900 s for login_fail, 3600 s for join). A scenario must not
# straddle a boundary, so before each IP scenario we wait for the next window if fewer than $2 seconds of this one remain.
# This only removes the clock dependence; it never re-runs or forgives a failed check.
fresh_window() { local w=$1 need=$2 left; left=$(( w - $(date +%s) % w ))
  if [ "$left" -lt "$need" ]; then echo "      (waiting ${left}s for the next ${w}s rate-limit window)"; sleep $((left + 1)); fi; }

O=00000000-0000-4000-8000-0000000000a1
Q >/dev/null <<SQL
insert into auth.users(id,email) values ('$O','o@t');
insert into businesses(owner_id,name,slug,plan_status) values ('$O','Shop A','shop-a','active');
update programs set status='active';
SQL
for p in 7800000001 7800000002 7800000003 7800000004 7800000005 7800000006 7800000007 7800000008; do joinp - $p goodpass1 >/dev/null; done
check "setup: 8 customers with passwords" "$(Q -c 'select count(*) from customer_secrets')" "8"
A=7800000001; B=7800000002

echo "--- per-customer lockout (member_login), no IP header so the IP limiter stays out of the way"
many 9 login - $A bad-password
check "9 wrong passwords: counter 9, window anchored, not locked" "$(st $A)" "9|true|false"
check "correct password still works before the 10th failure" "$(login - $A goodpass1)" "code:$(Q -c "select code from customers where phone='$A'")"
check "success resets counter, window and lock" "$(st $A)" "0|false|false"
many 9 login - $A bad-password
check "9 failures after a reset do not lock (counter really restarted)" "$(st $A)" "9|true|false"
check "10th wrong password answers wrong_password (as before)" "$(login - $A bad-password)" "wrong_password"
check "...and now the account is locked with counter 10" "$(st $A)" "10|true|true"
L1=$(Q -c "select locked_until from customer_secrets s join customers c on c.id=s.customer_id where c.phone='$A'")
check "lock is about 15 minutes long" "$(Q -c "select (locked_until - now()) between interval '14 minutes 50 seconds' and interval '15 minutes 5 seconds' from customer_secrets s join customers c on c.id=s.customer_id where c.phone='$A'")" "t"
check "attempt during the lock (wrong password) -> locked" "$(login - $A bad-password)" "locked"
check "attempt during the lock (CORRECT password) -> locked" "$(login - $A goodpass1)" "locked"
many 5 login - $A bad-password
L2=$(Q -c "select locked_until from customer_secrets s join customers c on c.id=s.customer_id where c.phone='$A'")
check "attempts during the lock do not extend it" "$L2" "$L1"
check "attempts during the lock do not change the counter" "$(st $A)" "10|true|true"
check "other customers are not affected (independent counters)" "$(st $B)" "0|false|false"
check "other customer can log in" "$(login - $B goodpass1 | cut -c1-5)" "code:"

echo "--- lock and window boundaries"
Q -c "update customer_secrets set locked_until = now() + interval '2 seconds' where customer_id=(select id from customers where phone='$A')" >/dev/null
check "1-2 seconds before the lock ends: still locked" "$(login - $A goodpass1)" "locked"
Q -c "update customer_secrets set locked_until = now() - interval '1 second' where customer_id=(select id from customers where phone='$A')" >/dev/null
check "just after the lock ends the correct password works" "$(login - $A goodpass1 | cut -c1-5)" "code:"
check "...and resets everything" "$(st $A)" "0|false|false"
# lock ends but user keeps failing: a fresh window, not an instant relock
many 10 login - $A bad-password
Q -c "update customer_secrets set locked_until = now() - interval '1 second', window_start = now() - interval '16 minutes' where customer_id=(select id from customers where phone='$A')" >/dev/null
check "wrong password after the lock expired starts a new window (counter 1)" "$(login - $A bad-password; st $A)" "wrong_password
1|true|false"
# window anchored at the first failure
C=7800000003
many 4 login - $C bad-password
Q -c "update customer_secrets set window_start = now() - interval '14 minutes 50 seconds' where customer_id=(select id from customers where phone='$C')" >/dev/null
many 6 login - $C bad-password
check "10 failures with the first one 14m50s ago -> locked (still inside the window)" "$(st $C)" "10|true|true"
D=7800000004
many 4 login - $D bad-password
Q -c "update customer_secrets set window_start = now() - interval '15 minutes' where customer_id=(select id from customers where phone='$D')" >/dev/null
many 6 login - $D bad-password
check "first failure exactly 15 minutes ago: window expired, counter restarted (4+6 failures do NOT lock)" "$(st $D)" "6|true|false"
E=7800000005
many 4 login - $E bad-password
Q -c "update customer_secrets set window_start = now() - interval '14 minutes 59 seconds' where customer_id=(select id from customers where phone='$E')" >/dev/null
many 6 login - $E bad-password
check "first failure 14m59s ago: still one window -> locked" "$(st $E)" "10|true|true"
check "unknown phone number never touches any customer counter" "$(login - 7899999999 x; Q -c "select sum(failed_attempts) from customer_secrets s join customers c on c.id=s.customer_id where c.phone in ('$B','7800000006','7800000007','7800000008')")" "wrong_password
0"

echo "--- existing-customer join_program shares the same counter and lock"
F=7800000006
many 5 login - $F bad-password
many 4 joinp - $F bad-password
check "5 login + 4 join failures = 9" "$(st $F)" "9|true|false"
check "10th failure through join answers wrong_password" "$(joinp - $F bad-password)" "wrong_password"
check "locked now" "$(st $F)" "10|true|true"
check "join with the correct password during the lock -> locked" "$(joinp - $F goodpass1)" "locked"
check "login with the correct password during the lock -> locked" "$(login - $F goodpass1)" "locked"
check "join attempts during the lock leave the counter alone" "$(many 3 joinp - $F bad-password; st $F)" "10|true|true"
G=7800000007
check "join with the correct password logs in and resets" "$(many 3 joinp - $G bad-password; joinp - $G goodpass1 | cut -c1-5; st $G)" "code:
0|false|false"
psql $H -q -t -A $DB -c "set role authenticated; select set_config('request.jwt.claim.sub','$O',false); select add_customer((select id from businesses where slug='shop-a'),'Added','','7800000099','IQ','',null,null)" >/dev/null 2>&1
Q -c "delete from customer_secrets where customer_id=(select id from customers where phone='7800000099')" >/dev/null
check "merchant-added customer (no password) still answers added_by_merchant" "$(joinp - 7800000099 whatever1)" "added_by_merchant"

echo "--- temporary-password reset clears window and lock"
Q -c "update customer_secrets set window_start = now() - interval '1 minute', failed_attempts = 3 where customer_id=(select id from customers where phone='$B')" >/dev/null
psql $H -q -t -A $DB -c "set role authenticated; select set_config('request.jwt.claim.sub','$O',false); select reset_member_password((select id from customers where phone='$B'))" >/dev/null 2>&1
check "reset_member_password: counter 0, window cleared, no lock" "$(st $B)" "0|false|false"

echo "--- concurrency: one customer"
# fresh customers: count outcomes of a parallel burst
for i in 1 2 3 4; do joinp - 780000001$i goodpass1 >/dev/null; done
OUT=$(for i in $(seq 1 30); do login - 7800000011 bad-password & done; wait)
check "30 parallel wrong attempts on a fresh customer: exactly 10 wrong_password and 20 locked" \
  "$(echo "$OUT" | sort | uniq -c | tr -s ' ' | tr '\n' ',')" " 20 locked, 10 wrong_password,"
check "counter exactly 10" "$(st 7800000011)" "10|true|true"
OUT=$(for i in $(seq 1 24); do login - 7800000012 bad-password & joinp - 7800000012 bad-password & done; wait)
check "mixed login+join parallel burst on another customer: counter 10, locked" "$(st 7800000012)" "10|true|true"
T=$(mktemp -d)
for i in $(seq 1 30); do login - 7800000013 bad-password > $T/x.$i & done        # customer X: 30 attempts
for i in $(seq 1 8);  do login - 7800000014 bad-password > $T/y.$i & done        # customer Y: 8 attempts, at the same time
wait
check "two customers in parallel: X got exactly 10 wrong_password and 20 locked" \
  "$(cat $T/x.* | sort | uniq -c | tr -s ' ' | tr '\n' ',')" " 20 locked, 10 wrong_password,"
check "two customers in parallel: X counter 10, locked" "$(st 7800000013)" "10|true|true"
check "two customers in parallel: Y got exactly 8 wrong_password (X's lock did not leak)" \
  "$(cat $T/y.* | sort | uniq -c | tr -s ' ' | tr '\n' ',')" " 8 wrong_password,"
check "two customers in parallel: Y counter 8, not locked" "$(st 7800000014)" "8|true|false"
check "...and Y can still log in afterwards" "$(login - 7800000014 goodpass1 | cut -c1-5)" "code:"
rm -rf $T
check "no customer ever exceeds 10 counted failures" "$(Q -c "select count(*) from customer_secrets where failed_attempts > 10")" "0"

echo "--- per-IP failed-login limit (bucket login_fail: 30 failures / 15 minutes)"
P=7800000020
fresh_window 900 60
joinp - $P goodpass1 >/dev/null
many 29 login 10.0.0.1 7899999990 x
check "29 failures from one IP are counted (login_fail=29)" "$(ips 10.0.0.1)" "29"
check "30th failure is still answered normally" "$(login 10.0.0.1 7899999990 x)" "wrong_password"
check "31st attempt is rate_limited" "$(login 10.0.0.1 7899999990 x)" "rate_limited"
check "...even with a CORRECT password" "$(login 10.0.0.1 $P goodpass1)" "rate_limited"
check "...also through join_program (existing customer)" "$(joinp 10.0.0.1 $P goodpass1)" "rate_limited"
check "...and for a NEW customer (no existence oracle)" "$(joinp 10.0.0.1 7811111111 goodpass1)" "rate_limited"
check "blocked attempts do not increase the failure counter" "$(ips 10.0.0.1)" "30"
check "a different IP is unaffected" "$(login 10.0.0.2 $P goodpass1 | cut -c1-5)" "code:"
Q -c "update rate_limits set window_start = window_start - interval '900 seconds' where bucket='login_fail' and ip='10.0.0.1'" >/dev/null
check "next 15-minute window: allowed again" "$(login 10.0.0.1 $P goodpass1 | cut -c1-5)" "code:"

echo "--- successes, locked attempts and signups do not consume the IP allowance"
fresh_window 900 60; fresh_window 3600 60
OK=$(psql $H -q -t -A $DB -c "set role anon; select set_config('request.headers','{\"cf-connecting-ip\":\"10.0.1.1\"}',false); select count(*) from generate_series(1,60) g, lateral (select member_login('shop-a','IQ','$P','goodpass1') r) x where r->>'code' is not null" | tail -1)
check "60 successful logins from one IP all succeed" "$OK" "60"
check "...and consumed no failed-login allowance" "$(ips 10.0.1.1)" "0"
check "...nor the old 'login' bucket (removed)" "$(Q -c "select count(*) from rate_limits where bucket='login'")" "0"
many 29 login 10.0.1.1 7899999990 x
check "29 failures after 60 successes: counted 29, still allowed" "$(ips 10.0.1.1)" "29"
check "a success at 29 failures still works" "$(login 10.0.1.1 $P goodpass1 | cut -c1-5)" "code:"
check "...and does not consume" "$(ips 10.0.1.1)" "29"
many 10 login 10.0.2.2 $C bad-password       # C is already locked
check "attempts answered 'locked' do not count as IP failures" "$(ips 10.0.2.2)" "0"
many 3 joinp 10.0.3.3 7811111112 goodpass1   # new-customer sign-ups
check "new-customer sign-ups do not count as failed logins (join bucket unchanged: 3)" \
  "$(ips 10.0.3.3)|$(Q -c "select hits from rate_limits where bucket='join' and ip='10.0.3.3'")" "0|3"
joinp 10.0.4.4 $P bad-password >/dev/null
check "a wrong password through join_program counts as an IP failure" "$(ips 10.0.4.4)" "1"
check "join_program_verified (edge function path) counts failures for the IP it is given" \
  "$(Q -c "select join_program_verified('10.0.5.5', false, 'shop-a','X','','$P','IQ',null,'bad-password')->>'error'")|$(ips 10.0.5.5)" "wrong_password|1"
check "...and enforces the limit" \
  "$(Q -c "insert into rate_limits(bucket,ip,window_start,hits) values ('login_fail','10.0.5.6',to_timestamp(floor(extract(epoch from now())/900)*900),30) on conflict on constraint rate_limits_pkey do update set hits=30" >/dev/null; Q -c "select join_program_verified('10.0.5.6', false, 'shop-a','X','','$P','IQ',null,'goodpass1')->>'error'")" "rate_limited"
check "not an HTTP call (no IP): never limited" "$(many 40 login - 7899999990 x; login - $P goodpass1 | cut -c1-5)" "code:"

echo "--- merchant-added customer without a password counts as a failed login in BOTH flows"
fresh_window 900 60
check "login on a passwordless merchant-added number: wrong_password, IP failure 1" "$(login 10.0.8.1 7800000099 whatever1)|$(ips 10.0.8.1)" "wrong_password|1"
check "join on the same number: added_by_merchant, IP failure 2" "$(joinp 10.0.8.1 7800000099 whatever1)|$(ips 10.0.8.1)" "added_by_merchant|2"
check "it never touches a customer counter" "$(Q -c "select count(*) from customer_secrets s join customers c on c.id=s.customer_id where c.phone='7800000099'")" "0"
many 28 login 10.0.8.1 7800000099 whatever1
check "30 such probes exhaust the IP allowance: 31st is rate_limited" "$(login 10.0.8.1 7800000099 whatever1)" "rate_limited"

echo "--- signup IP limiter unchanged (30/hour)"
fresh_window 3600 60
many 30 joinp 10.0.6.6 7822222222 goodpass1
check "31st sign-up call from one IP in an hour -> rate_limited" "$(joinp 10.0.6.6 7822222222 goodpass1)" "rate_limited"

echo "--- concurrency: one IP"
fresh_window 900 60
OUT=$(for i in $(seq 1 60); do login 10.0.7.7 7899999990 x & done; wait)
check "60 parallel failures from a fresh IP: exactly 30 answered, 30 rate_limited" \
  "$(echo "$OUT" | sort | uniq -c | tr -s ' ' | tr '\n' ',')" " 30 rate_limited, 30 wrong_password,"
check "failure counter is exactly 30 (no overshoot)" "$(ips 10.0.7.7)" "30"

echo "--- permissions"
for f in "_check_password(uuid,text)" "_login_fail_blocked(text)" "_login_fail_record(text)" "_join_core(text,text,text,text,text,text,date,text)"; do
  check "anon/authenticated cannot execute $f" "$(Q -c "select has_function_privilege('anon','public.$f','execute') or has_function_privilege('authenticated','public.$f','execute')")" "f"
done
check "anon can still call member_login and join_program" \
  "$(Q -c "select has_function_privilege('anon','public.member_login(text,text,text,text)','execute') and has_function_privilege('anon','public.join_program(text,text,text,text,text,date,text)','execute')")" "t"
check "customer_secrets and rate_limits unreadable by clients" \
  "$(Q -c "select has_table_privilege('anon','public.customer_secrets','select') or has_table_privilege('authenticated','public.customer_secrets','select') or has_table_privilege('anon','public.rate_limits','select')")" "f"
check "migration re-runs cleanly" "$(Q -f supabase/migrations/20261203180000_customer_login_lockout.sql >/dev/null 2>&1 && echo ok)" "ok"

echo; echo "failures: $FAILS"; exit $FAILS

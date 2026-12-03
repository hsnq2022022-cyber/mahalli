#!/bin/bash
# Local end-to-end test of the backup tooling on a DISPOSABLE Postgres (127.0.0.1:55432, user pgtest).
# Builds a database from the migrations with sample data, backs it up (with restore verification), runs a
# restore drill with the private key, and checks that tampering, a wrong key and a wrong manifest are detected.
# Usage: ops/backup/test_backup.sh   -> PASS/FAIL lines, exit code = number of failures
set -u
cd "$(dirname "$0")/../.."
H="-h 127.0.0.1 -p 55432 -U pgtest"; SRV="postgresql://pgtest@127.0.0.1:55432"
# the same local server is used as "source" and as "scratch"; the scratch URL says localhost so that the guard
# "scratch server must not be the source server" (which compares host:port) can be told apart from a real mistake
SCRATCH="postgresql://pgtest@localhost:55432/postgres"
SRC=backup_src_test
FAILS=0
check() { if [ "$2" = "$3" ]; then echo "PASS  $1"; else echo "FAIL  $1  (expected '$3', got '$2')"; FAILS=$((FAILS+1)); fi; }
T=$(mktemp -d); trap 'rm -rf "$T"; psql $H -q postgres -c "drop database if exists $SRC" >/dev/null 2>&1' EXIT
Q() { psql $H -q -t -A -v ON_ERROR_STOP=1 $SRC "$@"; }

psql $H -q postgres -c "drop database if exists $SRC" -c "create database $SRC" >/dev/null 2>&1
Q -f loadtest/db/00-supabase-stubs.sql >/dev/null 2>&1
Q -c "create table if not exists auth.identities(id uuid primary key, user_id uuid references auth.users(id), provider text)" >/dev/null
# Supabase gives the API roles access to every new table and function; mimic it so the grant fingerprints mean something
Q -c "alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant all on functions to anon, authenticated, service_role" >/dev/null
Q >/dev/null <<'SQL'
create schema vault; create table vault.decrypted_secrets(name text primary key, decrypted_secret text);
create schema net; create table net._http_response(id bigint primary key, status_code int, content text, timed_out boolean, error_msg text, created timestamptz default now());
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$ select 1::bigint $$;
create schema cron; create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ select 1::bigint $$;
SQL
for f in supabase/migrations/*.sql; do case $f in *logos_select*) continue;; esac; Q -f "$f" >/dev/null 2>&1 || { echo "FAIL migration $f"; exit 1; }; done
O=00000000-0000-4000-8000-0000000000a1
Q >/dev/null <<SQL
insert into auth.users(id,email) values ('$O','o@t'); insert into auth.identities values (gen_random_uuid(),'$O','email');
insert into businesses(owner_id,name,slug) values ('$O','Shop','shop');
update programs set status='active', required=3; update businesses set plan_status='active';
select set_config('request.jwt.claim.sub','$O',false);
select add_customer((select id from businesses),'C'||g,'','78000000'||lpad(g::text,2,'0'),'IQ','',null,null) from generate_series(1,25) g;
update ops_settings set value='0'::jsonb where key='stamp_min_interval_seconds';   -- fixture: many stamps for one customer at once
select earn(c.id, 1) from customers c, lateral generate_series(1, 1 + (substr(c.first_name,2)::int % 5)) g;
select redeem(id) from customers where rewards > 0 limit 5;
SQL

check "fixture really contains stamps, rewards and redemptions (so the backup has real data to carry)" \
  "$(Q -c "select ((select count(*) from events where kind='earn')>=25)::text||((select count(*) from events where kind='reward_issued')>0)::text||((select count(*) from events where kind='redeem')>0)::text")" "truetruetrue"
age-keygen -o "$T/key.txt" 2>/dev/null; PUB=$(age-keygen -y "$T/key.txt")
OUT="$T/out"
msg=$(SOURCE_DB_URL="$SRV/$SRC" AGE_RECIPIENT="$PUB" VERIFY_DB_URL="$SCRATCH" ops/backup/backup.sh "$OUT" 2>&1); rc=$?
check "backup with restore verification succeeds" "$rc" "0"
STAMP=$(ls "$OUT" | sed -n 's/-manifest.json$//p' | head -1)
check "three files: two encrypted archives and a manifest" "$(ls "$OUT" | wc -l)" "3"
check "manifest says the restore was verified" "$(jq -r .restore_verified "$OUT/$STAMP-manifest.json")" "true"
check "manifest has counts and digests, no personal data" \
  "$(jq -r '[.data.counts["public.customers"], (.data.customers|length)] | join(" ")' "$OUT/$STAMP-manifest.json")$(grep -c '780000000' "$OUT/$STAMP-manifest.json")" "25 320"
check "archives are really encrypted (no phone number readable)" "$(cat "$OUT"/*.age | grep -ac '7800000001')" "0"
check "no plain-text dump left behind" "$(ls "$OUT" | grep -vc '\.age$\|manifest')" "0"
check "log output carries nothing personal" "$(echo "$msg" | grep -c '780000\|o@t')" "0"

res=$(AGE_IDENTITY="$T/key.txt" ops/backup/restore_drill.sh "$OUT" "$STAMP" "$SCRATCH"); check "restore drill with the private key: identical data" "$(jq -r .ok <<<"$res")" "true"
check "restore drill restores every table and row" "$(jq -r .rows <<<"$res")" "$(jq '[.data.counts[]]|add' "$OUT/$STAMP-manifest.json")"

age-keygen -o "$T/other.txt" 2>/dev/null
res=$(AGE_IDENTITY="$T/other.txt" ops/backup/restore_drill.sh "$OUT" "$STAMP" "$SCRATCH"); check "wrong private key -> refused" "$(jq -r .error <<<"$res")" "cannot decrypt public archive"
cp -r "$OUT" "$T/bad"; printf 'x' >> "$T/bad/$STAMP-public.dump.age"
res=$(AGE_IDENTITY="$T/key.txt" ops/backup/restore_drill.sh "$T/bad" "$STAMP" "$SCRATCH"); check "corrupted archive -> detected before restoring" "$(jq -r .error <<<"$res")" "public archive checksum mismatch (corrupted or altered)"
cp -r "$OUT" "$T/bad2"; jq '.data.customers = "0"' "$OUT/$STAMP-manifest.json" > "$T/bad2/$STAMP-manifest.json"
res=$(AGE_IDENTITY="$T/key.txt" ops/backup/restore_drill.sh "$T/bad2" "$STAMP" "$SCRATCH"); check "restored balances differ from the manifest -> detected" "$(jq -r .error <<<"$res")" "restored data differs from the backup snapshot: customers"

check "refuses a Supabase URL as scratch target" \
  "$(ops/backup/restore_check.sh x y z 'postgresql://u@db.example.supabase.co:5432/postgres' | jq -r .ok)" "false"
check "refuses a non-age recipient" "$(SOURCE_DB_URL="$SRV/$SRC" AGE_RECIPIENT="ssh-rsa AAA" ops/backup/backup.sh "$T/o2" >/dev/null 2>&1; echo $?)" "1"
Q -c "update customers set rewards = rewards + 1 where first_name='C1'" >/dev/null
msg=$(SOURCE_DB_URL="$SRV/$SRC" AGE_RECIPIENT="$PUB" VERIFY_DB_URL="$SCRATCH" RECORD=1 ops/backup/backup.sh "$T/o3" 2>&1); rc=$?
check "source data with a broken invariant: the backup is STILL taken and verified (a backup is most needed when something is wrong)" "$rc $(echo "$msg" | grep -c 'restore verified: true')" "0 1"
check "...and the problem is reported, not hidden" "$(echo "$msg" | grep -c 'breaks an invariant')$(jq -r '.data.integrity.reward_counter_mismatches' "$T"/o3/*-manifest.json)" "11"
check "...and recorded for the alert (integrity_ok=false, restore_verified=true)" "$(Q -c "select (detail->>'integrity_ok')||' '||(detail->>'restore_verified') from ops_backup_runs order by id desc limit 1")" "false true"
Q -c "update customers set rewards = rewards - 1 where first_name='C1'" >/dev/null
SOURCE_DB_URL="$SRV/$SRC" AGE_RECIPIENT="$PUB" VERIFY_DB_URL="$SCRATCH" RECORD=1 ops/backup/backup.sh "$T/o4" >/dev/null 2>&1
check "RECORD=1 writes the result for the backup alert" "$(Q -c "select status||' '||(detail ? 'sha256_public')||' '||(detail->>'integrity_ok') from ops_backup_runs order by id desc limit 1")" "ok true true"

# --- schema is verified, not just data
check "manifest carries schema fingerprints (columns, constraints, indexes, triggers, functions, policies, sequences, grants)" \
  "$(jq -r '.data.schema | keys | join(",")' "$OUT/$STAMP-manifest.json")" "columns,constraints,function_grants,functions,indexes,policies,sequences,table_grants,tables,triggers"
psql $H -q postgres -c "drop database if exists ${SRC}_damaged" -c "create database ${SRC}_damaged template $SRC" >/dev/null 2>&1
psql $H -q -t -A ${SRC}_damaged -c "drop trigger customers_wallet_mark on customers" >/dev/null
age -d -i "$T/key.txt" -o "$T/auth.dump" "$OUT/$STAMP-auth.dump.age" 2>/dev/null
check_damage() {  # <label> <sql run on the damaged copy> <part that must be reported>
  psql $H -q -t -A ${SRC}_damaged -c "$2" >/dev/null 2>&1
  pg_dump "$SRV/${SRC}_damaged" -Fc --schema=public --no-owner -f "$T/damaged.dump" 2>/dev/null
  res=$(ops/backup/restore_check.sh "$T/damaged.dump" "$T/auth.dump" "$OUT/$STAMP-manifest.json" "$SCRATCH")
  check "$1 -> restore check fails and names $3" "$(jq -r .error <<<"$res" | grep -c "$3")" "1"
}
check_damage "restored schema lost a trigger" "select 1" "schema.triggers"
check_damage "...and a policy" "drop policy cust_sel on customers" "schema.policies"
check_damage "...and row-level security" "alter table customers disable row level security" "schema.tables"
check_damage "...and an index" "drop index customers_wallet_pending_idx" "schema.indexes"
check_damage "...and a foreign key" "alter table events drop constraint events_customer_id_fkey" "schema.constraints"
check_damage "...and a function" "drop function public.wallet_sync_release(uuid)" "schema.functions"
check_damage "...and an API grant (anon given access to ops_alerts)" "grant select on public.ops_alerts to anon" "schema.table_grants"
check_damage "...and a column" "alter table customers drop column email" "schema.columns"
check_damage "...and data (a balance)" "update customers set balance = balance + 1 where first_name='C2'" "customers"
psql $H -q postgres -c "drop database if exists ${SRC}_damaged" >/dev/null 2>&1

# --- safety nets
check "scratch server equal to the source server -> backup refuses" \
  "$(SOURCE_DB_URL="$SRV/$SRC" AGE_RECIPIENT="$PUB" VERIFY_DB_URL="$SRV/postgres" ops/backup/backup.sh "$T/o5" 2>&1 | grep -c 'same server as SOURCE_DB_URL')" "1"
check "scratch server equal to the source server -> restore check refuses" \
  "$(SOURCE_DB_URL="$SRV/$SRC" ops/backup/restore_check.sh x y z "$SRV/postgres" | jq -r .error)" "refusing: scratch server is the source server"
age-keygen -o "$T/key2.txt" 2>/dev/null; PUB2=$(age-keygen -y "$T/key2.txt")
SOURCE_DB_URL="$SRV/$SRC" AGE_RECIPIENT="$PUB $PUB2" ops/backup/backup.sh "$T/o6" >/dev/null 2>&1
S6=$(ls "$T/o6" | sed -n 's/-manifest.json$//p' | head -1)
check "two recipients: either private key decrypts" "$(age -d -i "$T/key.txt" "$T/o6/$S6-public.dump.age" 2>/dev/null | head -c 5 | wc -c)$(age -d -i "$T/key2.txt" "$T/o6/$S6-public.dump.age" 2>/dev/null | head -c 5 | wc -c)" "55"
check "...and a third key cannot" "$(age -d -i "$T/other.txt" "$T/o6/$S6-public.dump.age" 2>&1 | grep -c 'no identity matched')" "1"
BAD="age1$(printf 'q%.0s' $(seq 1 58))"
SOURCE_DB_URL="$SRV/$SRC" AGE_RECIPIENT="$BAD" ops/backup/backup.sh "$T/o7" >/dev/null 2>&1
check "an encryption failure leaves no half-written backup set behind" "$(ls "$T/o7" 2>/dev/null | wc -l)" "0"
check "a garbage recipient is rejected" "$(SOURCE_DB_URL="$SRV/$SRC" AGE_RECIPIENT="age1abc,not-a-key" ops/backup/backup.sh "$T/o8" 2>&1 | grep -c 'only age public keys')" "1"

# --- backup artifacts can never be committed to this public repository
for f in 20261203T010000Z-public.dump.age 20261203T010000Z-auth.dump.age 20261203T010000Z-manifest.json mahalli-backup-key.txt key.txt age-key.txt x.dump out/a.age backup/y; do
  git check-ignore -q "$f" || { echo "FAIL  .gitignore does not cover $f"; FAILS=$((FAILS+1)); }
done
check ".gitignore covers backups, dumps, manifests and key files, but not the app's own manifest files" \
  "$(git check-ignore -q web/manifest.json; echo $?)$(git check-ignore -q site/manifest.webmanifest; echo $?)$(git ls-files -ci --exclude-standard | wc -l)" "110"
check "no backup artifact or key file is tracked" "$(git ls-files | grep -cE '\.(age|dump)$|-manifest\.json$|backup-key|^key\.txt$')" "0"

echo "failures: $FAILS"
exit $FAILS

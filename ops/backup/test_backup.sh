#!/bin/bash
# Local end-to-end test of the backup tooling on a DISPOSABLE Postgres (127.0.0.1:55432, user pgtest).
# Builds a database from the migrations with sample data, backs it up (with restore verification), runs a
# restore drill with the private key, and checks that tampering, a wrong key and a wrong manifest are detected.
# Usage: ops/backup/test_backup.sh   -> PASS/FAIL lines, exit code = number of failures
set -u
cd "$(dirname "$0")/../.."
H="-h 127.0.0.1 -p 55432 -U pgtest"; SRV="postgresql://pgtest@127.0.0.1:55432"
SRC=backup_src_test
FAILS=0
check() { if [ "$2" = "$3" ]; then echo "PASS  $1"; else echo "FAIL  $1  (expected '$3', got '$2')"; FAILS=$((FAILS+1)); fi; }
T=$(mktemp -d); trap 'rm -rf "$T"; psql $H -q postgres -c "drop database if exists $SRC" >/dev/null 2>&1' EXIT
Q() { psql $H -q -t -A -v ON_ERROR_STOP=1 $SRC "$@"; }

psql $H -q postgres -c "drop database if exists $SRC" -c "create database $SRC" >/dev/null 2>&1
Q -f loadtest/db/00-supabase-stubs.sql >/dev/null 2>&1
Q -c "create table if not exists auth.identities(id uuid primary key, user_id uuid references auth.users(id), provider text)" >/dev/null
for f in supabase/migrations/*.sql; do case $f in *logos_select*) continue;; esac; Q -f "$f" >/dev/null 2>&1 || { echo "FAIL migration $f"; exit 1; }; done
O=00000000-0000-4000-8000-0000000000a1
Q >/dev/null <<SQL
insert into auth.users(id,email) values ('$O','o@t'); insert into auth.identities values (gen_random_uuid(),'$O','email');
insert into businesses(owner_id,name,slug) values ('$O','Shop','shop');
update programs set status='active', required=3; update businesses set plan_status='active';
select set_config('request.jwt.claim.sub','$O',false);
select add_customer((select id from businesses),'C'||g,'','78000000'||lpad(g::text,2,'0'),'IQ','',null,null) from generate_series(1,25) g;
select earn(id, 1 + (substr(first_name,2)::int % 5)) from customers;
select redeem(id) from customers where rewards > 0 limit 5;
SQL

age-keygen -o "$T/key.txt" 2>/dev/null; PUB=$(age-keygen -y "$T/key.txt")
OUT="$T/out"
msg=$(SOURCE_DB_URL="$SRV/$SRC" AGE_RECIPIENT="$PUB" VERIFY_DB_URL="$SRV/postgres" ops/backup/backup.sh "$OUT" 2>&1); rc=$?
check "backup with restore verification succeeds" "$rc" "0"
STAMP=$(ls "$OUT" | sed -n 's/-manifest.json$//p' | head -1)
check "three files: two encrypted archives and a manifest" "$(ls "$OUT" | wc -l)" "3"
check "manifest says the restore was verified" "$(jq -r .restore_verified "$OUT/$STAMP-manifest.json")" "true"
check "manifest has counts and digests, no personal data" \
  "$(jq -r '[.data.counts["public.customers"], (.data.customers|length)] | join(" ")' "$OUT/$STAMP-manifest.json")$(grep -c '780000000' "$OUT/$STAMP-manifest.json")" "25 320"
check "archives are really encrypted (no phone number readable)" "$(cat "$OUT"/*.age | grep -ac '7800000001')" "0"
check "no plain-text dump left behind" "$(ls "$OUT" | grep -vc '\.age$\|manifest')" "0"
check "log output carries nothing personal" "$(echo "$msg" | grep -c '780000\|o@t')" "0"

res=$(AGE_IDENTITY="$T/key.txt" ops/backup/restore_drill.sh "$OUT" "$STAMP" "$SRV/postgres"); check "restore drill with the private key: identical data" "$(jq -r .ok <<<"$res")" "true"
check "restore drill restores every table and row" "$(jq -r .rows <<<"$res")" "$(jq '[.data.counts[]]|add' "$OUT/$STAMP-manifest.json")"

age-keygen -o "$T/other.txt" 2>/dev/null
res=$(AGE_IDENTITY="$T/other.txt" ops/backup/restore_drill.sh "$OUT" "$STAMP" "$SRV/postgres"); check "wrong private key -> refused" "$(jq -r .error <<<"$res")" "cannot decrypt public archive"
cp -r "$OUT" "$T/bad"; printf 'x' >> "$T/bad/$STAMP-public.dump.age"
res=$(AGE_IDENTITY="$T/key.txt" ops/backup/restore_drill.sh "$T/bad" "$STAMP" "$SRV/postgres"); check "corrupted archive -> detected before restoring" "$(jq -r .error <<<"$res")" "public archive checksum mismatch (corrupted or altered)"
cp -r "$OUT" "$T/bad2"; jq '.data.customers = "0"' "$OUT/$STAMP-manifest.json" > "$T/bad2/$STAMP-manifest.json"
res=$(AGE_IDENTITY="$T/key.txt" ops/backup/restore_drill.sh "$T/bad2" "$STAMP" "$SRV/postgres"); check "restored balances differ from the manifest -> detected" "$(jq -r .error <<<"$res")" "restored data differs from the backup snapshot: customers"

check "refuses a Supabase URL as scratch target" \
  "$(ops/backup/restore_check.sh x y z 'postgresql://u@db.example.supabase.co:5432/postgres' | jq -r .ok)" "false"
check "refuses a non-age recipient" "$(SOURCE_DB_URL="$SRV/$SRC" AGE_RECIPIENT="ssh-rsa AAA" ops/backup/backup.sh "$T/o2" >/dev/null 2>&1; echo $?)" "1"
Q -c "update customers set rewards = rewards + 1 where first_name='C1'" >/dev/null
check "source integrity problem (reward counter vs grants) -> backup refuses and says why" \
  "$(SOURCE_DB_URL="$SRV/$SRC" AGE_RECIPIENT="$PUB" ops/backup/backup.sh "$T/o3" 2>&1 | grep -c 'source integrity check failed')" "1"
Q -c "update customers set rewards = rewards - 1 where first_name='C1'" >/dev/null
SOURCE_DB_URL="$SRV/$SRC" AGE_RECIPIENT="$PUB" RECORD=1 ops/backup/backup.sh "$T/o4" >/dev/null 2>&1
check "RECORD=1 writes the result for the backup alert" "$(Q -c "select status||' '||(detail ? 'sha256_public') from ops_backup_runs order by id desc limit 1")" "ok true"

echo "failures: $FAILS"
exit $FAILS

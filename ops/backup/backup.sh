#!/usr/bin/env bash
# Encrypted, verified logical backup of the MAHALLI database (F-01). See docs/BACKUP.md.
#
#   SOURCE_DB_URL=postgresql://...   (Supabase SESSION pooler or direct connection; never the transaction pooler,
#                                     which cannot share a snapshot)  -- from a secret, never typed into a file
#   AGE_RECIPIENT=age1...            public key; the matching private key stays offline with the owner. Several keys
#                                    (separated by spaces or commas) = any one of them can decrypt: use two, so losing one
#                                    key does not lose every backup
#   VERIFY_DB_URL=postgresql://...   optional but recommended: throwaway scratch server used to prove the backup restores
#   RECORD=1                         optional: write the result into public.ops_backup_runs (used by the alerts)
#   ops/backup/backup.sh <output-dir>
#
# Produces <stamp>-public.dump.age, <stamp>-auth.dump.age (auth.users + auth.identities: merchant/staff logins,
# password hashes included, hence encrypted) and <stamp>-manifest.json (counts, digests, sha256 of the encrypted
# files; no personal data). Plain-text dumps exist only in a private temp directory and are deleted on exit.
# Prints nothing personal: safe for public CI logs.
set -euo pipefail
umask 077
OUT=${1:?output directory}
: "${SOURCE_DB_URL:?SOURCE_DB_URL is required}" "${AGE_RECIPIENT:?AGE_RECIPIENT is required}"
HERE=$(cd "$(dirname "$0")" && pwd)
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
WORK=$(mktemp -d); mkdir -p "$OUT"
STATUS=failed; DETAIL='{}'
record() {
  [ "${RECORD:-0}" = "1" ] || return 0
  # variables are interpolated only in statements read from stdin (not with -c)
  psql "$SOURCE_DB_URL" -XqtA -v ON_ERROR_STOP=1 -v st="$STATUS" -v det="$DETAIL" >/dev/null 2>&1 \
    <<<"select public.ops_record_backup(:'st', 'logical', :'det'::jsonb);" || echo "warning: could not record the backup result"
}
finish() {
  rc=$?; rm -rf "$WORK"
  [ $rc -eq 0 ] && STATUS=ok || rm -f "$OUT/$STAMP-"*   # never leave a half-written backup set behind
  record; exit $rc
}
trap finish EXIT
die() { DETAIL="{\"error\":\"$1\"}"; echo "backup failed: $1" >&2; exit 1; }

RECIPIENTS=(); for k in ${AGE_RECIPIENT//,/ }; do
  [[ "$k" =~ ^age1[0-9a-z]{50,}$ ]] || die "AGE_RECIPIENT must contain only age public keys (age1...)"
  RECIPIENTS+=(-r "$k")
done
[ ${#RECIPIENTS[@]} -gt 0 ] || die "AGE_RECIPIENT is empty"
# the throwaway server used for the restore check must never be the database being backed up
hostport() { python3 -c 'import sys,urllib.parse as u; p=u.urlsplit(sys.argv[1]); print((p.hostname or "")+":"+str(p.port or 5432))' "$1"; }
if [ -n "${VERIFY_DB_URL:-}" ] && [ "$(hostport "$VERIFY_DB_URL")" = "$(hostport "$SOURCE_DB_URL")" ]; then
  die "VERIFY_DB_URL points at the same server as SOURCE_DB_URL"
fi
srv=$(psql "$SOURCE_DB_URL" -XtAc "show server_version_num") || die "cannot connect to the source"
cli=$(pg_dump --version | grep -oE '[0-9]+' | head -1)
[ "$cli" -ge $((srv / 10000)) ] || die "pg_dump $cli is older than the server ($((srv / 10000)))"

# one read-only snapshot shared by both dumps and the manifest: they describe exactly the same moment
coproc SNAP { psql "$SOURCE_DB_URL" -XqtA -v ON_ERROR_STOP=1 2>&1; }
echo "begin isolation level repeatable read read only; select pg_export_snapshot();" >&"${SNAP[1]}"
read -r -t 60 SNAPSHOT <&"${SNAP[0]}" || die "could not open a snapshot"
[[ "$SNAPSHOT" =~ ^[0-9A-F-]+$ ]] || die "could not export a snapshot (transaction pooler?)"
pg_dump "$SOURCE_DB_URL" --snapshot="$SNAPSHOT" -Fc --schema=public --no-owner -f "$WORK/public.dump" || die "pg_dump public"
pg_dump "$SOURCE_DB_URL" --snapshot="$SNAPSHOT" -Fc -t auth.users -t auth.identities --no-owner -f "$WORK/auth.dump" || die "pg_dump auth"
echo "\\i $HERE/checksums.sql" >&"${SNAP[1]}"
read -r -t 300 DATA <&"${SNAP[0]}" || die "checksums"
echo "commit;" >&"${SNAP[1]}"; eval "exec ${SNAP[1]}>&-"; wait "$SNAP_PID" 2>/dev/null || true
jq -e . >/dev/null <<<"$DATA" || die "checksums output"
# A data problem is reported, never a reason to have no backup: the backup is most needed when something is wrong.
integrity_ok=true
if [ "$(jq '.integrity.reward_counter_mismatches + .integrity.negative_balances + .integrity.sequences_behind' <<<"$DATA")" != "0" ]; then
  integrity_ok=false; echo "warning: the source data breaks an invariant (see .data.integrity in the manifest); the backup was still taken" >&2
fi

jq -n --arg s "$STAMP" --argjson d "$DATA" --arg v "$srv" '{format:1, created_at:$s, server_version:$v, data:$d}' > "$WORK/manifest.json"

# prove the backup restores before keeping it
if [ -n "${VERIFY_DB_URL:-}" ]; then
  res=$("$HERE/restore_check.sh" "$WORK/public.dump" "$WORK/auth.dump" "$WORK/manifest.json" "$VERIFY_DB_URL") || die "restore check: $(jq -r .error <<<"$res" 2>/dev/null || echo failed)"
  verified=true
else
  verified=false
fi

age "${RECIPIENTS[@]}" -o "$OUT/$STAMP-public.dump.age" "$WORK/public.dump" || die "encrypt public"
age "${RECIPIENTS[@]}" -o "$OUT/$STAMP-auth.dump.age" "$WORK/auth.dump" || die "encrypt auth"
sp=$(sha256sum "$OUT/$STAMP-public.dump.age" | cut -d' ' -f1); sa=$(sha256sum "$OUT/$STAMP-auth.dump.age" | cut -d' ' -f1)
bytes=$(( $(stat -c %s "$OUT/$STAMP-public.dump.age") + $(stat -c %s "$OUT/$STAMP-auth.dump.age") ))
jq --arg sp "$sp" --arg sa "$sa" --argjson v "$verified" \
  '. + {restore_verified:$v, files:{public:{name:"\(.created_at)-public.dump.age", sha256:$sp}, auth:{name:"\(.created_at)-auth.dump.age", sha256:$sa}}}' \
  "$WORK/manifest.json" > "$OUT/$STAMP-manifest.json"
DETAIL=$(jq -c --argjson v "$verified" --argjson b "$bytes" --argjson i "$integrity_ok" '{stamp:.created_at, restore_verified:$v, integrity_ok:$i,
  tables:(.data.counts|length), rows:([.data.counts[]]|add), bytes:$b, sha256_public:.files.public.sha256}' "$OUT/$STAMP-manifest.json")
echo "backup ok: $STAMP (restore verified: $verified)"

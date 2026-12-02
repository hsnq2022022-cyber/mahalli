#!/usr/bin/env bash
# Restore a MAHALLI backup into a fresh SCRATCH database and prove it is complete and correct.
#   restore_check.sh <public.dump> <auth.dump> <manifest.json> <admin-url-of-scratch-server>
# The scratch server must be a throwaway plain Postgres (same or newer major version), never production.
# Exit 0 only when: both archives restore with no error, every table has the same row count as at backup time,
# and the fingerprints of balances, ledger, reward grants, shops, programs, branches and team are identical.
# Prints one JSON line (counts / digests only). Nothing personal is printed.
set -euo pipefail
PUB=${1:?public dump}; AUTH=${2:?auth dump}; MAN=${3:?manifest}; ADMIN=${4:?scratch server url}
HERE=$(cd "$(dirname "$0")" && pwd)
DB="mahalli_restore_check_$$"
case "$ADMIN" in *supabase.co*|*supabase.com*|*pooler*) echo '{"ok":false,"error":"refusing: scratch url looks like Supabase"}'; exit 3;; esac
url_db() { python3 -c 'import sys,urllib.parse as u; p=u.urlsplit(sys.argv[1]); print(u.urlunsplit(p._replace(path="/"+sys.argv[2])))' "$1" "$2"; }
TARGET=$(url_db "$ADMIN" "$DB")
cleanup() { psql "$ADMIN" -Xq -c "drop database if exists $DB" >/dev/null 2>&1 || true; }
trap cleanup EXIT
fail() { echo "{\"ok\":false,\"error\":\"$1\"}"; exit 1; }

psql "$ADMIN" -Xq -v ON_ERROR_STOP=1 -c "create database $DB" >/dev/null || fail "cannot create scratch database"
psql "$TARGET" -Xq -v ON_ERROR_STOP=1 -f "$HERE/restore-prereqs.sql" >/dev/null 2>&1 || fail "prerequisites"
pg_restore --exit-on-error --no-owner -d "$TARGET" "$AUTH" 2>/dev/null || fail "auth archive did not restore"
pg_restore --exit-on-error --no-owner -d "$TARGET" "$PUB" 2>/dev/null || fail "public archive did not restore"

got=$(psql "$TARGET" -XqtA -v ON_ERROR_STOP=1 -f "$HERE/checksums.sql") || fail "checksums on restored copy"
want=$(jq -c '.data' "$MAN")
if [ "$(jq -cS . <<<"$got")" != "$(jq -cS . <<<"$want")" ]; then
  diffkeys=$(jq -rn --argjson a "$got" --argjson b "$want" '[($a|keys[]) as $k | select($a[$k] != $b[$k]) | $k] | join(",")')
  fail "restored data differs from the backup snapshot: $diffkeys"
fi
bad=$(jq '.integrity.reward_counter_mismatches + .integrity.negative_balances' <<<"$got")
[ "$bad" = "0" ] || fail "integrity checks failed on the restored copy"
tables=$(jq '.counts | length' <<<"$got"); rows=$(jq '[.counts[]] | add' <<<"$got")
echo "{\"ok\":true,\"tables\":$tables,\"rows\":$rows}"

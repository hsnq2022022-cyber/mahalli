#!/usr/bin/env bash
# Restore a MAHALLI backup into a fresh SCRATCH database and prove it is complete and correct.
#   restore_check.sh <public.dump> <auth.dump> <manifest.json> <admin-url-of-scratch-server>
# The scratch server must be a throwaway plain Postgres (same major version as the source), never production.
# Exit 0 only when:
#   * both archives restore with no error (pg_restore --exit-on-error: every table, constraint, index, trigger,
#     function, policy and grant in the dump was applied);
#   * every table has the same row count as at backup time and the fingerprints of balances, ledger, reward grants,
#     shops, programs, branches and team are identical;
#   * the SCHEMA fingerprints (columns, constraints and foreign keys, indexes, triggers, functions, RLS flags and
#     policies, sequences, API grants) are identical, so a restore that silently lost one of them is caught;
#   * the integrity figures (reward counters vs grants, negative balances, sequences vs their columns) equal the source's:
#     a restore cannot make them worse, while a problem that already existed in the source does not block the backup.
# Prints one JSON line (counts / digests / names of differing parts only, never data or database error text).
set -euo pipefail
PUB=${1:?public dump}; AUTH=${2:?auth dump}; MAN=${3:?manifest}; ADMIN=${4:?scratch server url}
HERE=$(cd "$(dirname "$0")" && pwd)
DB="mahalli_restore_check_$$"
fail() { echo "{\"ok\":false,\"error\":\"$1\"}"; exit 1; }
hostport() { python3 -c 'import sys,urllib.parse as u; p=u.urlsplit(sys.argv[1]); print((p.hostname or "")+":"+str(p.port or 5432))' "$1"; }
url_db() { python3 -c 'import sys,urllib.parse as u; p=u.urlsplit(sys.argv[1]); print(u.urlunsplit(p._replace(path="/"+sys.argv[2])))' "$1" "$2"; }

# never restore into a hosted Supabase database, nor into the server that is being backed up
case "$ADMIN" in *supabase.co*|*supabase.com*|*pooler*) fail "refusing: scratch url looks like Supabase";; esac
if [ -n "${SOURCE_DB_URL:-}" ] && [ "$(hostport "$ADMIN")" = "$(hostport "$SOURCE_DB_URL")" ]; then
  fail "refusing: scratch server is the source server"
fi

TARGET=$(url_db "$ADMIN" "$DB")
cleanup() { psql "$ADMIN" -Xq -c "drop database if exists $DB" >/dev/null 2>&1 || true; }
trap cleanup EXIT

psql "$ADMIN" -Xq -v ON_ERROR_STOP=1 -c "create database $DB" >/dev/null 2>&1 || fail "cannot create scratch database"
psql "$TARGET" -Xq -v ON_ERROR_STOP=1 -f "$HERE/restore-prereqs.sql" >/dev/null 2>&1 || fail "prerequisites"
# pg_restore's own messages can quote the failing data row, so they are not shown
pg_restore --exit-on-error --no-owner -d "$TARGET" "$AUTH" >/dev/null 2>&1 || fail "auth archive did not restore"
pg_restore --exit-on-error --no-owner -d "$TARGET" "$PUB" >/dev/null 2>&1 || fail "public archive did not restore"

got=$(psql "$TARGET" -XqtA -v ON_ERROR_STOP=1 -f "$HERE/checksums.sql" 2>/dev/null | tail -1) || fail "checksums on restored copy"
jq -e . >/dev/null 2>&1 <<<"$got" || fail "checksums on restored copy"
want=$(jq -c '.data' "$MAN")
if [ "$(jq -cS . <<<"$got")" != "$(jq -cS . <<<"$want")" ]; then
  # names of the parts that differ (e.g. customers, schema.triggers, counts.public.events), never their values
  parts=$(jq -rn --argjson a "$got" --argjson b "$want" '
    [($a | paths(scalars)), ($b | paths(scalars))] | unique
    | map(select(. as $p | ($a | getpath($p)) != ($b | getpath($p))))
    | map(map(tostring) | join(".")) | join(",")')
  fail "restored data differs from the backup snapshot: ${parts:-unknown}"
fi
tables=$(jq '.counts | length' <<<"$got"); rows=$(jq '[.counts[]] | add' <<<"$got")
echo "{\"ok\":true,\"tables\":$tables,\"rows\":$rows}"

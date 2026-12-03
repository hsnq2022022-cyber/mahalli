#!/bin/bash
# Starts a DISPOSABLE local Postgres for supabase/tests/*.sh (127.0.0.1:55432, superuser pgtest, trust auth).
# Usage: .github/scripts/start-test-postgres.sh <data-dir>   (must run as a non-root user; never touches any real database)
set -euo pipefail
DIR="${1:?usage: start-test-postgres.sh <data-dir>}"
PGBIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)"
if [ -z "$PGBIN" ]; then
  sudo apt-get update -qq && sudo apt-get install -y -qq postgresql postgresql-client >/dev/null
  PGBIN="$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)"
fi
rm -rf "$DIR"
"$PGBIN/initdb" -D "$DIR" -A trust -U pgtest >/dev/null
"$PGBIN/pg_ctl" -D "$DIR" -o "-p 55432 -c listen_addresses=127.0.0.1 -c unix_socket_directories=$DIR" -l "$DIR.log" -w start >/dev/null
psql -h 127.0.0.1 -p 55432 -U pgtest -qtAc "select 'postgres ' || current_setting('server_version') || ' ready'" postgres

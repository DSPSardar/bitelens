#!/usr/bin/env bash
# Runs the RLS tests on a throwaway local Postgres cluster. Needs initdb/pg_ctl/psql
# (e.g. `brew install postgresql@17`). Does not touch any existing database.
set -euo pipefail
export LC_ALL=C # avoids a macOS Postgres startup failure with unset locales
cd "$(dirname "$0")/.."

PORT="${RLS_TEST_PORT:-55432}"
DIR="$(mktemp -d /tmp/bitelens-rls.XXXXXX)" # short path: Unix socket paths are length-limited
cleanup() { pg_ctl -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT

initdb -D "$DIR/data" -U postgres --auth=trust --locale=C --encoding=UTF8 >/dev/null
pg_ctl -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null || { cat "$DIR/log"; exit 1; }
run() { psql -X -q -v ON_ERROR_STOP=1 -h "$DIR" -p "$PORT" -U postgres -d postgres "$@"; }

run -f tests/supabase_shim.sql
for f in migrations/*.sql; do run -f "$f"; done
run -f seed.sql
run -f tests/rls_test.sql 2>&1 | sed 's/^psql:[^ ]* NOTICE:  //' | grep -E '^ok - |FAILED|ERROR|ALL RLS'

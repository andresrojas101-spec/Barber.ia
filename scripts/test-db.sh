#!/usr/bin/env bash
# Aplica las migraciones en una base de datos limpia y corre las pruebas de RLS.
# Uso: DATABASE_URL=postgres://postgres@localhost:5432/postgres ./scripts/test-db.sh
set -euo pipefail

: "${DATABASE_URL:?Define DATABASE_URL apuntando a un Postgres de pruebas}"
DB_NAME="barberia_test_$$"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

psql "$DATABASE_URL" -q -c "create database $DB_NAME"
trap 'psql "$DATABASE_URL" -q -c "drop database if exists $DB_NAME" >/dev/null' EXIT

TEST_URL="$(echo "$DATABASE_URL" | sed -E "s#/[^/?]*(\?|$)#/$DB_NAME\1#")"
run() { psql "$TEST_URL" -q -v ON_ERROR_STOP=1 "$@"; }

run -f "$ROOT/supabase/tests/auth_stub.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "→ $(basename "$f")"
  run -f "$f"
done
run -o /dev/null -f "$ROOT/supabase/tests/rls_test.sql" 2>&1 | sed -E "s/^psql:[^ ]+ NOTICE:  /  /"

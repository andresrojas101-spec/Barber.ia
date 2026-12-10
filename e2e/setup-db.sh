#!/usr/bin/env bash
# Crea (o recrea) la base de datos de las pruebas E2E: migraciones reales + datos de prueba.
# Uso: DATABASE_URL=postgres://postgres@localhost:5432/postgres ./e2e/setup-db.sh
set -euo pipefail
: "${DATABASE_URL:?Define DATABASE_URL apuntando a un Postgres de pruebas}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB_NAME="${E2E_DB_NAME:-barberia_e2e}"
TEST_URL="$(echo "$DATABASE_URL" | sed -E "s#/[^/?]*(\?|$)#/$DB_NAME\1#")"

psql "$DATABASE_URL" -q -c "drop database if exists $DB_NAME with (force)" -c "create database $DB_NAME"
run() { psql "$TEST_URL" -q -v ON_ERROR_STOP=1 "$@"; }
run -f "$ROOT/supabase/tests/auth_stub.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do run -f "$f"; done
run -o /dev/null -f "$ROOT/e2e/seed.sql"
echo "$TEST_URL"

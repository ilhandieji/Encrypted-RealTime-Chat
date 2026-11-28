#!/usr/bin/env bash
# Creates the Relay role and database on the PostgreSQL installed on THIS machine
# (postgresql-18.service, port 5432) — the alternative to the Docker container.
# Reuses the local dev credentials from infrastructure/.env. Safe to run twice.
#
#   bash infrastructure/host-postgres-init.sh     (asks for your sudo password)
set -euo pipefail
cd "$(dirname "$0")"

if [[ ! -f .env ]]; then
  echo "infrastructure/.env not found — copy .env.example to .env first" >&2
  exit 1
fi
# shellcheck disable=SC1090
source <(grep -E '^(POSTGRES_USER|POSTGRES_PASSWORD|POSTGRES_DB)=' .env)

# CREATEDB is required by `prisma migrate dev`, which creates a temporary shadow database.
sudo -u postgres psql -v ON_ERROR_STOP=1 \
  -v user="$POSTGRES_USER" -v pw="$POSTGRES_PASSWORD" -v db="$POSTGRES_DB" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN CREATEDB PASSWORD %L', :'user', :'pw')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'user') \gexec
SELECT format('CREATE DATABASE %I OWNER %I', :'db', :'user')
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'db') \gexec
SQL

echo "Host PostgreSQL: role '$POSTGRES_USER' and database '$POSTGRES_DB' are ready on 127.0.0.1:5432"

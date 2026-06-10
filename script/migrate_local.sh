#!/usr/bin/env bash
# Run Flyway migrations against the local database.
# Reads DATABASE_URL from .env.local in the repo root.
# Usage: ./script/migrate_local.sh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="$REPO_ROOT/.env.local"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Error: $ENV_FILE not found" >&2
  exit 1
fi

DATABASE_URL=$(grep '^DATABASE_URL=' "$ENV_FILE" | cut -d '=' -f2-)

if [[ -z "$DATABASE_URL" ]]; then
  echo "Error: DATABASE_URL not set in $ENV_FILE" >&2
  exit 1
fi

# Parse postgres[ql]://user:password@host[:port]/database into Flyway args
STRIPPED=$(echo "$DATABASE_URL" | sed 's|^postgresql://||' | sed 's|^postgres://||')
DB_USER=$(echo "$STRIPPED" | sed 's|:.*||')
DB_PASS=$(echo "$STRIPPED" | sed 's|[^:]*:||' | sed 's|@.*||')
DB_HOST=$(echo "$STRIPPED" | sed 's|.*@||' | sed 's|/.*||')
DB_NAME=$(echo "$STRIPPED" | sed 's|.*/||' | sed 's|?.*||')

flyway \
  -url="jdbc:postgresql://${DB_HOST}/${DB_NAME}" \
  -user="$DB_USER" \
  -password="$DB_PASS" \
  -locations="filesystem:${REPO_ROOT}/lib/db/migrations" \
  -defaultSchema=core \
  migrate

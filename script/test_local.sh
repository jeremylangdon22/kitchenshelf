#!/usr/bin/env bash
# Run all tests: unit tests (ingest, inbound-email) + integration tests against the local database.
# Reads DATABASE_URL from .env.local in the repo root.
# Usage: ./script/test_local.sh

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

# Unit tests — add packages here as they become active in the workspace
pnpm --filter @gourmise/app test
pnpm --filter @gourmise/ingest test
pnpm --filter @gourmise/inbound-email test
pnpm --filter @gourmise/ui test
pnpm --filter @gourmise/api test
DATABASE_URL="$DATABASE_URL" pnpm --filter @gourmise/integration test "$@"

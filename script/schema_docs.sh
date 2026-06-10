#!/usr/bin/env bash
# Generate SchemaSpy HTML docs for the local database.
# Output: doc/schema/core/index.html, doc/schema/public/index.html (not committed — see .gitignore)
# Usage: ./script/schema_docs.sh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
OUTPUT_DIR="$REPO_ROOT/doc/schema"

mkdir -p "$OUTPUT_DIR"

echo "Generating schema docs..."

docker run --rm \
  -v "$OUTPUT_DIR:/output" \
  schemaspy/schemaspy:latest \
  -t pgsql \
  -host host.docker.internal \
  -port 5432 \
  -db gourmise_local \
  -u postgres \
  -p postgres \
  -schemas core,public

echo "Done: open doc/schema/core/index.html"

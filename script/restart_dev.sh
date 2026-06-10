#!/bin/bash
set -e

pkill -f "next dev" 2>/dev/null || true
pkill -f "ts-node-dev" 2>/dev/null || true

echo "Stopped dev servers. Starting..."
cd "$(dirname "$0")/.."
pnpm dev

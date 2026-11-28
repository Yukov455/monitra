#!/usr/bin/env bash
# Monitra docker compose wrapper (prod: legacy CPU overlay).
set -euo pipefail
ROOT="${MONITRA_ROOT:-/opt/twportainer/monitra}"
cd "$ROOT"
if [ -f .env ] && [ ! .env -ef deploy/.env ] 2>/dev/null; then
  cp -f .env deploy/.env
fi
exec docker compose --env-file .env \
  -f deploy/docker-compose.yml \
  -f deploy/docker-compose.legacy.yml \
  "$@"

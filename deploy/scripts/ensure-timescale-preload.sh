#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
COMPOSE=(docker compose -f deploy/docker-compose.yml -f deploy/docker-compose.legacy.yml)
"${COMPOSE[@]}" exec -T postgres sh -c '
  if grep -q "shared_preload_libraries.*timescaledb" /var/lib/postgresql/data/postgresql.conf 2>/dev/null; then
    echo "timescaledb preload OK"
    exit 0
  fi
  echo "shared_preload_libraries = '\''timescaledb'\''" >> /var/lib/postgresql/data/postgresql.conf
'
"${COMPOSE[@]}" restart postgres
sleep 12

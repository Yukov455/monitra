#!/usr/bin/env bash
# Daily PostgreSQL backup for Monitra (run from repo root or cron).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

ENV_FILE="${ENV_FILE:-.env}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/monitra}"
RETAIN_DAYS="${RETAIN_DAYS:-14}"

if [ -f "$ENV_FILE" ]; then
  # shellcheck disable=SC1090
  set -a
  source "$ENV_FILE"
  set +a
fi

POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-monitra}"
mkdir -p "$BACKUP_DIR"

STAMP="$(date -u +%Y%m%dT%H%MZ)"
OUT="$BACKUP_DIR/monitra-${STAMP}.sql.gz"

COMPOSE=(docker compose -f deploy/docker-compose.yml)
if [ -f deploy/docker-compose.legacy.yml ] && [ "${MONITRA_LEGACY:-1}" = "1" ]; then
  COMPOSE+=(-f deploy/docker-compose.legacy.yml)
fi

echo "==> Backing up Postgres to $OUT"
"${COMPOSE[@]}" exec -T postgres \
  env PGPASSWORD="$POSTGRES_PASSWORD" \
  pg_dump -U monitra -d monitra --no-owner --format=plain \
  | gzip -9 >"$OUT"

echo "==> Pruning backups older than ${RETAIN_DAYS} days"
find "$BACKUP_DIR" -name 'monitra-*.sql.gz' -mtime +"$RETAIN_DAYS" -delete 2>/dev/null || true

echo "==> Done: $(du -h "$OUT" | awk '{print $1}')"

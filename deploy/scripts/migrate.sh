#!/bin/sh
set -e

echo "==> PostgreSQL migrations"
psql -v ON_ERROR_STOP=1 <<'EOSQL'
CREATE TABLE IF NOT EXISTS schema_migrations (
    filename TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
EOSQL

for f in /migrations/postgres/*.sql; do
  base=$(basename "$f")
  applied=$(psql -tAc "SELECT 1 FROM schema_migrations WHERE filename = '$base'" 2>/dev/null || true)
  if [ "$applied" = "1" ]; then
    echo "Skipping $f (already applied)"
    continue
  fi
  echo "Applying $f"
  psql -v ON_ERROR_STOP=1 -f "$f"
  psql -v ON_ERROR_STOP=1 -c "INSERT INTO schema_migrations (filename) VALUES ('$base')"
done

echo "==> Migrations complete"

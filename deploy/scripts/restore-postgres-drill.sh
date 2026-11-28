#!/usr/bin/env bash
# Restore drill: verify latest backup can be read (does not overwrite live DB).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/monitra}"

LATEST="$(ls -t "$BACKUP_DIR"/monitra-*.sql.gz 2>/dev/null | head -1 || true)"
if [ -z "$LATEST" ]; then
  echo "No backup found in $BACKUP_DIR" >&2
  exit 1
fi

echo "==> Verifying $LATEST"
gunzip -c "$LATEST" | head -n 30
echo "..."
gunzip -c "$LATEST" | tail -n 5
echo "==> Backup readable ($(du -h "$LATEST" | awk '{print $1}'))"

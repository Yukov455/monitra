#!/usr/bin/env sh
# Ensure Keycloak access tokens include aud=<KEYCLOAK_CLIENT_ID> (SEC-005).
# Idempotent wrapper around keycloak-post-config.sh audience section.
#
# Usage (from repo root, Keycloak container running):
#   bash deploy/scripts/ensure-keycloak-audience.sh
#
# Or exec into Keycloak and run kcadm steps from docs/runbooks/keycloak-audience.md
set -eu

ROOT="$(CDPATH= cd -- "$(dirname "$0")/../.." && pwd)"
SCRIPT="$ROOT/deploy/scripts/keycloak-post-config.sh"

export KEYCLOAK_URL="${KEYCLOAK_URL:-http://keycloak:8080/auth}"
export KEYCLOAK_REALM="${KEYCLOAK_REALM:-monitra}"
export KEYCLOAK_CLIENT_ID="${KEYCLOAK_CLIENT_ID:-monitra-api}"

if [ ! -f "$SCRIPT" ]; then
  echo "Missing $SCRIPT" >&2
  exit 1
fi

echo "Applying Keycloak post-config (includes audience mapper) ..."
echo "See docs/runbooks/keycloak-audience.md for prod verification."

if command -v docker >/dev/null 2>&1; then
  # Prefer running inside the keycloak service where kcadm exists.
  if docker compose -f "$ROOT/deploy/docker-compose.yml" ps keycloak 2>/dev/null | grep -q Up; then
    docker compose -f "$ROOT/deploy/docker-compose.yml" exec -T keycloak \
      env KEYCLOAK_URL="$KEYCLOAK_URL" \
          KEYCLOAK_REALM="$KEYCLOAK_REALM" \
          KEYCLOAK_CLIENT_ID="$KEYCLOAK_CLIENT_ID" \
          KEYCLOAK_ADMIN="${KEYCLOAK_ADMIN:-}" \
          KEYCLOAK_ADMIN_PASSWORD="${KEYCLOAK_ADMIN_PASSWORD:-}" \
      bash -s < "$SCRIPT"
    exit 0
  fi
fi

echo "Keycloak container not detected; run manually:" >&2
echo "  docker compose -f deploy/docker-compose.yml exec -T keycloak bash -s < deploy/scripts/keycloak-post-config.sh" >&2
echo "Docs: docs/runbooks/keycloak-audience.md" >&2
exit 2

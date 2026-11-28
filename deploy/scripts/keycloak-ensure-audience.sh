#!/usr/bin/env sh
# Canonical alias for ensure-keycloak-audience.sh (launch-readiness naming).
# Ensures Keycloak access tokens include aud=<KEYCLOAK_CLIENT_ID>.
set -eu
ROOT="$(CDPATH= cd -- "$(dirname "$0")/../.." && pwd)"
exec bash "$ROOT/deploy/scripts/ensure-keycloak-audience.sh" "$@"

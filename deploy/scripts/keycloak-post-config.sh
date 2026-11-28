#!/usr/bin/env sh
# Runs once after Keycloak starts: OIDC client redirect URIs + optional SMTP.
set -eu

KEYCLOAK_URL="${KEYCLOAK_URL:-http://keycloak:8080/auth}"
KEYCLOAK_REALM="${KEYCLOAK_REALM:-monitra}"
KEYCLOAK_ADMIN="${KEYCLOAK_ADMIN:-admin}"
KEYCLOAK_ADMIN_PASSWORD="${KEYCLOAK_ADMIN_PASSWORD:-admin}"
KC_WEB_CLIENT_ID="${KC_WEB_CLIENT_ID:-monitra-web}"

# Comma-separated list; applied to monitra-web on every deploy (idempotent).
KC_REDIRECT_URIS="${KC_REDIRECT_URIS:-http://localhost/*,http://localhost:5173/*,http://127.0.0.1/*,http://127.0.0.1:5173/*}"
KC_WEB_ORIGINS="${KC_WEB_ORIGINS:-http://localhost,http://localhost:5173}"

echo "Waiting for Keycloak at ${KEYCLOAK_URL} (slow CPUs: up to ~20 min) ..."
ready=0
for _ in $(seq 1 400); do
  if curl -fsS "${KEYCLOAK_URL}/realms/master" >/dev/null 2>&1; then
    ready=1
    break
  fi
  if wget -qO- "${KEYCLOAK_URL}/realms/master" >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 3
done
if [ "$ready" != "1" ]; then
  echo "Keycloak did not become ready in time." >&2
  exit 1
fi

echo "Logging in to Keycloak admin CLI ..."
/opt/keycloak/bin/kcadm.sh config credentials \
  --server "${KEYCLOAK_URL}" \
  --realm master \
  --user "${KEYCLOAK_ADMIN}" \
  --password "${KEYCLOAK_ADMIN_PASSWORD}"

# Build JSON arrays for kcadm from comma-separated env.
redirect_json=$(printf '%s' "$KC_REDIRECT_URIS" | awk -F, '
  BEGIN { printf "[" }
  {
    for (i = 1; i <= NF; i++) {
      gsub(/^[ \t]+|[ \t]+$/, "", $i)
      if ($i == "") continue
      if (n++) printf ","
      printf "\"%s\"", $i
    }
  }
  END { printf "]" }
')
origins_json=$(printf '%s' "$KC_WEB_ORIGINS" | awk -F, '
  BEGIN { printf "[" }
  {
    for (i = 1; i <= NF; i++) {
      gsub(/^[ \t]+|[ \t]+$/, "", $i)
      if ($i == "") continue
      if (n++) printf ","
      printf "\"%s\"", $i
    }
  }
  END { printf "]" }
')

client_id=$(
  /opt/keycloak/bin/kcadm.sh get clients -r "${KEYCLOAK_REALM}" -q "clientId=${KC_WEB_CLIENT_ID}" --fields id 2>/dev/null \
    | sed -n 's/.*"id"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' \
    | head -1
)
if [ -z "${client_id}" ]; then
  echo "Client ${KC_WEB_CLIENT_ID} not found in realm ${KEYCLOAK_REALM}; skipping redirect URI update." >&2
else
  echo "Updating ${KC_WEB_CLIENT_ID} redirectUris and webOrigins ..."
  /opt/keycloak/bin/kcadm.sh update "clients/${client_id}" -r "${KEYCLOAK_REALM}" \
    -s "redirectUris=${redirect_json}" \
    -s "webOrigins=${origins_json}" \
    -s "rootUrl=${APP_PUBLIC_URL:-http://localhost}" \
    -s 'baseUrl=/'
  echo "OIDC client ${KC_WEB_CLIENT_ID} updated."
fi

# Ensure access tokens include aud=<KEYCLOAK_CLIENT_ID> for API JWT verification (SEC-005).
KC_API_CLIENT_ID="${KEYCLOAK_CLIENT_ID:-monitra-api}"
api_client_uuid=$(
  /opt/keycloak/bin/kcadm.sh get clients -r "${KEYCLOAK_REALM}" -q "clientId=${KC_API_CLIENT_ID}" --fields id 2>/dev/null \
    | sed -n 's/.*"id"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' \
    | head -1
)
if [ -n "${api_client_uuid}" ]; then
  mapper_exists=$(
    /opt/keycloak/bin/kcadm.sh get "clients/${api_client_uuid}/protocol-mappers/models" -r "${KEYCLOAK_REALM}" 2>/dev/null \
      | grep -c '"name"[[:space:]]*:[[:space:]]*"audience-monitra-api"' || true
  )
  if [ "${mapper_exists}" = "0" ]; then
    echo "Adding audience mapper for ${KC_API_CLIENT_ID} ..."
    /opt/keycloak/bin/kcadm.sh create "clients/${api_client_uuid}/protocol-mappers/models" -r "${KEYCLOAK_REALM}" \
      -s name=audience-monitra-api \
      -s protocol=openid-connect \
      -s protocolMapper=oidc-audience-mapper \
      -s 'config."included.client.audience"='"${KC_API_CLIENT_ID}" \
      -s 'config."id.token.claim"=false' \
      -s 'config."access.token.claim"=true' || echo "WARN: audience mapper create failed" >&2
  else
    echo "Audience mapper for ${KC_API_CLIENT_ID} already present."
  fi
else
  echo "Client ${KC_API_CLIENT_ID} not found; skipping audience mapper." >&2
fi

echo "Updating realm ${KEYCLOAK_REALM} proxy/SSL settings ..."
KC_SSL_REQUIRED="${KC_SSL_REQUIRED:-external}"
/opt/keycloak/bin/kcadm.sh update "realms/${KEYCLOAK_REALM}" \
  -s "sslRequired=${KC_SSL_REQUIRED}" \
  -s 'verifyEmail=false' \
  -s 'registrationAllowed=true'

if [ "${KC_SMTP_HOST:-}" != "" ]; then
  echo "Configuring realm ${KEYCLOAK_REALM} SMTP settings ..."
  /opt/keycloak/bin/kcadm.sh update "realms/${KEYCLOAK_REALM}" \
    -s "smtpServer.host=${KC_SMTP_HOST}" \
    -s "smtpServer.port=${KC_SMTP_PORT:-465}" \
    -s "smtpServer.from=${KC_SMTP_FROM:-noreply@localhost}" \
    -s "smtpServer.user=${KC_SMTP_USER:-}" \
    -s "smtpServer.password=${KC_SMTP_PASSWORD:-}" \
    -s "smtpServer.ssl=${KC_SMTP_SSL:-true}" \
    -s "smtpServer.starttls=${KC_SMTP_STARTTLS:-false}"
  echo "Keycloak realm SMTP configured."
else
  echo "KC_SMTP_HOST is empty; skipping SMTP."
fi

echo "Keycloak post-config finished."

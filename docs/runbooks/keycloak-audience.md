# Keycloak audience mapper

API JWT verification requires `aud` == `KEYCLOAK_CLIENT_ID` (default `monitra-api`).
Fresh realm imports already include mapper `audience-monitra-api` in
`deploy/keycloak/realm-monitra.json`. **Existing production realms** must apply
the mapper once.

## Apply on a running Keycloak (recommended)

From a host that can reach Keycloak admin (LAN / bastion), with compose stack up:

```bash
# Defaults match deploy/env.example — never commit admin credentials
export KEYCLOAK_URL="${KEYCLOAK_URL:-https://monitra.example.com/auth}"
export KEYCLOAK_ADMIN="${KEYCLOAK_ADMIN:?set admin user}"
export KEYCLOAK_ADMIN_PASSWORD="${KEYCLOAK_ADMIN_PASSWORD:?set admin password}"
export KEYCLOAK_REALM="${KEYCLOAK_REALM:-monitra}"
export KEYCLOAK_CLIENT_ID="${KEYCLOAK_CLIENT_ID:-monitra-api}"

# Preferred wrapper (idempotent; runs keycloak-post-config inside the container when up)
bash deploy/scripts/keycloak-ensure-audience.sh
# Equivalent: bash deploy/scripts/ensure-keycloak-audience.sh
```

Break-glass (kcadm inside the keycloak container):

```bash
docker compose -f deploy/docker-compose.yml exec -T keycloak \
  env KEYCLOAK_REALM="$KEYCLOAK_REALM" KEYCLOAK_CLIENT_ID="$KEYCLOAK_CLIENT_ID" \
  bash -s < deploy/scripts/keycloak-post-config.sh
```

The script is idempotent: it creates `audience-monitra-api` only when missing.

## Manual kcadm (break-glass)

```bash
/opt/keycloak/bin/kcadm.sh config credentials \
  --server http://localhost:8080 --realm master \
  --user "$KEYCLOAK_ADMIN" --password "$KEYCLOAK_ADMIN_PASSWORD"

CID=$(/opt/keycloak/bin/kcadm.sh get clients -r monitra -q clientId=monitra-api --fields id \
  | sed -n 's/.*"id"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -1)

/opt/keycloak/bin/kcadm.sh create "clients/${CID}/protocol-mappers/models" -r monitra \
  -s name=audience-monitra-api \
  -s protocol=openid-connect \
  -s protocolMapper=oidc-audience-mapper \
  -s 'config."included.client.audience"=monitra-api' \
  -s 'config."id.token.claim"=false' \
  -s 'config."access.token.claim"=true'
```

## Verify

1. Obtain an access token (password grant or auth code).
2. Decode payload — `aud` must contain `monitra-api` (string or array).
3. `GET /api/v1/...` with `Authorization: Bearer …` must succeed; tokens without `aud` return 401.

**Do not rotate realm secrets or delete clients as part of this step.**

# ADR 0002: Keycloak OIDC authentication

- **Status:** Accepted (with known tech debt)
- **Date:** 2026-08-09

## Context

Monitra authenticates users via Keycloak (realm `monitra`). The API validates JWTs issued by Keycloak; the web UI and API login endpoints obtain tokens from the OIDC token endpoint.

Today, browser login uses the Resource Owner Password Credentials grant (`grant_type=password`) via `POST /api/v1/auth/login` (`api/app/routers/auth.py`), which proxies credentials to Keycloak. That simplifies a custom email/password form but is discouraged by OAuth 2.1 / modern OIDC guidance.

## Decision

1. **Identity provider:** Keycloak remains the OIDC IdP for users and service tokens.
2. **API authorization:** Bearer access tokens (JWT) validated by the API against Keycloak JWKS / issuer settings.
3. **Current UX:** Password grant (ROPC) through the API is accepted as **temporary tech debt** for the custom login/register screens.
4. **Target state:** Migrate the web app to **Authorization Code + PKCE** (Keycloak-hosted or SPA redirect), and remove password grant from the public client when feasible. Refresh tokens remain via the token endpoint.

## Consequences

- Security reviews must treat ROPC as elevated risk (credential handling in our API/process).
- New clients (mobile, CLI) should prefer PKCE or device flows rather than expanding password grant usage.
- Demo credentials in docs are for local/staging only; production must use strong secrets and restricted Keycloak clients.

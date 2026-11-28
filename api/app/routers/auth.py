from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import CurrentUser, get_current_user, is_platform_admin
from app.config import settings
from app.keycloak_admin import register_keycloak_user
from app.metrics import record_auth_login
from app.schemas import (
    LoginIn,
    OidcConfigOut,
    PasskeyStatusOut,
    RefreshIn,
    RegisterIn,
    RegisterOut,
    TokenOut,
    UserOut,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/oidc", response_model=OidcConfigOut)
async def oidc_config():
    """Authorization Code + PKCE discovery for the SPA (ADR 0002 / 0004)."""
    public = (settings.keycloak_public_url or settings.keycloak_url).rstrip("/")
    realm = settings.keycloak_realm
    base = f"{public}/realms/{realm}/protocol/openid-connect"
    return OidcConfigOut(
        issuer=f"{public}/realms/{realm}",
        authorization_endpoint=f"{base}/auth",
        token_endpoint=f"{base}/token",
        client_id=settings.keycloak_web_client_id,
        ropc_available=True,
    )


@router.get("/passkeys/status", response_model=PasskeyStatusOut)
async def passkeys_status(current: Annotated[CurrentUser, Depends(get_current_user)]):
    """Keycloak account console is the WebAuthn enroll UI in v1 — no secrets returned."""
    public = (settings.keycloak_public_url or settings.keycloak_url).rstrip("/")
    account = f"{public}/realms/{settings.keycloak_realm}/account/#/security/signingin"
    amr = current.claims.get("amr") or []
    configured = "webauthn" in amr or "mfa" in amr or "otp" in amr
    return PasskeyStatusOut(configured=bool(configured), account_url=account)


@router.get("/me", response_model=UserOut)
async def me(current: Annotated[CurrentUser, Depends(get_current_user)]):
    u = current.user
    return UserOut(
        id=u.id,
        email=u.email,
        display_name=u.display_name,
        avatar_url=u.avatar_url,
        is_platform_admin=is_platform_admin(u, current.claims),
    )


@router.post("/register", response_model=RegisterOut)
async def register(body: RegisterIn):
    email = body.email.strip().lower()
    await register_keycloak_user(
        email=email,
        password=body.password,
        first_name=body.first_name.strip(),
        last_name=body.last_name.strip(),
    )
    return RegisterOut()


@router.post("/login", response_model=TokenOut)
async def login(body: LoginIn):
    email = body.email.strip().lower()
    try:
        token = await _keycloak_token(
            {
                "grant_type": "password",
                "username": email,
                "password": body.password,
            },
            auth_error="Неверный email или пароль",
        )
        record_auth_login(success=True)
        return token
    except HTTPException as exc:
        if exc.status_code == status.HTTP_401_UNAUTHORIZED:
            record_auth_login(success=False)
        raise


async def _keycloak_token(data: dict, *, auth_error: str = "Session expired") -> TokenOut:
    token_url = (
        f"{settings.keycloak_url}/realms/{settings.keycloak_realm}" "/protocol/openid-connect/token"
    )
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.post(
            token_url,
            data={
                **data,
                "client_id": settings.keycloak_client_id,
                "client_secret": settings.keycloak_api_client_secret,
            },
        )
    if resp.status_code != 200:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, auth_error)
    payload = resp.json()
    return TokenOut(
        access_token=payload["access_token"],
        refresh_token=payload.get("refresh_token"),
        expires_in=int(payload.get("expires_in", 300)),
        token_type=payload.get("token_type", "Bearer"),
    )


@router.post("/refresh", response_model=TokenOut)
async def refresh_session(body: RefreshIn):
    return await _keycloak_token(
        {"grant_type": "refresh_token", "refresh_token": body.refresh_token}
    )

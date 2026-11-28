import logging
import time
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.models import Organization, OrgMember, OrgRole, Subscription, User
from app.plans import PlanId, limits_for
from app.rls import set_org_rls_context

logger = logging.getLogger(__name__)


def _realm_roles(claims: dict) -> list[str]:
    access = claims.get("realm_access") or {}
    return list(access.get("roles") or [])


def is_platform_admin(user: User, claims: dict) -> bool:
    if getattr(user, "is_platform_admin", False):
        return True
    admin_emails = [e.strip().lower() for e in settings.admin_emails.split(",") if e.strip()]
    if user.email.lower() in admin_emails:
        return True
    return "monitra-admin" in _realm_roles(claims)


bearer = HTTPBearer(auto_error=False)

_jwks_cache: dict | None = None
_jwks_fetched_at: float = 0
JWKS_TTL = 3600


def _allow_hs256() -> bool:
    """HS256 only for explicit demo env — never in production/staging/dev with Keycloak."""
    return settings.env.strip().lower() == "demo"


def jwt_decode_options() -> dict:
    return {
        "verify_aud": True,
        "verify_iss": settings.env == "production",
    }


def jwt_algorithms() -> list[str]:
    if _allow_hs256():
        return ["RS256", "HS256"]
    return ["RS256"]


async def fetch_jwks(*, force: bool = False) -> dict:
    global _jwks_cache, _jwks_fetched_at
    if not force and _jwks_cache and time.time() - _jwks_fetched_at < JWKS_TTL:
        return _jwks_cache
    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.get(settings.jwks_url)
        resp.raise_for_status()
        _jwks_cache = resp.json()
        _jwks_fetched_at = time.time()
        return _jwks_cache


def invalidate_jwks_cache() -> None:
    global _jwks_cache, _jwks_fetched_at
    _jwks_cache = None
    _jwks_fetched_at = 0


def get_signing_key(token: str, jwks: dict) -> dict:
    headers = jwt.get_unverified_header(token)
    kid = headers.get("kid")
    for key in jwks.get("keys", []):
        if key.get("kid") == kid:
            return key
    if jwks.get("keys"):
        return jwks["keys"][0]
    raise JWTError("No signing key")


async def verify_token(token: str) -> dict:
    last_err: JWTError | None = None
    for attempt in range(2):
        jwks = await fetch_jwks(force=attempt > 0)
        key = get_signing_key(token, jwks)
        try:
            return jwt.decode(
                token,
                key,
                algorithms=jwt_algorithms(),
                audience=settings.keycloak_client_id,
                options=jwt_decode_options(),
                issuer=settings.issuer if settings.env == "production" else None,
            )
        except JWTError as e:
            last_err = e
            if attempt == 0 and "Signature verification failed" in str(e):
                invalidate_jwks_cache()
                continue
            raise
    raise last_err or JWTError("Invalid token")


async def get_or_create_user(db: AsyncSession, claims: dict) -> User:
    sub = claims.get("sub")
    if not sub:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token")
    email = claims.get("email") or claims.get("preferred_username") or f"{sub}@unknown"
    name = claims.get("name") or claims.get("preferred_username")

    result = await db.execute(select(User).where(User.keycloak_id == sub))
    user = result.scalar_one_or_none()
    if user:
        return user

    result = await db.execute(select(User).where(func.lower(User.email) == email.lower()))
    user = result.scalar_one_or_none()
    if user:
        user.keycloak_id = sub
        if name and not user.display_name:
            user.display_name = name
        await db.commit()
        await db.refresh(user)
        return user

    user = User(keycloak_id=sub, email=email, display_name=name)
    db.add(user)
    await db.flush()

    org = Organization(
        name=f"{name or 'My'} Workspace",
        slug=f"org-{str(user.id)[:8]}",
        plan=PlanId.starter.value,
    )
    db.add(org)
    await db.flush()
    db.add(OrgMember(org_id=org.id, user_id=user.id, role=OrgRole.owner))
    starter_limits = limits_for(PlanId.starter)
    db.add(
        Subscription(
            org_id=org.id,
            plan=PlanId.starter.value,
            checks_limit=starter_limits.max_checks,
            agents_limit=starter_limits.max_agents,
            status="active",
        )
    )
    await db.commit()
    await db.refresh(user)
    return user


class CurrentUser:
    def __init__(self, user: User, claims: dict):
        self.user = user
        self.claims = claims


async def get_current_user(
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> CurrentUser:
    if not creds:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    try:
        claims = await verify_token(creds.credentials)
    except (JWTError, httpx.HTTPError) as e:
        logger.info("JWT verification failed: %s", e)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token") from e
    user = await get_or_create_user(db, claims)
    return CurrentUser(user, claims)


async def get_optional_user(
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> CurrentUser | None:
    if not creds:
        return None
    try:
        claims = await verify_token(creds.credentials)
        user = await get_or_create_user(db, claims)
        return CurrentUser(user, claims)
    except Exception:
        return None


async def get_user_org(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> tuple[Organization, OrgMember]:
    result = await db.execute(
        select(OrgMember, Organization)
        .join(Organization, Organization.id == OrgMember.org_id)
        .where(OrgMember.user_id == current.user.id, OrgMember.org_id == org_id)
    )
    row = result.first()
    if not row:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not a member of this organization")
    member, org = row
    # Bind tenant for Postgres RLS policies (app.current_org_id).
    await set_org_rls_context(db, org.id)
    return org, member


async def require_platform_admin(
    current: Annotated[CurrentUser, Depends(get_current_user)],
) -> CurrentUser:
    if not is_platform_admin(current.user, current.claims):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin access required")
    return current

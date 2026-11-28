"""API key verification (bcrypt for new keys, SHA256 legacy)."""

from __future__ import annotations

import hashlib
import secrets
from datetime import UTC, datetime

import bcrypt
from fastapi import HTTPException, Security, status
from fastapi.security import APIKeyHeader
from sqlalchemy import select

from app.database import async_session
from app.models import ApiKey, OrgMember, User

KEY_PREFIX = "mnt_"
api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)


def hash_api_key(raw: str) -> str:
    return bcrypt.hashpw(raw.encode(), bcrypt.gensalt()).decode()


def verify_api_key(raw: str, stored_hash: str) -> bool:
    if stored_hash.startswith("$2"):
        return bcrypt.checkpw(raw.encode(), stored_hash.encode())
    return hashlib.sha256(raw.encode()).hexdigest() == stored_hash


def generate_api_key() -> tuple[str, str, str]:
    secret = secrets.token_urlsafe(32)
    full = f"{KEY_PREFIX}{secret}"
    prefix = full[:12]
    return full, prefix, hash_api_key(full)


async def authenticate_api_key(raw_key: str | None) -> tuple[User, OrgMember] | None:
    if not raw_key or not raw_key.startswith(KEY_PREFIX):
        return None
    async with async_session() as db:
        prefix = raw_key[:12]
        result = await db.execute(
            select(ApiKey).where(
                ApiKey.key_prefix == prefix,
                ApiKey.revoked_at.is_(None),
            )
        )
        row = result.scalar_one_or_none()
        if not row:
            return None
        if row.expires_at and row.expires_at.replace(tzinfo=UTC) < datetime.now(UTC):
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "API key expired")
        if not verify_api_key(raw_key, row.key_hash):
            return None
        row.last_used_at = datetime.now(UTC)
        member_result = await db.execute(
            select(OrgMember, User)
            .join(User, User.id == OrgMember.user_id)
            .where(OrgMember.org_id == row.org_id)
            .order_by(OrgMember.created_at)
            .limit(1)
        )
        pair = member_result.first()
        if not pair:
            return None
        member, user = pair
        await db.commit()
        return user, member
    return None


async def optional_api_key_user(
    api_key: str | None = Security(api_key_header),
) -> tuple[User, OrgMember] | None:
    return await authenticate_api_key(api_key)

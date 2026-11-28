"""Temporary agent install bundles (token shown via install link)."""

import json
import secrets
from uuid import UUID

from app.config import settings

try:
    import redis.asyncio as aioredis
except ImportError:
    aioredis = None

_client = None
INSTALL_TTL = 86400  # 24 hours


async def _redis():
    global _client
    if aioredis is None:
        return None
    if _client is None:
        _client = aioredis.from_url(settings.redis_url, decode_responses=True)
    return _client


def install_key() -> str:
    return secrets.token_urlsafe(18)


def install_redis_key(org_id: UUID, key: str) -> str:
    return f"monitra:agent:install:{org_id}:{key}"


async def save_install_bundle(
    org_id: UUID,
    key: str,
    *,
    token: str,
    hostname: str | None = None,
    check_id: UUID | None = None,
) -> None:
    client = await _redis()
    if client is None:
        return
    payload = {
        "token": token,
        "hostname": hostname or "",
        "server_url": settings.app_public_url.rstrip("/"),
    }
    if check_id:
        payload["check_id"] = str(check_id)
    await client.set(install_redis_key(org_id, key), json.dumps(payload), ex=INSTALL_TTL)


async def get_install_bundle(org_id: UUID, key: str) -> dict | None:
    client = await _redis()
    if client is None:
        return None
    raw = await client.get(install_redis_key(org_id, key))
    if not raw:
        return None
    return json.loads(raw)


async def consume_install_bundle(org_id: UUID, key: str) -> dict | None:
    """Return install bundle and delete it (one-time install link)."""
    client = await _redis()
    if client is None:
        return None
    rkey = install_redis_key(org_id, key)
    raw = await client.get(rkey)
    if not raw:
        return None
    await client.delete(rkey)
    return json.loads(raw)

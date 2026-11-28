"""Live agent telemetry in Redis (not persisted to TimescaleDB)."""

import json
from uuid import UUID

from app.config import settings

try:
    import redis.asyncio as aioredis
except ImportError:
    aioredis = None

_client = None
TELEMETRY_TTL = 120
HOSTS_TTL = 86400


async def _redis():
    global _client
    if aioredis is None:
        return None
    if _client is None:
        _client = aioredis.from_url(settings.redis_url, decode_responses=True)
    return _client


def telemetry_key(org_id: UUID, host: str) -> str:
    return f"monitra:telemetry:{org_id}:{host}"


def hosts_key(org_id: UUID) -> str:
    return f"monitra:telemetry:hosts:{org_id}"


async def get_telemetry(org_id: UUID, host: str) -> dict | None:
    client = await _redis()
    if client is None:
        return None
    raw = await client.get(telemetry_key(org_id, host))
    if raw:
        return json.loads(raw)
    return None


async def get_telemetry_any(org_id: UUID, hosts: list[str]) -> dict | None:
    for host in hosts:
        snap = await get_telemetry(org_id, host)
        if snap:
            return snap
    return None


async def list_telemetry_hosts(org_id: UUID) -> list[str]:
    client = await _redis()
    if client is None:
        return []
    members = await client.smembers(hosts_key(org_id))
    return sorted(members)


async def set_telemetry(org_id: UUID, host: str, payload: dict) -> None:
    """Used by tests; production writes via ingest."""
    client = await _redis()
    if client is None:
        return
    await client.set(telemetry_key(org_id, host), json.dumps(payload), ex=TELEMETRY_TTL)
    await client.sadd(hosts_key(org_id), host)
    await client.expire(hosts_key(org_id), HOSTS_TTL)

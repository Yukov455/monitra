from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import AgentToken, Check, CheckType
from app.permissions import require_permission
from app.schemas import LogHostOut, TelemetryHostOut, TelemetrySnapshot
from app.telemetry_store import get_telemetry_any, list_telemetry_hosts
from app.timescale import list_log_hosts

router = APIRouter(prefix="/orgs/{org_id}", tags=["telemetry"])


async def _host_aliases(db: AsyncSession, org_id: UUID, host: str) -> list[str]:
    host = host.strip()
    aliases: list[str] = []
    seen: set[str] = set()

    def add(value: str | None) -> None:
        v = (value or "").strip()
        if v and v not in seen:
            seen.add(v)
            aliases.append(v)

    add(host)

    agents = await db.execute(
        select(AgentToken).where(
            AgentToken.org_id == org_id,
            AgentToken.enabled.is_(True),
            or_(AgentToken.host_label == host, AgentToken.name == host),
        )
    )
    for token in agents.scalars().all():
        add(token.host_label)
        add(token.name)

    checks = await db.execute(
        select(Check).where(
            Check.org_id == org_id,
            Check.type == CheckType.agent,
            or_(Check.host == host, Check.name == host),
        )
    )
    for check in checks.scalars().all():
        add(check.host)
        add(check.name)

    live = await list_telemetry_hosts(org_id)
    for live_host in live:
        if live_host == host or live_host.startswith(host) or host.startswith(live_host):
            add(live_host)

    return aliases


@router.get("/telemetry/hosts", response_model=list[TelemetryHostOut])
async def telemetry_hosts(
    org_id: UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    _perm: Annotated[tuple, Depends(require_permission("monitors", "read"))],
):
    live_hosts = set(await list_telemetry_hosts(org_id))
    agents = await db.execute(
        select(AgentToken).where(AgentToken.org_id == org_id, AgentToken.enabled.is_(True))
    )
    rows: dict[str, TelemetryHostOut] = {}
    for token in agents.scalars().all():
        host = (token.host_label or token.name or "").strip()
        if not host:
            continue
        rows[host] = TelemetryHostOut(
            host=host,
            name=token.name,
            last_seen_at=token.last_seen_at,
            online=host in live_hosts or token.last_seen_at is not None,
        )
    for host in live_hosts:
        if host not in rows:
            rows[host] = TelemetryHostOut(host=host, name=host, last_seen_at=None, online=True)
    return sorted(rows.values(), key=lambda x: x.host)


def _normalize_telemetry(snap: dict) -> dict:
    out = dict(snap)
    for key in ("load_avg", "ips", "processes", "docker", "vms"):
        if out.get(key) is None:
            out[key] = []
    px = out.get("proxmox")
    if isinstance(px, dict):
        for key in ("nodes", "vms"):
            if px.get(key) is None:
                px[key] = []
        if px.get("cluster") is None:
            px["cluster"] = {}
    return out


@router.get("/telemetry/{host}", response_model=TelemetrySnapshot)
async def telemetry_snapshot(
    org_id: UUID,
    host: str,
    db: Annotated[AsyncSession, Depends(get_db)],
    _perm: Annotated[tuple, Depends(require_permission("monitors", "read"))],
):
    aliases = await _host_aliases(db, org_id, host)
    snap = await get_telemetry_any(org_id, aliases)
    if not snap:
        raise HTTPException(404, "Нет свежих данных агента (ожидаем телеметрию)")
    return TelemetrySnapshot(**_normalize_telemetry(snap))


@router.get("/logs/hosts", response_model=list[LogHostOut])
async def log_hosts(
    org_id: UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    _perm: Annotated[tuple, Depends(require_permission("monitors", "read"))],
):
    db_hosts = await list_log_hosts(org_id)
    agents = await db.execute(
        select(AgentToken).where(AgentToken.org_id == org_id, AgentToken.enabled.is_(True))
    )
    merged: dict[str, LogHostOut] = {}
    for row in db_hosts:
        merged[row[0]] = LogHostOut(host=row[0], log_count=row[1], last_log_at=row[2])
    for token in agents.scalars().all():
        host = (token.host_label or token.name or "").strip()
        if host and host not in merged:
            merged[host] = LogHostOut(host=host, log_count=0, last_log_at=None)
    return sorted(merged.values(), key=lambda x: (-x.log_count, x.host))

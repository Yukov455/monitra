import hashlib
import secrets
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent_install import install_command
from app.audit_log import log_audit
from app.auth import CurrentUser, get_current_user
from app.config import settings
from app.database import get_db
from app.install_store import get_install_bundle, install_key, save_install_bundle
from app.models import AgentToken, Check, CheckStatus, CheckType
from app.permissions import require_permission
from app.plan_service import effective_limits, enforce_agent_limit, enforce_check_limit
from app.schemas import (
    AgentInstallBundleOut,
    AgentProvisionIn,
    AgentTokenCreate,
    AgentTokenCreatedOut,
    AgentTokenOut,
)

router = APIRouter(tags=["agents"])

TOKEN_PREFIX = "mag_"
PENDING_NAME = "Ожидает подключения"


def _hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()


def _generate_agent_token() -> tuple[str, str, str]:
    secret = secrets.token_urlsafe(32)
    full = f"{TOKEN_PREFIX}{secret}"
    return full, full[:12], _hash_token(full)


def _install_url(key: str) -> str:
    return f"{settings.app_public_url.rstrip('/')}/agents/install/{key}"


def _install_command(key: str) -> str:
    return install_command(key)


def _created_out(row: AgentToken, token: str, prefix: str) -> AgentTokenCreatedOut:
    key = row.install_key or ""
    return AgentTokenCreatedOut(
        id=row.id,
        name=row.name,
        token_prefix=prefix,
        token=token,
        host_label=row.host_label,
        check_id=row.check_id,
        install_key=row.install_key,
        install_url=_install_url(key) if key else None,
        install_command=_install_command(key) if key else None,
        created_at=row.created_at,
    )


@router.get("/orgs/{org_id}/agents", response_model=list[AgentTokenOut])
async def list_agents(
    org_id: UUID,
    org_member: Annotated[tuple, Depends(require_permission("monitors", "read"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(
        select(AgentToken).where(AgentToken.org_id == org_id).order_by(AgentToken.created_at.desc())
    )
    return list(result.scalars().all())


async def _provision_agent(
    org_id: UUID,
    hostname: str | None,
    current: CurrentUser,
    db: AsyncSession,
    org,
) -> AgentTokenCreatedOut:
    hostname = (hostname or "").strip()
    await enforce_agent_limit(db, org)
    await enforce_check_limit(db, org)

    check: Check | None = None
    if hostname:
        dup = await db.execute(
            select(Check.id).where(
                Check.org_id == org_id,
                Check.type == CheckType.agent,
                Check.host == hostname,
            )
        )
        if dup.scalar_one_or_none():
            raise HTTPException(409, "Агент с таким hostname уже существует")

    full, prefix, token_hash = _generate_agent_token()
    key = install_key()

    if hostname:
        limits = await effective_limits(db, org)
        interval = max(60, limits.interval_min_seconds)
        check = Check(
            org_id=org_id,
            name=hostname,
            type=CheckType.agent,
            host=hostname,
            interval_seconds=interval,
            timeout_seconds=30,
            status=CheckStatus.pending,
        )
        db.add(check)
        await db.flush()
        agent_name = hostname
    else:
        agent_name = PENDING_NAME

    row = AgentToken(
        org_id=org_id,
        name=agent_name,
        token_hash=token_hash,
        token_prefix=prefix,
        host_label=hostname or None,
        check_id=check.id if check else None,
        install_key=key,
    )
    db.add(row)

    await save_install_bundle(
        org_id,
        key,
        token=full,
        hostname=hostname or None,
        check_id=check.id if check else None,
    )

    await log_audit(
        db,
        org_id=org_id,
        user=current.user,
        action="agent.provision",
        resource_type="agent_token",
        resource_id=str(row.id),
        details={
            "hostname": hostname or None,
            "check_id": str(check.id) if check else None,
            "auto_hostname": not bool(hostname),
        },
    )
    await db.commit()
    await db.refresh(row)
    return _created_out(row, full, prefix)


@router.post(
    "/orgs/{org_id}/agents/provision", response_model=AgentTokenCreatedOut, status_code=201
)
async def provision_agent(
    org_id: UUID,
    body: AgentProvisionIn,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("monitors", "write"))],
):
    org, _member = org_member
    return await _provision_agent(org_id, body.hostname, current, db, org)


@router.get("/orgs/{org_id}/agents/install/{install_key}", response_model=AgentInstallBundleOut)
async def get_agent_install_bundle(
    org_id: UUID,
    install_key: str,
    org_member: Annotated[tuple, Depends(require_permission("monitors", "read"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(
        select(AgentToken).where(
            AgentToken.org_id == org_id,
            AgentToken.install_key == install_key,
            AgentToken.enabled.is_(True),
        )
    )
    row = result.scalar_one_or_none()
    if not row:
        raise HTTPException(404, "Install link not found")

    bundle = await get_install_bundle(org_id, install_key)
    if not bundle:
        raise HTTPException(410, "Ссылка установки истекла — создайте нового агента")

    hostname = (bundle.get("hostname") or row.host_label or "").strip() or None
    check_id = row.check_id
    if bundle.get("check_id"):
        check_id = UUID(bundle["check_id"])

    return AgentInstallBundleOut(
        token=bundle["token"],
        hostname=hostname,
        check_id=check_id,
        server_url=bundle["server_url"],
        install_url=_install_url(install_key),
        install_command=_install_command(install_key),
    )


@router.post("/orgs/{org_id}/agents", response_model=AgentTokenCreatedOut, status_code=201)
async def create_agent_token(
    org_id: UUID,
    body: AgentTokenCreate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("monitors", "write"))],
):
    hostname = (body.host_label or body.name or "").strip() or None
    return await _provision_agent(org_id, hostname, current, db, org_member[0])


@router.delete("/orgs/{org_id}/agents/{token_id}", status_code=204)
async def revoke_agent_token(
    org_id: UUID,
    token_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("monitors", "write"))],
):
    result = await db.execute(
        select(AgentToken).where(AgentToken.id == token_id, AgentToken.org_id == org_id)
    )
    row = result.scalar_one_or_none()
    if not row:
        raise HTTPException(404, "Agent token not found")
    row.enabled = False
    await log_audit(
        db,
        org_id=org_id,
        user=current.user,
        action="agent_token.revoke",
        resource_type="agent_token",
        resource_id=str(row.id),
        details={"name": row.name},
    )
    await db.commit()

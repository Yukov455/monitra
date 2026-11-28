from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import CurrentUser, require_platform_admin
from app.database import get_db
from app.models import AuditEvent
from app.permissions import require_permission
from app.schemas import AuditEventOut

router = APIRouter(tags=["audit"])


@router.get("/orgs/{org_id}/audit", response_model=list[AuditEventOut])
async def org_audit_log(
    org_id: UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    _org_member=Depends(require_permission("audit", "read")),
    q: str | None = Query(default=None),
    limit: int = Query(default=100, le=500),
):
    stmt = (
        select(AuditEvent)
        .where(AuditEvent.org_id == org_id)
        .order_by(AuditEvent.created_at.desc())
        .limit(limit)
    )
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(
            AuditEvent.user_email.ilike(like)
            | AuditEvent.action.ilike(like)
            | AuditEvent.resource_type.ilike(like)
        )
    result = await db.execute(stmt)
    return [AuditEventOut.model_validate(e) for e in result.scalars().all()]


@router.get(
    "/orgs/{org_id}/audit-events",
    response_model=list[AuditEventOut],
    include_in_schema=False,
)
async def org_audit_log_alias(
    org_id: UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member=Depends(require_permission("audit", "read")),
    q: str | None = Query(default=None),
    limit: int = Query(default=100, le=500),
):
    return await org_audit_log(org_id, db, org_member, q, limit)


@router.get("/admin/audit", response_model=list[AuditEventOut])
async def platform_audit_log(
    _admin: Annotated[CurrentUser, Depends(require_platform_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
    q: str | None = Query(default=None),
    org_id: UUID | None = Query(default=None),
    limit: int = Query(default=200, le=1000),
):
    stmt = select(AuditEvent).order_by(AuditEvent.created_at.desc()).limit(limit)
    if org_id:
        stmt = stmt.where(AuditEvent.org_id == org_id)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(
            AuditEvent.user_email.ilike(like)
            | AuditEvent.action.ilike(like)
            | AuditEvent.resource_type.ilike(like)
        )
    result = await db.execute(stmt)
    return [AuditEventOut.model_validate(e) for e in result.scalars().all()]

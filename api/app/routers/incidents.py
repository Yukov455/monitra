from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import CurrentUser, get_current_user, get_user_org
from app.database import get_db
from app.models import Check, Incident, IncidentStatus
from app.permissions import require_permission
from app.schemas import IncidentOut, TaskOut
from app.task_service import create_task_from_incident

router = APIRouter(tags=["incidents"])


def _duration_minutes(inc: Incident) -> int | None:
    if not inc.started_at:
        return None
    end = inc.resolved_at or datetime.now(UTC)
    started = inc.started_at
    if started.tzinfo is None:
        started = started.replace(tzinfo=UTC)
    if end.tzinfo is None:
        end = end.replace(tzinfo=UTC)
    delta = end - started
    minutes = int(delta.total_seconds() // 60)
    return max(minutes, 0)


def _incident_out(inc: Incident, check_name: str | None = None) -> IncidentOut:
    out = IncidentOut.model_validate(inc)
    out.check_name = check_name
    out.duration_minutes = _duration_minutes(inc)
    return out


@router.get("/orgs/{org_id}/incidents", response_model=list[IncidentOut])
async def list_incidents(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    status: IncidentStatus | None = None,
):
    await get_user_org(org_id, current, db)
    q = (
        select(Incident, Check.name)
        .join(Check, Check.id == Incident.check_id)
        .where(Incident.org_id == org_id)
    )
    if status:
        q = q.where(Incident.status == status)
    q = q.order_by(Incident.started_at.desc())
    result = await db.execute(q)
    return [_incident_out(inc, check_name) for inc, check_name in result.all()]


@router.get("/orgs/{org_id}/incidents/{incident_id}", response_model=IncidentOut)
async def get_incident(
    org_id: UUID,
    incident_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    inc = await _get_incident(db, org_id, incident_id)
    result = await db.execute(select(Check.name).where(Check.id == inc.check_id))
    return _incident_out(inc, result.scalar_one_or_none())


@router.post("/orgs/{org_id}/incidents/{incident_id}/ack", response_model=IncidentOut)
async def ack_incident(
    org_id: UUID,
    incident_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    inc = await _get_incident(db, org_id, incident_id)
    inc.status = IncidentStatus.acknowledged
    inc.acknowledged_at = datetime.utcnow()
    await db.commit()
    await db.refresh(inc)
    result = await db.execute(select(Check.name).where(Check.id == inc.check_id))
    return _incident_out(inc, result.scalar_one_or_none())


@router.post("/orgs/{org_id}/incidents/{incident_id}/resolve", response_model=IncidentOut)
async def resolve_incident(
    org_id: UUID,
    incident_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    inc = await _get_incident(db, org_id, incident_id)
    if inc.status == IncidentStatus.resolved:
        result = await db.execute(select(Check.name).where(Check.id == inc.check_id))
        return _incident_out(inc, result.scalar_one_or_none())
    now = datetime.utcnow()
    inc.status = IncidentStatus.resolved
    inc.resolved_at = now
    if not inc.acknowledged_at:
        inc.acknowledged_at = now
    await db.commit()
    await db.refresh(inc)
    result = await db.execute(select(Check.name).where(Check.id == inc.check_id))
    return _incident_out(inc, result.scalar_one_or_none())


@router.post(
    "/orgs/{org_id}/incidents/{incident_id}/create-task",
    response_model=TaskOut,
    status_code=201,
)
async def create_task_from_incident_endpoint(
    org_id: UUID,
    incident_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    _perm: Annotated[tuple, Depends(require_permission("tasks", "write"))],
):
    inc = await _get_incident(db, org_id, incident_id)
    check_name = None
    chk = await db.execute(select(Check.name).where(Check.id == inc.check_id))
    check_name = chk.scalar_one_or_none()
    task = await create_task_from_incident(
        db,
        org_id=org_id,
        incident=inc,
        creator_id=current.user.id,
        check_name=check_name,
        priority="high",
    )
    await db.commit()
    await db.refresh(task)
    return TaskOut.model_validate(task)


async def _get_incident(db: AsyncSession, org_id: UUID, incident_id: UUID) -> Incident:
    result = await db.execute(
        select(Incident).where(Incident.id == incident_id, Incident.org_id == org_id)
    )
    inc = result.scalar_one_or_none()
    if not inc:
        raise HTTPException(404, "Инцидент не найден")
    return inc

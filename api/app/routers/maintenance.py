from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.auth import CurrentUser, get_current_user, get_user_org
from app.database import get_db
from app.models import Check, MaintenanceWindow, MaintenanceWindowCheck
from app.schemas import (
    MaintenanceWindowCreate,
    MaintenanceWindowOut,
    MaintenanceWindowUpdate,
)

router = APIRouter(tags=["maintenance"])


def _compute_status(starts_at: datetime, ends_at: datetime, now: datetime | None = None) -> str:
    now = now or datetime.now(UTC)
    if starts_at.tzinfo is None:
        starts_at = starts_at.replace(tzinfo=UTC)
    if ends_at.tzinfo is None:
        ends_at = ends_at.replace(tzinfo=UTC)
    if now.tzinfo is None:
        now = now.replace(tzinfo=UTC)
    if now >= ends_at:
        return "completed"
    if now >= starts_at:
        return "active"
    return "scheduled"


def _window_out(window: MaintenanceWindow) -> MaintenanceWindowOut:
    monitors = [link.check.name for link in window.checks if link.check]
    check_ids = [link.check_id for link in window.checks]
    return MaintenanceWindowOut(
        id=window.id,
        org_id=window.org_id,
        name=window.name,
        description=window.description,
        status=_compute_status(window.starts_at, window.ends_at),
        starts_at=window.starts_at,
        ends_at=window.ends_at,
        monitors=monitors,
        affected_check_ids=check_ids,
    )


async def _get_window(db: AsyncSession, org_id: UUID, window_id: UUID) -> MaintenanceWindow:
    result = await db.execute(
        select(MaintenanceWindow)
        .where(MaintenanceWindow.id == window_id, MaintenanceWindow.org_id == org_id)
        .options(selectinload(MaintenanceWindow.checks).selectinload(MaintenanceWindowCheck.check))
    )
    window = result.scalar_one_or_none()
    if not window:
        raise HTTPException(status_code=404, detail="Maintenance window not found")
    return window


async def _validate_checks(db: AsyncSession, org_id: UUID, check_ids: list[UUID]) -> list[Check]:
    if not check_ids:
        return []
    result = await db.execute(select(Check).where(Check.org_id == org_id, Check.id.in_(check_ids)))
    checks = list(result.scalars().all())
    if len(checks) != len(set(check_ids)):
        raise HTTPException(status_code=400, detail="One or more checks not found in this org")
    return checks


async def _set_window_checks(
    db: AsyncSession, window: MaintenanceWindow, check_ids: list[UUID]
) -> None:
    await db.execute(
        delete(MaintenanceWindowCheck).where(
            MaintenanceWindowCheck.maintenance_window_id == window.id
        )
    )
    for check_id in check_ids:
        db.add(
            MaintenanceWindowCheck(
                maintenance_window_id=window.id,
                check_id=check_id,
            )
        )


@router.get("/orgs/{org_id}/maintenance", response_model=list[MaintenanceWindowOut])
async def list_maintenance(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    result = await db.execute(
        select(MaintenanceWindow)
        .where(MaintenanceWindow.org_id == org_id)
        .options(selectinload(MaintenanceWindow.checks).selectinload(MaintenanceWindowCheck.check))
        .order_by(MaintenanceWindow.starts_at.desc())
    )
    return [_window_out(w) for w in result.scalars().all()]


@router.get(
    "/orgs/{org_id}/maintenance-windows",
    response_model=list[MaintenanceWindowOut],
    include_in_schema=False,
)
async def list_maintenance_windows_alias(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    return await list_maintenance(org_id, current, db)


@router.post("/orgs/{org_id}/maintenance", response_model=MaintenanceWindowOut, status_code=201)
async def create_maintenance(
    org_id: UUID,
    body: MaintenanceWindowCreate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    if body.ends_at <= body.starts_at:
        raise HTTPException(status_code=400, detail="ends_at must be after starts_at")
    await _validate_checks(db, org_id, body.affected_check_ids)
    window = MaintenanceWindow(
        org_id=org_id,
        name=body.name,
        description=body.description,
        starts_at=body.starts_at,
        ends_at=body.ends_at,
    )
    db.add(window)
    await db.flush()
    await _set_window_checks(db, window, body.affected_check_ids)
    await db.commit()
    return _window_out(await _get_window(db, org_id, window.id))


@router.patch(
    "/orgs/{org_id}/maintenance/{window_id}",
    response_model=MaintenanceWindowOut,
)
async def update_maintenance(
    org_id: UUID,
    window_id: UUID,
    body: MaintenanceWindowUpdate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    window = await _get_window(db, org_id, window_id)
    data = body.model_dump(exclude_unset=True)
    check_ids = data.pop("affected_check_ids", None)
    for key, value in data.items():
        setattr(window, key, value)
    starts_at = window.starts_at
    ends_at = window.ends_at
    if ends_at <= starts_at:
        raise HTTPException(status_code=400, detail="ends_at must be after starts_at")
    if check_ids is not None:
        await _validate_checks(db, org_id, check_ids)
        await _set_window_checks(db, window, check_ids)
    await db.commit()
    return _window_out(await _get_window(db, org_id, window_id))


@router.delete("/orgs/{org_id}/maintenance/{window_id}", status_code=204)
async def delete_maintenance(
    org_id: UUID,
    window_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    window = await _get_window(db, org_id, window_id)
    await db.delete(window)
    await db.commit()

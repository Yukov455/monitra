import asyncio
import secrets
from datetime import datetime
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.audit_log import log_audit
from app.auth import CurrentUser, get_current_user, get_user_org
from app.check_validation import apply_group_field, validate_check_fields
from app.database import get_db
from app.metrics_csv import (
    check_results_to_csv,
    org_checks_summary_to_csv,
    parse_period,
)
from app.models import Check, CheckStatus, CheckType, Organization, OrgMember, Rack, RackServer
from app.permissions import require_permission
from app.plan_service import enforce_check_interval, enforce_check_limit, enforce_csv_export
from app.schemas import (
    CheckCreate,
    CheckOut,
    CheckStats,
    CheckUpdate,
    DashboardSummary,
)
from app.timescale import (
    fetch_check_export_rows,
    fetch_check_results,
    fetch_org_checks_export_rows,
    fetch_uptime_stats,
)

router = APIRouter(tags=["checks"])


async def _validate_rack_server_link(
    db: AsyncSession, org_id: UUID, rack_server_id: UUID | None
) -> None:
    if rack_server_id is None:
        return
    result = await db.execute(
        select(RackServer)
        .join(Rack, Rack.id == RackServer.rack_id)
        .where(RackServer.id == rack_server_id, Rack.org_id == org_id)
    )
    if result.scalar_one_or_none() is None:
        raise HTTPException(400, "rack_server_id not found in this organization")


@router.get("/orgs/{org_id}/dashboard", response_model=DashboardSummary)
async def dashboard(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    result = await db.execute(
        select(
            func.count(Check.id),
            func.count(Check.id).filter(Check.status == CheckStatus.up),
            func.count(Check.id).filter(Check.status == CheckStatus.down),
            func.count(Check.id).filter(Check.status == CheckStatus.degraded),
            func.avg(Check.last_response_ms),
        ).where(Check.org_id == org_id)
    )
    total, up, down, degraded, avg_ms = result.one()
    return DashboardSummary(
        total=total or 0,
        up=up or 0,
        down=down or 0,
        degraded=degraded or 0,
        avg_response_ms=float(avg_ms) if avg_ms else None,
    )


@router.get("/orgs/{org_id}/checks", response_model=list[CheckOut])
async def list_checks(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    result = await db.execute(select(Check).where(Check.org_id == org_id).order_by(Check.name))
    return result.scalars().all()


@router.post("/orgs/{org_id}/checks", response_model=CheckOut, status_code=201)
async def create_check(
    org_id: UUID,
    body: CheckCreate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[
        tuple[Organization, OrgMember], Depends(require_permission("monitors", "write"))
    ],
):
    org, _member = org_member
    await enforce_check_limit(db, org)
    await enforce_check_interval(db, org, body.interval_seconds)
    await _validate_rack_server_link(db, org_id, body.rack_server_id)
    data = apply_group_field(body.model_dump())
    validate_check_fields(body.type, data)
    heartbeat_token = None
    if body.type == CheckType.heartbeat:
        heartbeat_token = secrets.token_urlsafe(24)
    check = Check(org_id=org_id, heartbeat_token=heartbeat_token, **data)
    db.add(check)
    await log_audit(
        db,
        org_id=org_id,
        user_id=current.user.id,
        user_email=current.user.email,
        action="check.create",
        resource_type="check",
        resource_id=str(check.id),
        details={"name": check.name},
    )
    await db.commit()
    await db.refresh(check)
    return check


@router.get("/orgs/{org_id}/checks/{check_id}", response_model=CheckOut)
async def get_check(
    org_id: UUID,
    check_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    check = await _get_check(db, org_id, check_id)
    return check


@router.patch("/orgs/{org_id}/checks/{check_id}", response_model=CheckOut)
async def update_check(
    org_id: UUID,
    check_id: UUID,
    body: CheckUpdate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[
        tuple[Organization, OrgMember], Depends(require_permission("monitors", "write"))
    ],
):
    org, _member = org_member
    check = await _get_check(db, org_id, check_id)
    updates = apply_group_field(body.model_dump(exclude_unset=True))
    if "rack_server_id" in updates:
        await _validate_rack_server_link(db, org_id, updates.get("rack_server_id"))
    if "interval_seconds" in updates:
        await enforce_check_interval(db, org, int(updates["interval_seconds"]))
    for k, v in updates.items():
        setattr(check, k, v)
    validate_check_fields(
        check.type,
        {
            "url": check.url,
            "host": check.host,
            "port": check.port,
            "keyword": check.keyword,
        },
    )
    await log_audit(
        db,
        org_id=org_id,
        user_id=current.user.id,
        user_email=current.user.email,
        action="check.update",
        resource_type="check",
        resource_id=str(check.id),
        details={"name": check.name},
    )
    await db.commit()
    await db.refresh(check)
    return check


@router.delete("/orgs/{org_id}/checks/{check_id}", status_code=204)
async def delete_check(
    org_id: UUID,
    check_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    _org_member: Annotated[
        tuple[Organization, OrgMember], Depends(require_permission("monitors", "write"))
    ],
):
    check = await _get_check(db, org_id, check_id)
    name = check.name
    await log_audit(
        db,
        org_id=org_id,
        user_id=current.user.id,
        user_email=current.user.email,
        action="check.delete",
        resource_type="check",
        resource_id=str(check_id),
        details={"name": name},
    )
    await db.delete(check)
    await db.commit()


@router.post("/orgs/{org_id}/checks/{check_id}/test", response_model=CheckOut)
async def test_check(
    org_id: UUID,
    check_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    check = await _get_check(db, org_id, check_id)
    if check.status == CheckStatus.paused:
        raise HTTPException(400, "Check is paused")

    status = CheckStatus.down
    response_ms: int | None = None
    _error: str | None = None

    try:
        t = check.type
        if t == CheckType.heartbeat:
            if check.last_checked_at is None:
                _error = "Пингов ещё не было — отправьте POST на URL heartbeat"
            else:
                grace = check.interval_seconds * 2
                age = (datetime.utcnow() - check.last_checked_at).total_seconds()
                if age > grace:
                    _error = f"Последний пинг {int(age)} с назад (допуск {grace} с)"
                else:
                    status = CheckStatus.up
        elif t == CheckType.agent:
            if check.last_checked_at is None:
                _error = "Агент ещё не отправлял телеметрию"
            else:
                grace = check.interval_seconds * 3
                age = (datetime.utcnow() - check.last_checked_at).total_seconds()
                if age > grace:
                    _error = f"Агент не отвечает {int(age)} с (допуск {grace} с)"
                else:
                    status = CheckStatus.up
        elif t in (CheckType.tcp, CheckType.port, CheckType.ping):
            host = check.host or ""
            port = check.port or (80 if t == CheckType.ping else 443)
            if not host:
                _error = "missing host"
            else:
                start = datetime.utcnow()

                async def tcp_probe() -> None:
                    _, writer = await asyncio.wait_for(
                        asyncio.open_connection(host, port),
                        timeout=check.timeout_seconds,
                    )
                    writer.close()
                    await writer.wait_closed()

                await tcp_probe()
                response_ms = int((datetime.utcnow() - start).total_seconds() * 1000)
                status = CheckStatus.up
        else:
            if not check.url:
                _error = "missing url"
            else:
                start = datetime.utcnow()
                async with httpx.AsyncClient(
                    timeout=check.timeout_seconds, follow_redirects=True
                ) as client:
                    resp = await client.request(check.method, check.url)
                    response_ms = int((datetime.utcnow() - start).total_seconds() * 1000)
                    ok = resp.status_code in (check.expected_status_codes or [200])
                    if not ok:
                        _error = f"unexpected status {resp.status_code}"
                    elif check.keyword and check.keyword not in resp.text:
                        status = CheckStatus.degraded
                        _error = "keyword not found"
                    else:
                        status = CheckStatus.up
    except Exception as exc:
        _error = str(exc)

    check.status = status
    check.last_checked_at = datetime.utcnow()
    check.last_response_ms = response_ms
    await db.commit()
    await db.refresh(check)
    return check


@router.get("/orgs/{org_id}/checks/export.csv")
async def export_all_checks_csv(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    period: str = Query(default="30d"),
):
    org, _member = await get_user_org(org_id, current, db)
    await enforce_csv_export(db, org)
    since = datetime.utcnow() - parse_period(period)
    result = await db.execute(select(Check).where(Check.org_id == org_id))
    checks = result.scalars().all()
    check_names = {c.id: c.name for c in checks}
    rows = await fetch_org_checks_export_rows(org_id, since)
    csv_body = org_checks_summary_to_csv(check_names, rows)
    date_tag = datetime.utcnow().strftime("%Y-%m-%d")
    filename = f"monitra-checks-{date_tag}.csv"
    return Response(
        content=csv_body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/orgs/{org_id}/checks/{check_id}/export.csv")
async def export_check_csv(
    org_id: UUID,
    check_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    period: str = Query(default="30d"),
):
    org, _member = await get_user_org(org_id, current, db)
    await enforce_csv_export(db, org)
    check = await _get_check(db, org_id, check_id)
    since = datetime.utcnow() - parse_period(period)
    rows = await fetch_check_export_rows(check_id, org_id, since)
    csv_body = check_results_to_csv(check.name, rows)
    date_tag = datetime.utcnow().strftime("%Y-%m-%d")
    filename = f"monitra-check-{check_id}-{date_tag}.csv"
    return Response(
        content=csv_body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/orgs/{org_id}/checks/{check_id}/results", response_model=CheckStats)
async def check_results(
    org_id: UUID,
    check_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    hours: int = Query(default=24, le=168),
):
    await get_user_org(org_id, current, db)
    check = await _get_check(db, org_id, check_id)
    limit = hours * 12
    points = await fetch_check_results(check_id, org_id, limit=limit)
    uptime, avg_ms = await fetch_uptime_stats(check_id, org_id)
    return CheckStats(
        check_id=check_id,
        uptime_percent=float(check.uptime_percent or uptime),
        avg_response_ms=avg_ms,
        points=points[-hours * 12 :],
    )


async def _get_check(db: AsyncSession, org_id: UUID, check_id: UUID) -> Check:
    result = await db.execute(select(Check).where(Check.id == check_id, Check.org_id == org_id))
    check = result.scalar_one_or_none()
    if not check:
        raise HTTPException(404, "Check not found")
    return check

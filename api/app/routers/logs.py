from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import CurrentUser, get_current_user, get_user_org
from app.database import get_db
from app.permissions import require_permission
from app.plan_service import effective_limits
from app.schemas import LogEntry
from app.timescale import search_logs

router = APIRouter(prefix="/orgs/{org_id}/logs", tags=["logs"])


@router.get("/search", response_model=list[LogEntry])
async def search(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    _perm: Annotated[tuple, Depends(require_permission("monitors", "read"))],
    q: str = Query(default=""),
    service: str | None = None,
    level: str | None = None,
    host: str | None = None,
    limit: int = Query(default=100, le=500),
):
    org, _member = await get_user_org(org_id, current, db)
    limits = await effective_limits(db, org)
    rows = await search_logs(
        org_id,
        q,
        service,
        level,
        host,
        limit,
        retention_days=limits.log_retention_days,
    )
    return [
        LogEntry(
            timestamp=row[0],
            host=row[1] or "",
            service=row[2] or "unknown",
            level=str(row[3]),
            message=row[4],
        )
        for row in rows
    ]

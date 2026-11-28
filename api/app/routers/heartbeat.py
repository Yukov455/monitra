from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import Check, CheckStatus, CheckType

router = APIRouter(tags=["heartbeat"])


@router.post("/heartbeat/{token}", status_code=204)
async def receive_heartbeat(
    token: str,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Check).where(
            Check.heartbeat_token == token,
            Check.type == CheckType.heartbeat,
        )
    )
    check = result.scalar_one_or_none()
    if not check:
        raise HTTPException(404, "Unknown heartbeat token")
    if check.status == CheckStatus.paused:
        raise HTTPException(400, "Check is paused")

    now = datetime.utcnow()
    check.last_checked_at = now
    check.status = CheckStatus.up
    check.updated_at = now
    await db.commit()

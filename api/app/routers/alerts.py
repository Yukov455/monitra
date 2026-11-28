from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import CurrentUser, get_current_user, get_user_org
from app.database import get_db
from app.models import AlertChannel
from app.schemas import AlertChannelCreate, AlertChannelOut

router = APIRouter(tags=["alerts"])


@router.get("/orgs/{org_id}/alert-channels", response_model=list[AlertChannelOut])
async def list_channels(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    result = await db.execute(
        select(AlertChannel).where(AlertChannel.org_id == org_id).order_by(AlertChannel.name)
    )
    return result.scalars().all()


@router.post("/orgs/{org_id}/alert-channels", response_model=AlertChannelOut, status_code=201)
async def create_channel(
    org_id: UUID,
    body: AlertChannelCreate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    ch = AlertChannel(org_id=org_id, **body.model_dump())
    db.add(ch)
    await db.commit()
    await db.refresh(ch)
    return ch


@router.delete("/orgs/{org_id}/alert-channels/{channel_id}", status_code=204)
async def delete_channel(
    org_id: UUID,
    channel_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    result = await db.execute(
        select(AlertChannel).where(AlertChannel.id == channel_id, AlertChannel.org_id == org_id)
    )
    ch = result.scalar_one_or_none()
    if not ch:
        raise HTTPException(404, "Channel not found")
    await db.delete(ch)
    await db.commit()

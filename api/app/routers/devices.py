from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import CurrentUser, get_current_user
from app.database import get_db
from app.models import DeviceToken
from app.schemas import DeviceOut, DeviceRegisterIn

router = APIRouter(prefix="/devices", tags=["devices"])


@router.post("/register", response_model=DeviceOut)
async def register_device(
    body: DeviceRegisterIn,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    now = datetime.now(UTC)
    stmt = (
        insert(DeviceToken)
        .values(
            user_id=current.user.id,
            fcm_token=body.fcm_token.strip(),
            platform=body.platform.strip() or "android",
            device_name=body.device_name,
            created_at=now,
            updated_at=now,
        )
        .on_conflict_do_update(
            index_elements=["user_id", "fcm_token"],
            set_={
                "platform": body.platform.strip() or "android",
                "device_name": body.device_name,
                "updated_at": now,
            },
        )
        .returning(DeviceToken)
    )
    result = await db.execute(stmt)
    row = result.scalar_one()
    await db.commit()
    return DeviceOut.model_validate(row)


@router.get("", response_model=list[DeviceOut])
async def list_devices(
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(
        select(DeviceToken)
        .where(DeviceToken.user_id == current.user.id)
        .order_by(DeviceToken.updated_at.desc())
    )
    return [DeviceOut.model_validate(d) for d in result.scalars().all()]


@router.delete("/{fcm_token}", status_code=status.HTTP_204_NO_CONTENT)
async def unregister_device(
    fcm_token: str,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(
        delete(DeviceToken).where(
            DeviceToken.user_id == current.user.id,
            DeviceToken.fcm_token == fcm_token,
        )
    )
    if result.rowcount == 0:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Устройство не найдено")
    await db.commit()

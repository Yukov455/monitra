from typing import Annotated
from uuid import UUID

from email_validator import EmailNotValidError, validate_email
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import CurrentUser, get_current_user, get_user_org
from app.database import get_db
from app.email import send_test_email
from app.models import AlertChannel, AlertChannelType
from app.plan_service import enforce_sms_contact, enforce_webhook_contact
from app.schemas import AlertContactCreate, AlertContactOut, AlertContactUpdate

router = APIRouter(tags=["alert-contacts"])


def _channel_to_contact(ch: AlertChannel) -> AlertContactOut:
    cfg = ch.config or {}
    value = (
        cfg.get("value")
        or cfg.get("email")
        or (cfg.get("recipients") or [""])[0]
        or cfg.get("url")
        or cfg.get("chat_id")
        or ""
    )
    type_map = {
        AlertChannelType.email: "email",
        AlertChannelType.telegram: "telegram",
        AlertChannelType.webhook: "webhook",
    }
    verified = cfg.get("verified")
    if verified is None and ch.type != AlertChannelType.email:
        verified = True
    elif verified is None:
        verified = False
    return AlertContactOut(
        id=ch.id,
        org_id=ch.org_id,
        name=ch.name,
        type=type_map.get(ch.type, ch.type.value),
        value=str(value),
        verified=bool(verified),
        enabled=ch.enabled,
    )


def _contact_config(
    body: AlertContactCreate | AlertContactUpdate, *, verified: bool | None = None
) -> dict:
    data = body.model_dump(exclude_unset=True)
    t = data.get("type", "email")
    value = data.get("value", "")
    cfg: dict
    if t == "email":
        cfg = {"recipients": [value], "value": value, "email": value}
    elif t == "telegram":
        cfg = {"chat_id": value, "value": value}
    elif t == "webhook":
        cfg = {"url": value, "value": value}
    else:
        cfg = {"value": value}
    if verified is not None:
        cfg["verified"] = verified
    return cfg


def _validate_email_value(value: str) -> str:
    try:
        result = validate_email(value, check_deliverability=False)
        return result.normalized
    except EmailNotValidError as e:
        raise HTTPException(422, f"Invalid email: {e}") from e


@router.get("/orgs/{org_id}/alert-contacts", response_model=list[AlertContactOut])
async def list_contacts(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    result = await db.execute(
        select(AlertChannel).where(AlertChannel.org_id == org_id).order_by(AlertChannel.name)
    )
    return [_channel_to_contact(ch) for ch in result.scalars().all()]


@router.post("/orgs/{org_id}/alert-contacts", response_model=AlertContactOut, status_code=201)
async def create_contact(
    org_id: UUID,
    body: AlertContactCreate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    org, _member = await get_user_org(org_id, current, db)
    if body.type == "sms":
        await enforce_sms_contact(db, org)
    if body.type == "webhook":
        await enforce_webhook_contact(db, org)
    if body.type == "email":
        body = body.model_copy(update={"value": _validate_email_value(body.value)})
    type_map = {
        "email": AlertChannelType.email,
        "telegram": AlertChannelType.telegram,
        "webhook": AlertChannelType.webhook,
        "sms": AlertChannelType.email,
    }
    ch = AlertChannel(
        org_id=org_id,
        name=body.name,
        type=type_map.get(body.type, AlertChannelType.email),
        config=_contact_config(body, verified=False),
        enabled=body.enabled,
    )
    db.add(ch)
    await db.commit()
    await db.refresh(ch)
    return _channel_to_contact(ch)


@router.patch("/orgs/{org_id}/alert-contacts/{contact_id}", response_model=AlertContactOut)
async def update_contact(
    org_id: UUID,
    contact_id: UUID,
    body: AlertContactUpdate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    org, _member = await get_user_org(org_id, current, db)
    result = await db.execute(
        select(AlertChannel).where(AlertChannel.id == contact_id, AlertChannel.org_id == org_id)
    )
    ch = result.scalar_one_or_none()
    if not ch:
        raise HTTPException(404, "Contact not found")
    if body.name is not None:
        ch.name = body.name
    if body.enabled is not None:
        ch.enabled = body.enabled
    if body.type is not None or body.value is not None:
        current_contact = _channel_to_contact(ch)
        contact_type = body.type or current_contact.type
        contact_value = body.value or current_contact.value
        if contact_type == "webhook" and body.type == "webhook":
            await enforce_webhook_contact(db, org)
        if contact_type == "email" and body.value is not None:
            contact_value = _validate_email_value(contact_value)
        merged = AlertContactCreate(
            name=ch.name,
            type=contact_type,
            value=contact_value,
            enabled=ch.enabled,
        )
        if body.type:
            type_map = {
                "email": AlertChannelType.email,
                "telegram": AlertChannelType.telegram,
                "webhook": AlertChannelType.webhook,
                "sms": AlertChannelType.email,
            }
            ch.type = type_map.get(body.type, AlertChannelType.email)
        cfg = ch.config or {}
        verified = cfg.get("verified", False)
        ch.config = {**cfg, **_contact_config(merged, verified=verified)}
    await db.commit()
    await db.refresh(ch)
    return _channel_to_contact(ch)


@router.post(
    "/orgs/{org_id}/alert-contacts/{contact_id}/verify",
    response_model=AlertContactOut,
)
async def verify_contact(
    org_id: UUID,
    contact_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    result = await db.execute(
        select(AlertChannel).where(AlertChannel.id == contact_id, AlertChannel.org_id == org_id)
    )
    ch = result.scalar_one_or_none()
    if not ch:
        raise HTTPException(404, "Contact not found")
    contact = _channel_to_contact(ch)
    if contact.type != "email":
        raise HTTPException(400, "Verification is only supported for email contacts")
    try:
        send_test_email(contact.value, contact.name)
    except OSError as e:
        raise HTTPException(502, f"Failed to send test email: {e}") from e
    cfg = dict(ch.config or {})
    cfg["verified"] = True
    ch.config = cfg
    await db.commit()
    await db.refresh(ch)
    return _channel_to_contact(ch)


@router.delete("/orgs/{org_id}/alert-contacts/{contact_id}", status_code=204)
async def delete_contact(
    org_id: UUID,
    contact_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    result = await db.execute(
        select(AlertChannel).where(AlertChannel.id == contact_id, AlertChannel.org_id == org_id)
    )
    ch = result.scalar_one_or_none()
    if not ch:
        raise HTTPException(404, "Contact not found")
    await db.delete(ch)
    await db.commit()

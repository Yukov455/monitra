from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.audit_log import log_audit
from app.auth import CurrentUser, get_current_user
from app.database import get_db
from app.models import Organization, OrgInvite, OrgMember
from app.notifications import notify_user
from app.plan_service import enforce_member_limit
from app.schemas import InviteAcceptOut, InvitePreviewOut

router = APIRouter(tags=["invites"])


@router.get("/invites/{token}", response_model=InvitePreviewOut)
async def preview_invite(
    token: str,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    invite = await _get_valid_invite(db, token)
    org = await db.get(Organization, invite.org_id)
    if not org:
        raise HTTPException(404, "Организация не найдена")
    return InvitePreviewOut(
        org_id=org.id,
        org_name=org.name,
        email=invite.email,
        role=invite.role,
        expires_at=invite.expires_at,
    )


@router.post("/invites/{token}/accept", response_model=InviteAcceptOut)
async def accept_invite(
    token: str,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    invite = await _get_valid_invite(db, token)
    if current.user.email.lower() != invite.email.lower():
        raise HTTPException(403, "Войдите с email, указанным в приглашении")

    org = await db.get(Organization, invite.org_id)
    if not org:
        raise HTTPException(404, "Организация не найдена")

    existing = await db.execute(
        select(OrgMember).where(OrgMember.org_id == org.id, OrgMember.user_id == current.user.id)
    )
    if existing.scalar_one_or_none():
        invite.accepted_at = datetime.now(UTC)
        await db.commit()
        return InviteAcceptOut(org_id=org.id, org_name=org.name, already_member=True)

    await enforce_member_limit(db, org)
    member = OrgMember(
        org_id=org.id,
        user_id=current.user.id,
        role=invite.role,
        permissions=invite.permissions or {},
    )
    db.add(member)
    invite.accepted_at = datetime.now(UTC)

    await log_audit(
        db,
        action="invite.accept",
        org_id=org.id,
        user_id=current.user.id,
        user_email=current.user.email,
        resource_type="invite",
        resource_id=str(invite.id),
        details={"email": invite.email},
    )
    if invite.invited_by:
        await notify_user(
            db,
            user_id=invite.invited_by,
            org_id=org.id,
            type="invite_accepted",
            title="Приглашение принято",
            body=f"{current.user.email} присоединился к «{org.name}»",
            link="/team",
        )
    await db.commit()
    return InviteAcceptOut(org_id=org.id, org_name=org.name, already_member=False)


async def _get_valid_invite(db: AsyncSession, token: str) -> OrgInvite:
    result = await db.execute(select(OrgInvite).where(OrgInvite.token == token))
    invite = result.scalar_one_or_none()
    if not invite:
        raise HTTPException(404, "Приглашение не найдено")
    if invite.accepted_at:
        raise HTTPException(400, "Приглашение уже использовано")
    if invite.expires_at.replace(tzinfo=UTC) < datetime.now(UTC):
        raise HTTPException(400, "Срок приглашения истёк")
    return invite

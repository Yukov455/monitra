import logging
import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.audit_log import log_audit
from app.auth import CurrentUser, get_current_user
from app.config import settings
from app.database import get_db
from app.email_invite import send_org_invite_email
from app.models import Organization, OrgInvite, OrgMember, OrgRole, User
from app.notifications import notify_user
from app.permissions import (
    default_permissions,
    effective_permissions,
    require_permission,
)
from app.plan_service import count_members
from app.schemas import (
    OrgInviteCreate,
    OrgInviteOut,
    OrgMemberOut,
    OrgMemberUpdate,
    PermissionsOut,
)

router = APIRouter(tags=["members"])
logger = logging.getLogger(__name__)


@router.get("/orgs/{org_id}/permissions/me", response_model=PermissionsOut)
async def my_permissions(
    org_id: UUID,
    org_member: Annotated[
        tuple[Organization, OrgMember], Depends(require_permission("team", "read"))
    ],
):
    _org, member = org_member
    return PermissionsOut(permissions=effective_permissions(member))


@router.get("/orgs/{org_id}/members", response_model=list[OrgMemberOut])
async def list_members(
    org_id: UUID,
    org_member: Annotated[
        tuple[Organization, OrgMember], Depends(require_permission("team", "read"))
    ],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    org, _member = org_member
    result = await db.execute(
        select(OrgMember)
        .where(OrgMember.org_id == org.id)
        .options(selectinload(OrgMember.user))
        .order_by(OrgMember.created_at)
    )
    rows = result.scalars().all()
    return [_member_out(m) for m in rows]


@router.patch("/orgs/{org_id}/members/{user_id}", response_model=OrgMemberOut)
async def update_member(
    org_id: UUID,
    user_id: UUID,
    body: OrgMemberUpdate,
    request: Request,
    org_member: Annotated[
        tuple[Organization, OrgMember], Depends(require_permission("team", "write"))
    ],
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    org, actor = org_member
    result = await db.execute(
        select(OrgMember)
        .where(OrgMember.org_id == org.id, OrgMember.user_id == user_id)
        .options(selectinload(OrgMember.user))
    )
    target = result.scalar_one_or_none()
    if not target:
        raise HTTPException(404, "Участник не найден")

    if body.role is not None and body.role != target.role:
        if target.role == OrgRole.owner and body.role != OrgRole.owner:
            owners = await db.execute(
                select(func.count(OrgMember.id)).where(
                    OrgMember.org_id == org.id, OrgMember.role == OrgRole.owner
                )
            )
            if int(owners.scalar() or 0) <= 1:
                raise HTTPException(400, "В организации должен остаться хотя бы один владелец")
        if body.role == OrgRole.owner and actor.role != OrgRole.owner:
            raise HTTPException(403, "Только владелец может назначать других владельцев")
        target.role = body.role

    if body.permissions is not None:
        target.permissions = body.permissions

    await log_audit(
        db,
        action="member.update",
        org_id=org.id,
        user_id=current.user.id,
        user_email=current.user.email,
        resource_type="member",
        resource_id=str(user_id),
        details={"role": target.role.value, "permissions": target.permissions},
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()
    await db.refresh(target)
    return _member_out(target)


@router.delete("/orgs/{org_id}/members/{user_id}", status_code=204)
async def remove_member(
    org_id: UUID,
    user_id: UUID,
    request: Request,
    org_member: Annotated[
        tuple[Organization, OrgMember], Depends(require_permission("team", "write"))
    ],
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    org, actor = org_member
    if user_id == current.user.id:
        raise HTTPException(400, "Нельзя удалить себя из организации")
    result = await db.execute(
        select(OrgMember).where(OrgMember.org_id == org.id, OrgMember.user_id == user_id)
    )
    target = result.scalar_one_or_none()
    if not target:
        raise HTTPException(404, "Участник не найден")
    if target.role == OrgRole.owner:
        owners = await db.execute(
            select(func.count(OrgMember.id)).where(
                OrgMember.org_id == org.id, OrgMember.role == OrgRole.owner
            )
        )
        if int(owners.scalar() or 0) <= 1:
            raise HTTPException(400, "Нельзя удалить единственного владельца")
    await db.delete(target)
    await log_audit(
        db,
        action="member.remove",
        org_id=org.id,
        user_id=current.user.id,
        user_email=current.user.email,
        resource_type="member",
        resource_id=str(user_id),
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()


@router.get("/orgs/{org_id}/invites", response_model=list[OrgInviteOut])
async def list_invites(
    org_id: UUID,
    org_member: Annotated[
        tuple[Organization, OrgMember], Depends(require_permission("team", "read"))
    ],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    org, _member = org_member
    result = await db.execute(
        select(OrgInvite)
        .where(OrgInvite.org_id == org.id, OrgInvite.accepted_at.is_(None))
        .order_by(OrgInvite.created_at.desc())
    )
    return [_invite_out(i) for i in result.scalars().all()]


@router.post("/orgs/{org_id}/invites", response_model=OrgInviteOut, status_code=201)
async def create_invite(
    org_id: UUID,
    body: OrgInviteCreate,
    request: Request,
    org_member: Annotated[
        tuple[Organization, OrgMember], Depends(require_permission("team", "write"))
    ],
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    org, _actor = org_member
    email = body.email.strip().lower()
    if not email:
        raise HTTPException(400, "Укажите email")

    used = await count_members(db, org.id)
    pending = await db.execute(
        select(func.count(OrgInvite.id)).where(
            OrgInvite.org_id == org.id, OrgInvite.accepted_at.is_(None)
        )
    )
    from app.plan_service import get_org_plan_id, limits_for

    plan_id = await get_org_plan_id(db, org)
    limit = limits_for(plan_id).max_members
    if used + int(pending.scalar() or 0) >= limit:
        raise HTTPException(
            402,
            detail={
                "code": "MEMBER_001",
                "message": f"Лимит участников ({limit}) исчерпан",
                "limit": limit,
                "used": used,
            },
        )

    existing_user = await db.execute(select(User).where(User.email == email))
    user = existing_user.scalar_one_or_none()
    if user:
        mem = await db.execute(
            select(OrgMember).where(OrgMember.org_id == org.id, OrgMember.user_id == user.id)
        )
        if mem.scalar_one_or_none():
            raise HTTPException(400, "Пользователь уже в организации")

    role = body.role or OrgRole.member
    perms = body.permissions if body.permissions is not None else default_permissions(role)
    token = secrets.token_urlsafe(32)
    invite = OrgInvite(
        org_id=org.id,
        email=email,
        token=token,
        role=role,
        permissions=perms,
        invited_by=current.user.id,
        expires_at=datetime.now(UTC) + timedelta(days=7),
    )
    db.add(invite)
    await db.flush()
    invite_url = f"{settings.app_public_url.rstrip('/')}/invite/{token}"
    email_sent = False
    in_app_notified = False
    try:
        send_org_invite_email(
            to=email,
            org_name=org.name,
            invite_url=invite_url,
            inviter_email=current.user.email,
        )
        email_sent = True
    except OSError as exc:
        logger.warning("Invite email to %s failed: %s", email, exc)

    if user:
        await notify_user(
            db,
            user_id=user.id,
            org_id=org.id,
            type="org_invite",
            title=f"Приглашение в «{org.name}»",
            body=f"{current.user.email} приглашает вас в организацию. Роль: {role.value}.",
            link=f"/invite/{token}",
        )
        in_app_notified = True

    await log_audit(
        db,
        action="invite.create",
        org_id=org.id,
        user_id=current.user.id,
        user_email=current.user.email,
        resource_type="invite",
        resource_id=token[:12],
        details={"email": email, "role": role.value},
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()
    await db.refresh(invite)
    return _invite_out(invite, email_sent=email_sent, in_app_notified=in_app_notified)


@router.delete("/orgs/{org_id}/invites/{invite_id}", status_code=204)
async def revoke_invite(
    org_id: UUID,
    invite_id: UUID,
    org_member: Annotated[
        tuple[Organization, OrgMember], Depends(require_permission("team", "write"))
    ],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    org, _member = org_member
    invite = await db.get(OrgInvite, invite_id)
    if not invite or invite.org_id != org.id:
        raise HTTPException(404, "Приглашение не найдено")
    await db.delete(invite)
    await db.commit()


def _member_out(m: OrgMember) -> OrgMemberOut:
    u = m.user
    return OrgMemberOut(
        id=m.id,
        user_id=m.user_id,
        email=u.email if u else "",
        display_name=u.display_name if u else None,
        role=m.role,
        permissions=effective_permissions(m),
        created_at=m.created_at,
    )


def _invite_out(
    i: OrgInvite,
    *,
    email_sent: bool = False,
    in_app_notified: bool = False,
) -> OrgInviteOut:
    base = settings.app_public_url.rstrip("/")
    return OrgInviteOut(
        id=i.id,
        org_id=i.org_id,
        email=i.email,
        role=i.role,
        invite_url=f"{base}/invite/{i.token}",
        expires_at=i.expires_at,
        accepted_at=i.accepted_at,
        created_at=i.created_at,
        email_sent=email_sent,
        in_app_notified=in_app_notified,
    )

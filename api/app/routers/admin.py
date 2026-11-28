from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import CurrentUser, require_platform_admin
from app.database import get_db
from app.models import (
    Check,
    Organization,
    OrgMember,
    OrgRole,
    Subscription,
    User,
)
from app.plans import PlanId, limits_for
from app.schemas import (
    AdminOrgOut,
    AdminStatsOut,
    AdminUserDetailOut,
    AdminUserOut,
    AdminUserUpdate,
    CheckOut,
    OrgOut,
)

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/stats", response_model=AdminStatsOut)
async def admin_stats(
    _admin: Annotated[CurrentUser, Depends(require_platform_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    users = await db.execute(select(func.count(User.id)))
    orgs = await db.execute(select(func.count(Organization.id)))
    checks = await db.execute(select(func.count(Check.id)))
    return AdminStatsOut(
        users_count=int(users.scalar() or 0),
        orgs_count=int(orgs.scalar() or 0),
        checks_count=int(checks.scalar() or 0),
    )


@router.get("/users", response_model=list[AdminUserOut])
async def list_users(
    _admin: Annotated[CurrentUser, Depends(require_platform_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(User).order_by(User.created_at.desc()).limit(500))
    users = result.scalars().all()
    out: list[AdminUserOut] = []
    for user in users:
        plan = await _primary_org_plan(db, user.id)
        out.append(
            AdminUserOut(
                id=user.id,
                email=user.email,
                display_name=user.display_name,
                created_at=user.created_at,
                plan=plan,
                is_platform_admin=bool(getattr(user, "is_platform_admin", False)),
            )
        )
    return out


@router.get("/users/{user_id}", response_model=AdminUserDetailOut)
async def get_user_detail(
    user_id: UUID,
    _admin: Annotated[CurrentUser, Depends(require_platform_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    user = await db.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found")
    return await _user_detail_out(db, user)


@router.patch("/users/{user_id}", response_model=AdminUserDetailOut)
async def update_user(
    user_id: UUID,
    body: AdminUserUpdate,
    admin: Annotated[CurrentUser, Depends(require_platform_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    user = await db.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found")

    if body.display_name is not None:
        user.display_name = body.display_name.strip() or None

    if body.is_platform_admin is not None:
        if body.is_platform_admin is False and user.id == admin.user.id:
            admins = await db.execute(
                select(func.count(User.id)).where(User.is_platform_admin.is_(True))
            )
            if int(admins.scalar() or 0) <= 1:
                raise HTTPException(
                    400,
                    "Нельзя снять права платформенного администратора с единственного админа",
                )
        user.is_platform_admin = body.is_platform_admin

    if body.memberships:
        for item in body.memberships:
            result = await db.execute(
                select(OrgMember).where(
                    OrgMember.org_id == item.org_id,
                    OrgMember.user_id == user_id,
                )
            )
            member = result.scalar_one_or_none()
            if not member:
                raise HTTPException(
                    404,
                    f"Пользователь не состоит в организации {item.org_id}",
                )
            if member.role == OrgRole.owner and item.role != OrgRole.owner:
                owners = await db.execute(
                    select(func.count(OrgMember.id)).where(
                        OrgMember.org_id == item.org_id,
                        OrgMember.role == OrgRole.owner,
                    )
                )
                if int(owners.scalar() or 0) <= 1:
                    raise HTTPException(
                        400,
                        "В организации должен остаться хотя бы один владелец",
                    )
            member.role = item.role

    await db.commit()
    await db.refresh(user)
    return await _user_detail_out(db, user)


@router.get("/orgs", response_model=list[AdminOrgOut])
async def list_orgs(
    _admin: Annotated[CurrentUser, Depends(require_platform_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(Organization).order_by(Organization.created_at.desc()))
    orgs = result.scalars().all()
    limits = limits_for(PlanId.starter)
    out: list[AdminOrgOut] = []
    for org in orgs:
        mc = await db.execute(select(func.count(OrgMember.id)).where(OrgMember.org_id == org.id))
        cc = await db.execute(select(func.count(Check.id)).where(Check.org_id == org.id))
        out.append(
            AdminOrgOut(
                id=org.id,
                name=org.name,
                slug=org.slug,
                members_count=int(mc.scalar() or 0),
                checks_count=int(cc.scalar() or 0),
                checks_limit=limits.max_checks,
                agents_limit=limits.max_agents,
                created_at=org.created_at,
            )
        )
    return out


async def _user_detail_out(db: AsyncSession, user: User) -> AdminUserDetailOut:
    memberships = await db.execute(
        select(OrgMember, Organization)
        .join(Organization, Organization.id == OrgMember.org_id)
        .where(OrgMember.user_id == user.id)
    )
    orgs: list[OrgOut] = []
    org_ids: list[UUID] = []
    for member, org in memberships.all():
        org_ids.append(org.id)
        orgs.append(OrgOut(id=org.id, name=org.name, slug=org.slug, role=member.role))

    checks: list[CheckOut] = []
    if org_ids:
        cr = await db.execute(select(Check).where(Check.org_id.in_(org_ids)).limit(100))
        checks = [CheckOut.model_validate(c) for c in cr.scalars().all()]

    sub_status = None
    past_due = False
    if org_ids:
        sr = await db.execute(select(Subscription).where(Subscription.org_id == org_ids[0]))
        sub = sr.scalar_one_or_none()
        if sub:
            sub_status = sub.status
            past_due = sub.status == "past_due"

    return AdminUserDetailOut(
        id=user.id,
        email=user.email,
        display_name=user.display_name,
        created_at=user.created_at,
        plan=await _primary_org_plan(db, user.id),
        is_platform_admin=bool(getattr(user, "is_platform_admin", False)),
        orgs=orgs,
        checks=checks,
        subscription_status=sub_status,
        past_due=past_due,
    )


async def _primary_org_plan(db: AsyncSession, user_id: UUID) -> str | None:
    row = await db.execute(
        select(Organization)
        .join(OrgMember, OrgMember.org_id == Organization.id)
        .where(OrgMember.user_id == user_id)
        .order_by(Organization.created_at)
        .limit(1)
    )
    org = row.scalar_one_or_none()
    return getattr(org, "plan", None) if org else None

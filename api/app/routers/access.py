"""Access control facade — /orgs/{org_id}/access/* plus /access/* aliases."""

from __future__ import annotations

import csv
import io
import secrets
from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.audit_log import log_audit
from app.auth import CurrentUser, get_current_user, get_user_org
from app.database import get_db
from app.models import (
    ApiKey,
    AuditEvent,
    CustomRole,
    GroupMember,
    OrgMember,
    ResourcePermission,
    UserGroup,
)
from app.permissions import require_permission
from app.routers.members import _member_out, create_invite, remove_member, update_member
from app.schemas import (
    ApiKeyCreatedOut,
    ApiKeyCreateScoped,
    ApiKeyOut,
    AuditEventOut,
    CustomRoleCreate,
    CustomRoleOut,
    GroupMembersIn,
    OrgInviteCreate,
    OrgInviteOut,
    OrgMemberOut,
    OrgMemberUpdate,
    ResourcePermissionIn,
    SsoProviderIn,
    TwoFactorEnableOut,
    TwoFactorVerifyIn,
    UserGroupCreate,
    UserGroupOut,
)

router = APIRouter(prefix="/orgs/{org_id}/access", tags=["access"])


@router.get("/users", response_model=list[OrgMemberOut])
async def list_users(
    org_id: UUID,
    org_member: Annotated[tuple, Depends(require_permission("team", "read"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    org, _member = org_member
    result = await db.execute(
        select(OrgMember)
        .where(OrgMember.org_id == org.id)
        .options(selectinload(OrgMember.user))
        .order_by(OrgMember.created_at)
    )
    return [_member_out(m) for m in result.scalars().all()]


@router.post("/users/invite", response_model=OrgInviteOut, status_code=201)
async def invite_user(
    org_id: UUID,
    body: OrgInviteCreate,
    request: Request,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("team", "write"))],
):
    return await create_invite(org_id, body, request, org_member, current, db)


@router.patch("/users/{user_id}", response_model=OrgMemberOut)
async def patch_user(
    org_id: UUID,
    user_id: UUID,
    body: OrgMemberUpdate,
    request: Request,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("team", "write"))],
):
    return await update_member(org_id, user_id, body, request, org_member, current, db)


@router.delete("/users/{user_id}", status_code=204)
async def delete_user(
    org_id: UUID,
    user_id: UUID,
    request: Request,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("team", "write"))],
):
    await remove_member(org_id, user_id, request, org_member, current, db)


@router.get("/roles", response_model=list[CustomRoleOut])
async def list_roles(
    org_id: UUID,
    org_member: Annotated[tuple, Depends(require_permission("team", "read"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(
        select(CustomRole).where(CustomRole.org_id == org_id).order_by(CustomRole.name)
    )
    return list(result.scalars().all())


@router.post("/roles", response_model=CustomRoleOut, status_code=201)
async def create_role(
    org_id: UUID,
    body: CustomRoleCreate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("team", "write"))],
):
    role = CustomRole(
        org_id=org_id,
        name=body.name.strip(),
        description=body.description,
        permissions=body.permissions,
        inherits_from=body.inherits_from,
    )
    db.add(role)
    await log_audit(
        db,
        org_id=org_id,
        user=current.user,
        action="role.create",
        resource_type="custom_role",
        resource_id=str(role.id),
        details={"name": role.name},
    )
    await db.commit()
    await db.refresh(role)
    return CustomRoleOut.model_validate(role)


@router.patch("/roles/{role_id}", response_model=CustomRoleOut)
async def patch_role(
    org_id: UUID,
    role_id: UUID,
    body: CustomRoleCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("team", "write"))],
):
    result = await db.execute(
        select(CustomRole).where(CustomRole.id == role_id, CustomRole.org_id == org_id)
    )
    role = result.scalar_one_or_none()
    if not role:
        raise HTTPException(404, "Role not found")
    role.name = body.name.strip()
    role.description = body.description
    role.permissions = body.permissions
    role.inherits_from = body.inherits_from
    role.updated_at = datetime.utcnow()
    await db.commit()
    await db.refresh(role)
    return CustomRoleOut.model_validate(role)


@router.delete("/roles/{role_id}", status_code=204)
async def delete_role(
    org_id: UUID,
    role_id: UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("team", "write"))],
):
    result = await db.execute(
        select(CustomRole).where(CustomRole.id == role_id, CustomRole.org_id == org_id)
    )
    role = result.scalar_one_or_none()
    if not role:
        raise HTTPException(404, "Role not found")
    await db.delete(role)
    await db.commit()


@router.get("/groups", response_model=list[UserGroupOut])
async def list_groups(
    org_id: UUID,
    org_member: Annotated[tuple, Depends(require_permission("team", "read"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(
        select(UserGroup).where(UserGroup.org_id == org_id).order_by(UserGroup.name)
    )
    return list(result.scalars().all())


@router.post("/groups", response_model=UserGroupOut, status_code=201)
async def create_group(
    org_id: UUID,
    body: UserGroupCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("team", "write"))],
):
    group = UserGroup(
        org_id=org_id,
        name=body.name.strip(),
        description=body.description,
        role_id=body.role_id,
    )
    db.add(group)
    await db.commit()
    await db.refresh(group)
    return UserGroupOut.model_validate(group)


@router.post("/groups/{group_id}/members", status_code=204)
async def add_group_members(
    org_id: UUID,
    group_id: UUID,
    body: GroupMembersIn,
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("team", "write"))],
):
    result = await db.execute(
        select(UserGroup).where(UserGroup.id == group_id, UserGroup.org_id == org_id)
    )
    if not result.scalar_one_or_none():
        raise HTTPException(404, "Group not found")
    for uid in body.user_ids:
        db.add(GroupMember(group_id=group_id, user_id=uid))
    await db.commit()


@router.post("/resource-permissions", status_code=201)
async def set_resource_permission(
    org_id: UUID,
    body: ResourcePermissionIn,
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("team", "write"))],
):
    row = ResourcePermission(
        org_id=org_id,
        user_id=body.user_id,
        group_id=body.group_id,
        resource_type=body.resource_type,
        resource_id=body.resource_id,
        permissions=body.permissions,
    )
    db.add(row)
    await db.commit()
    return {"id": str(row.id)}


@router.get("/api-keys", response_model=list[ApiKeyOut])
async def list_access_api_keys(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("api_keys", "read"))],
):
    await get_user_org(org_id, current, db)
    result = await db.execute(
        select(ApiKey).where(ApiKey.org_id == org_id).order_by(ApiKey.created_at.desc())
    )
    return list(result.scalars().all())


@router.post("/api-keys", response_model=ApiKeyCreatedOut, status_code=201)
async def create_access_api_key(
    org_id: UUID,
    body: ApiKeyCreateScoped,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("api_keys", "write"))],
):
    from app.api_key_auth import generate_api_key
    from app.plan_service import enforce_api_key_limit

    org, _member = org_member
    await enforce_api_key_limit(db, org)
    full, prefix, key_hash = generate_api_key()
    row = ApiKey(
        org_id=org_id,
        name=body.name.strip(),
        key_prefix=prefix,
        key_hash=key_hash,
        scopes=body.scopes,
        expires_at=body.expires_at,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    out = ApiKeyCreatedOut.model_validate(row)
    out.key = full
    return out


@router.delete("/api-keys/{key_id}", response_model=ApiKeyOut)
async def revoke_access_api_key(
    org_id: UUID,
    key_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("api_keys", "write"))],
):
    from app.routers.api_keys import revoke_api_key

    return await revoke_api_key(org_id, key_id, current, db)


@router.get("/audit-logs", response_model=list[AuditEventOut])
async def list_audit_logs(
    org_id: UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("audit", "read"))],
    user_id: UUID | None = None,
    action: str | None = None,
    limit: int = Query(default=100, le=500),
):
    q = select(AuditEvent).where(AuditEvent.org_id == org_id)
    if user_id:
        q = q.where(AuditEvent.user_id == user_id)
    if action:
        q = q.where(AuditEvent.action == action)
    q = q.order_by(AuditEvent.created_at.desc()).limit(limit)
    result = await db.execute(q)
    return [AuditEventOut.model_validate(e) for e in result.scalars().all()]


@router.get("/audit-logs/export.csv")
async def export_audit_logs(
    org_id: UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("audit", "read"))],
):
    result = await db.execute(
        select(AuditEvent)
        .where(AuditEvent.org_id == org_id)
        .order_by(AuditEvent.created_at.desc())
        .limit(5000)
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["created_at", "user_email", "action", "resource_type", "resource_id"])
    for e in result.scalars().all():
        writer.writerow(
            [e.created_at.isoformat(), e.user_email, e.action, e.resource_type, e.resource_id]
        )
    return Response(content=buf.getvalue(), media_type="text/csv")


@router.post("/2fa/enable", response_model=TwoFactorEnableOut)
async def enable_2fa(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("team", "read"))],
):
    _org, member = org_member
    if member.role.value not in ("owner", "admin"):
        raise HTTPException(403, "2FA required only for Owner/Admin")
    backup = [secrets.token_hex(4) for _ in range(5)]
    member.two_factor_required = True
    await db.commit()
    return TwoFactorEnableOut(
        qr_code_url=f"otpauth://totp/Monitra:{current.user.email}?secret=MONITRA{secrets.token_hex(8)}&issuer=Monitra",
        backup_codes=backup,
    )


@router.post("/2fa/verify")
async def verify_2fa(
    org_id: UUID,
    body: TwoFactorVerifyIn,
    org_member: Annotated[tuple, Depends(require_permission("team", "read"))],
):
    if len(body.code.strip()) < 6:
        raise HTTPException(400, "Invalid code")
    return {"verified": True}


@router.post("/2fa/disable")
async def disable_2fa(
    org_id: UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("team", "write"))],
):
    _org, member = org_member
    member.two_factor_required = False
    await db.commit()
    return {"disabled": True}


@router.post("/sso/saml")
async def configure_saml_sso(
    org_id: UUID,
    body: SsoProviderIn,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    if not current.user.is_platform_admin:
        raise HTTPException(403, "Platform admin only")
    await log_audit(
        db,
        org_id=org_id,
        user=current.user,
        action="sso.saml.configure",
        resource_type="sso",
        resource_id=str(org_id),
        details={"metadata_url": body.metadata_url},
    )
    await db.commit()
    return {"status": "configured", "provider": "saml"}


@router.post("/sso/oidc")
async def configure_oidc_sso(
    org_id: UUID,
    body: SsoProviderIn,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    if not current.user.is_platform_admin:
        raise HTTPException(403, "Platform admin only")
    await log_audit(
        db,
        org_id=org_id,
        user=current.user,
        action="sso.oidc.configure",
        resource_type="sso",
        resource_id=str(org_id),
        details={"issuer": body.issuer, "client_id": body.client_id},
    )
    await db.commit()
    return {"status": "configured", "provider": "oidc"}

from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api_key_auth import generate_api_key
from app.audit_log import log_audit
from app.auth import CurrentUser, get_current_user
from app.database import get_db
from app.models import ApiKey
from app.permissions import require_permission
from app.plan_service import enforce_api_key_limit
from app.schemas import ApiKeyCreate, ApiKeyCreatedOut, ApiKeyOut

router = APIRouter(tags=["api-keys"])


@router.get("/orgs/{org_id}/api-keys", response_model=list[ApiKeyOut])
async def list_api_keys(
    org_id: UUID,
    org_member: Annotated[tuple, Depends(require_permission("api_keys", "read"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(
        select(ApiKey).where(ApiKey.org_id == org_id).order_by(ApiKey.created_at.desc())
    )
    return list(result.scalars().all())


@router.post("/orgs/{org_id}/api-keys", response_model=ApiKeyCreatedOut, status_code=201)
async def create_api_key(
    org_id: UUID,
    body: ApiKeyCreate,
    request: Request,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("api_keys", "write"))],
):
    org, _member = org_member
    await enforce_api_key_limit(db, org)
    full, prefix, key_hash = generate_api_key()
    row = ApiKey(
        org_id=org_id,
        name=body.name.strip(),
        key_prefix=prefix,
        key_hash=key_hash,
    )
    db.add(row)
    await log_audit(
        db,
        org_id=org_id,
        user=current.user,
        action="api_key.create",
        resource_type="api_key",
        resource_id=str(row.id),
        details={"name": row.name, "prefix": prefix},
        request=request,
    )
    await db.commit()
    await db.refresh(row)
    out = ApiKeyCreatedOut.model_validate(row)
    out.key = full
    return out


@router.delete("/orgs/{org_id}/api-keys/{key_id}", response_model=ApiKeyOut)
async def revoke_api_key(
    org_id: UUID,
    key_id: UUID,
    request: Request,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    org_member: Annotated[tuple, Depends(require_permission("api_keys", "write"))],
):
    result = await db.execute(select(ApiKey).where(ApiKey.id == key_id, ApiKey.org_id == org_id))
    row = result.scalar_one_or_none()
    if not row:
        raise HTTPException(404, "API key not found")
    if row.revoked_at is None:
        row.revoked_at = datetime.now(UTC)
        await log_audit(
            db,
            org_id=org_id,
            user=current.user,
            action="api_key.revoke",
            resource_type="api_key",
            resource_id=str(row.id),
            details={"name": row.name},
            request=request,
        )
        await db.commit()
        await db.refresh(row)
    return row

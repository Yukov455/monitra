from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import CurrentUser, get_current_user
from app.database import get_db
from app.models import Organization, OrgMember
from app.schemas import OrgOut

router = APIRouter(prefix="/orgs", tags=["organizations"])


@router.get("", response_model=list[OrgOut])
async def list_orgs(
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(
        select(Organization, OrgMember.role)
        .join(OrgMember, OrgMember.org_id == Organization.id)
        .where(OrgMember.user_id == current.user.id)
    )
    out = []
    for org, role in result.all():
        item = OrgOut.model_validate(org)
        item.role = role
        out.append(item)
    return out


@router.get("/{org_id}", response_model=OrgOut)
async def get_org(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(
        select(Organization, OrgMember.role)
        .join(OrgMember, OrgMember.org_id == Organization.id)
        .where(OrgMember.user_id == current.user.id, Organization.id == org_id)
    )
    row = result.first()
    if not row:
        raise HTTPException(404, "Organization not found")
    org, role = row
    item = OrgOut.model_validate(org)
    item.role = role
    return item

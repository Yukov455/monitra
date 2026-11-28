from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import CurrentUser, get_current_user, get_user_org
from app.database import get_db
from app.plan_service import build_plan_usage
from app.schemas import OrgPlanOut

router = APIRouter(tags=["plan"])


@router.get("/orgs/{org_id}/plan", response_model=OrgPlanOut)
async def get_org_plan(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    org, _member = await get_user_org(org_id, current, db)
    return OrgPlanOut(**await build_plan_usage(db, org))

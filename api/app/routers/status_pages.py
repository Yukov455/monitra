import re
import uuid
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import CurrentUser, get_current_user, get_user_org
from app.database import get_db
from app.models import (
    Check,
    CheckStatus,
    Rack,
    RackServer,
    ServerHealthStatus,
    StatusComponent,
    StatusPage,
)
from app.plan_service import enforce_status_page_limit
from app.schemas import (
    StatusComponentCreate,
    StatusComponentOut,
    StatusComponentPublic,
    StatusComponentUpdate,
    StatusPageConfigOut,
    StatusPageConfigUpdate,
    StatusPageCreate,
    StatusPageDetailOut,
    StatusPagePublic,
)

router = APIRouter(tags=["status-pages"])

DEMO_ORG_ID = uuid.UUID("00000000-0000-4000-8000-000000000001")
public_router = APIRouter(prefix="/public/status-pages", tags=["status-pages"])

SLUG_RE = re.compile(r"^[a-z0-9]([a-z0-9-]*[a-z0-9])?$")


def _component_out(c: StatusComponent) -> StatusComponentOut:
    return StatusComponentOut(
        id=c.id,
        status_page_id=c.status_page_id,
        name=c.name,
        description=c.description,
        group=c.group_name,
        link_type=c.link_type,
        check_id=c.check_id,
        rack_server_id=c.rack_server_id,
        manual_status=CheckStatus(c.manual_status) if c.manual_status else None,
        display_order=c.display_order,
        show_metrics=c.show_metrics,
    )


def _page_config(page: StatusPage, component_count: int) -> StatusPageConfigOut:
    return StatusPageConfigOut(
        id=page.id,
        org_id=page.org_id,
        name=page.title,
        slug=page.slug,
        description=page.description,
        published=page.is_public,
        monitor_count=component_count,
        custom_domain=None,
    )


def _rack_to_check_status(status: ServerHealthStatus) -> CheckStatus:
    if status == ServerHealthStatus.up:
        return CheckStatus.up
    if status == ServerHealthStatus.down:
        return CheckStatus.down
    if status == ServerHealthStatus.degraded:
        return CheckStatus.degraded
    return CheckStatus.pending


async def _resolve_component_status(
    comp: StatusComponent,
    checks: dict[UUID, Check],
    servers: dict[UUID, RackServer],
) -> StatusComponentPublic:
    status = CheckStatus.up
    uptime: float | None = None
    response_ms: int | None = None

    if comp.link_type == "manual" and comp.manual_status:
        status = CheckStatus(comp.manual_status)
    elif comp.link_type == "rack_server" and comp.rack_server_id:
        server = servers.get(comp.rack_server_id)
        if server:
            status = _rack_to_check_status(server.ping_status)
    elif comp.check_id:
        check = checks.get(comp.check_id)
        if check:
            status = check.status
            if comp.show_metrics:
                uptime = float(check.uptime_percent or 0)
                response_ms = check.last_response_ms

    return StatusComponentPublic(
        id=comp.id,
        name=comp.name,
        description=comp.description,
        group=comp.group_name,
        status=status,
        show_metrics=comp.show_metrics,
        uptime_percent=uptime,
        last_response_ms=response_ms,
        link_type=comp.link_type,
    )


async def _load_page_components(db: AsyncSession, page_id: UUID) -> list[StatusComponent]:
    result = await db.execute(
        select(StatusComponent)
        .where(StatusComponent.status_page_id == page_id)
        .order_by(StatusComponent.display_order, StatusComponent.name)
    )
    return list(result.scalars().all())


@router.get("/orgs/{org_id}/status-pages", response_model=list[StatusPageConfigOut])
async def list_status_pages(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    result = await db.execute(
        select(StatusPage, func.count(StatusComponent.id))
        .outerjoin(StatusComponent, StatusComponent.status_page_id == StatusPage.id)
        .where(StatusPage.org_id == org_id)
        .group_by(StatusPage.id)
        .order_by(StatusPage.title)
    )
    return [_page_config(page, count or 0) for page, count in result.all()]


@router.post("/orgs/{org_id}/status-pages", response_model=StatusPageConfigOut, status_code=201)
async def create_status_page(
    org_id: UUID,
    body: StatusPageCreate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    org, _member = await get_user_org(org_id, current, db)
    await enforce_status_page_limit(db, org)
    slug = body.slug.strip().lower()
    if not SLUG_RE.match(slug):
        raise HTTPException(400, "Invalid slug")
    existing = await db.scalar(select(StatusPage.id).where(StatusPage.slug == slug))
    if existing:
        raise HTTPException(409, "Slug already in use")
    page = StatusPage(
        org_id=org_id,
        slug=slug,
        title=body.name.strip(),
        description=body.description,
        is_public=body.published,
    )
    db.add(page)
    await db.commit()
    await db.refresh(page)
    return _page_config(page, 0)


@router.get("/orgs/{org_id}/status-pages/{page_id}", response_model=StatusPageDetailOut)
async def get_status_page(
    org_id: UUID,
    page_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    page = await db.scalar(
        select(StatusPage).where(StatusPage.id == page_id, StatusPage.org_id == org_id)
    )
    if not page:
        raise HTTPException(404, "Status page not found")
    components = await _load_page_components(db, page.id)
    out = _page_config(page, len(components))
    return StatusPageDetailOut(
        **out.model_dump(), components=[_component_out(c) for c in components]
    )


@router.patch("/orgs/{org_id}/status-pages/{page_id}", response_model=StatusPageConfigOut)
async def update_status_page(
    org_id: UUID,
    page_id: UUID,
    body: StatusPageConfigUpdate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    page = await db.scalar(
        select(StatusPage).where(StatusPage.id == page_id, StatusPage.org_id == org_id)
    )
    if not page:
        raise HTTPException(404, "Status page not found")
    if body.published is not None:
        page.is_public = body.published
    if body.name is not None:
        page.title = body.name.strip()
    if body.description is not None:
        page.description = body.description
    if body.slug is not None:
        slug = body.slug.strip().lower()
        if not SLUG_RE.match(slug):
            raise HTTPException(400, "Invalid slug")
        taken = await db.scalar(
            select(StatusPage.id).where(StatusPage.slug == slug, StatusPage.id != page.id)
        )
        if taken:
            raise HTTPException(409, "Slug already in use")
        page.slug = slug
    await db.commit()
    await db.refresh(page)
    count = await db.scalar(
        select(func.count(StatusComponent.id)).where(StatusComponent.status_page_id == page.id)
    )
    return _page_config(page, count or 0)


@router.get(
    "/orgs/{org_id}/status-pages/{page_id}/components",
    response_model=list[StatusComponentOut],
)
async def list_components(
    org_id: UUID,
    page_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    page = await db.scalar(
        select(StatusPage).where(StatusPage.id == page_id, StatusPage.org_id == org_id)
    )
    if not page:
        raise HTTPException(404, "Status page not found")
    components = await _load_page_components(db, page_id)
    return [_component_out(c) for c in components]


@router.post(
    "/orgs/{org_id}/status-pages/{page_id}/components",
    response_model=StatusComponentOut,
    status_code=201,
)
async def create_component(
    org_id: UUID,
    page_id: UUID,
    body: StatusComponentCreate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    page = await db.scalar(
        select(StatusPage).where(StatusPage.id == page_id, StatusPage.org_id == org_id)
    )
    if not page:
        raise HTTPException(404, "Status page not found")
    await _validate_component_links(
        org_id, body.link_type, body.check_id, body.rack_server_id, body.manual_status, db
    )
    comp = StatusComponent(
        status_page_id=page_id,
        name=body.name.strip(),
        description=body.description,
        group_name=body.group,
        link_type=body.link_type,
        check_id=body.check_id,
        rack_server_id=body.rack_server_id,
        manual_status=body.manual_status.value if body.manual_status else None,
        display_order=body.display_order,
        show_metrics=body.show_metrics,
    )
    db.add(comp)
    await db.commit()
    await db.refresh(comp)
    return _component_out(comp)


@router.patch(
    "/orgs/{org_id}/status-pages/{page_id}/components/{component_id}",
    response_model=StatusComponentOut,
)
async def update_component(
    org_id: UUID,
    page_id: UUID,
    component_id: UUID,
    body: StatusComponentUpdate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    comp = await _get_component(db, org_id, page_id, component_id)
    link_type = body.link_type or comp.link_type
    check_id = body.check_id if body.check_id is not None else comp.check_id
    rack_id = body.rack_server_id if body.rack_server_id is not None else comp.rack_server_id
    manual = (
        body.manual_status
        if body.manual_status is not None
        else (CheckStatus(comp.manual_status) if comp.manual_status else None)
    )
    if (
        body.link_type is not None
        or body.check_id is not None
        or body.rack_server_id is not None
        or body.manual_status is not None
    ):
        await _validate_component_links(org_id, link_type, check_id, rack_id, manual, db)
    if body.name is not None:
        comp.name = body.name.strip()
    if body.description is not None:
        comp.description = body.description
    if body.group is not None:
        comp.group_name = body.group
    if body.link_type is not None:
        comp.link_type = body.link_type
        comp.check_id = None
        comp.rack_server_id = None
        comp.manual_status = None
    if body.check_id is not None:
        comp.check_id = body.check_id
    if body.rack_server_id is not None:
        comp.rack_server_id = body.rack_server_id
    if body.manual_status is not None:
        comp.manual_status = body.manual_status.value
    if body.display_order is not None:
        comp.display_order = body.display_order
    if body.show_metrics is not None:
        comp.show_metrics = body.show_metrics
    await db.commit()
    await db.refresh(comp)
    return _component_out(comp)


@router.delete(
    "/orgs/{org_id}/status-pages/{page_id}/components/{component_id}",
    status_code=204,
)
async def delete_component(
    org_id: UUID,
    page_id: UUID,
    component_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    comp = await _get_component(db, org_id, page_id, component_id)
    await db.delete(comp)
    await db.commit()


async def _get_component(
    db: AsyncSession, org_id: UUID, page_id: UUID, component_id: UUID
) -> StatusComponent:
    comp = await db.scalar(
        select(StatusComponent)
        .join(StatusPage, StatusPage.id == StatusComponent.status_page_id)
        .where(
            StatusComponent.id == component_id,
            StatusComponent.status_page_id == page_id,
            StatusPage.org_id == org_id,
        )
    )
    if not comp:
        raise HTTPException(404, "Component not found")
    return comp


async def _validate_component_links(
    org_id: UUID,
    link_type: str,
    check_id: UUID | None,
    rack_server_id: UUID | None,
    manual_status: CheckStatus | None,
    db: AsyncSession,
) -> None:
    if link_type == "check":
        if not check_id:
            raise HTTPException(400, "check_id required")
        ok = await db.scalar(select(Check.id).where(Check.id == check_id, Check.org_id == org_id))
        if not ok:
            raise HTTPException(400, "Check not found")
    elif link_type == "rack_server":
        if not rack_server_id:
            raise HTTPException(400, "rack_server_id required")
        ok = await db.scalar(
            select(RackServer.id)
            .join(Rack, Rack.id == RackServer.rack_id)
            .where(RackServer.id == rack_server_id, Rack.org_id == org_id)
        )
        if not ok:
            raise HTTPException(400, "Rack server not found")
    elif link_type == "manual":
        if not manual_status:
            raise HTTPException(400, "manual_status required")
    else:
        raise HTTPException(400, "Invalid link_type")


@public_router.get("/{slug}", response_model=StatusPagePublic)
async def public_status(slug: str, db: AsyncSession = Depends(get_db)):
    """Public status page (no auth)."""
    page = await db.scalar(select(StatusPage).where(StatusPage.slug == slug, StatusPage.is_public))
    if not page:
        if slug != "demo":
            raise HTTPException(404, "Status page not found")
        result = await db.execute(select(Check).where(Check.org_id == DEMO_ORG_ID).limit(50))
        checks = result.scalars().all()
        components = [
            StatusComponentPublic(
                id=c.id,
                name=c.name,
                description=None,
                group="Сервисы",
                status=c.status,
                show_metrics=True,
                uptime_percent=float(c.uptime_percent or 0),
                last_response_ms=c.last_response_ms,
                link_type="check",
            )
            for c in checks
        ]
        return StatusPagePublic(
            slug="demo",
            title="Monitra Demo Status",
            description="All systems operational",
            components=components,
        )

    components = await _load_page_components(db, page.id)
    check_ids = [c.check_id for c in components if c.check_id]
    server_ids = [c.rack_server_id for c in components if c.rack_server_id]
    checks_map: dict[UUID, Check] = {}
    servers_map: dict[UUID, RackServer] = {}
    if check_ids:
        result = await db.execute(select(Check).where(Check.id.in_(check_ids)))
        checks_map = {c.id: c for c in result.scalars().all()}
    if server_ids:
        result = await db.execute(select(RackServer).where(RackServer.id.in_(server_ids)))
        servers_map = {s.id: s for s in result.scalars().all()}

    # Empty component list is intentional: do not fall back to all org checks
    # (that leaked unpublished monitors onto the public page).
    public_components = [
        await _resolve_component_status(c, checks_map, servers_map) for c in components
    ]

    return StatusPagePublic(
        slug=page.slug,
        title=page.title,
        description=page.description,
        components=public_components,
    )

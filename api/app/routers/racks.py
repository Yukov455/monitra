from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.auth import CurrentUser, get_current_user, get_user_org
from app.database import get_db
from app.models import Rack, RackServer
from app.plan_service import enforce_rack_limit, enforce_rack_server_limit
from app.schemas import (
    PortCheck,
    RackCreate,
    RackOut,
    RackServerCreate,
    RackServerOut,
    RackServerUpdate,
    RackUpdate,
)

router = APIRouter(tags=["racks"])


def _server_out(server: RackServer) -> RackServerOut:
    ports = [PortCheck(**p) if isinstance(p, dict) else p for p in (server.ports or [])]
    return RackServerOut(
        id=server.id,
        rack_id=server.rack_id,
        name=server.name,
        hostname=server.hostname,
        u_position=server.u_position,
        u_height=server.u_height,
        ping_enabled=server.ping_enabled,
        ping_target=server.ping_target,
        ping_status=server.ping_status,
        agent_host=server.agent_host,
        ports=ports,
        power_draw_watts=getattr(server, "power_draw_watts", None),
        thermal_status=getattr(server, "thermal_status", None),
        network_uplink_speed_mbps=getattr(server, "network_uplink_speed_mbps", None),
        temperature_celsius=float(server.temperature_celsius)
        if getattr(server, "temperature_celsius", None) is not None
        else None,
        device_type=getattr(server, "device_type", None).value
        if getattr(server, "device_type", None) is not None
        and hasattr(getattr(server, "device_type", None), "value")
        else (getattr(server, "device_type", None) or "server"),
        reserved=bool(getattr(server, "reserved", False)),
    )


def _rack_out(rack: Rack) -> RackOut:
    return RackOut(
        id=rack.id,
        org_id=rack.org_id,
        name=rack.name,
        location=rack.location,
        height_u=rack.height_u,
        description=rack.description,
        hall_id=rack.hall_id,
        row_id=rack.row_id,
        map_x=rack.map_x,
        map_z=rack.map_z,
        map_rotation=rack.map_rotation or 0,
        servers=[_server_out(s) for s in rack.servers],
    )


@router.get("/orgs/{org_id}/racks", response_model=list[RackOut])
async def list_racks(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    result = await db.execute(
        select(Rack)
        .where(Rack.org_id == org_id)
        .options(selectinload(Rack.servers))
        .order_by(Rack.name)
    )
    return [_rack_out(r) for r in result.scalars().all()]


@router.post("/orgs/{org_id}/racks", response_model=RackOut, status_code=201)
async def create_rack(
    org_id: UUID,
    body: RackCreate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    org, _member = await get_user_org(org_id, current, db)
    await enforce_rack_limit(db, org)
    rack = Rack(org_id=org_id, **body.model_dump())
    db.add(rack)
    await db.commit()
    await db.refresh(rack, ["servers"])
    return _rack_out(rack)


@router.get("/orgs/{org_id}/racks/{rack_id}", response_model=RackOut)
async def get_rack(
    org_id: UUID,
    rack_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    rack = await _get_rack(db, org_id, rack_id)
    return _rack_out(rack)


@router.patch("/orgs/{org_id}/racks/{rack_id}", response_model=RackOut)
async def update_rack(
    org_id: UUID,
    rack_id: UUID,
    body: RackUpdate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    rack = await _get_rack(db, org_id, rack_id)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(rack, k, v)
    await db.commit()
    await db.refresh(rack, ["servers"])
    return _rack_out(rack)


@router.delete("/orgs/{org_id}/racks/{rack_id}", status_code=204)
async def delete_rack(
    org_id: UUID,
    rack_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    rack = await _get_rack(db, org_id, rack_id)
    await db.delete(rack)
    await db.commit()


def _validate_server_placement(
    rack: Rack,
    u_position: int,
    u_height: int,
    exclude_server_id: UUID | None = None,
) -> None:
    if u_position < 1 or u_height < 1:
        raise HTTPException(400, "Invalid U position")
    if u_position + u_height - 1 > rack.height_u:
        raise HTTPException(400, "Server exceeds rack height")
    for server in rack.servers:
        if exclude_server_id and server.id == exclude_server_id:
            continue
        for u in range(u_position, u_position + u_height):
            for occupied in range(server.u_position, server.u_position + server.u_height):
                if u == occupied:
                    raise HTTPException(400, "U position overlaps existing server")


@router.post(
    "/orgs/{org_id}/racks/{rack_id}/servers",
    response_model=RackServerOut,
    status_code=201,
)
async def create_server(
    org_id: UUID,
    rack_id: UUID,
    body: RackServerCreate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    org, _member = await get_user_org(org_id, current, db)
    await enforce_rack_server_limit(db, org, rack_id)
    rack = await _get_rack(db, org_id, rack_id)
    _validate_server_placement(rack, body.u_position, body.u_height)
    server = RackServer(
        rack_id=rack.id,
        ping_status=body.ping_status,
        ports=[p.model_dump() for p in body.ports],
        **body.model_dump(exclude={"ports", "ping_status"}),
    )
    db.add(server)
    await db.commit()
    await db.refresh(server)
    return _server_out(server)


@router.patch(
    "/orgs/{org_id}/racks/{rack_id}/servers/{server_id}",
    response_model=RackServerOut,
)
async def update_server(
    org_id: UUID,
    rack_id: UUID,
    server_id: UUID,
    body: RackServerUpdate,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    server = await _get_server(db, org_id, rack_id, server_id)
    rack = await _get_rack(db, org_id, rack_id)
    u_position = body.u_position if body.u_position is not None else server.u_position
    u_height = body.u_height if body.u_height is not None else server.u_height
    _validate_server_placement(rack, u_position, u_height, exclude_server_id=server_id)
    data = body.model_dump(exclude_unset=True)
    if "ports" in data and data["ports"] is not None:
        data["ports"] = [p.model_dump() if hasattr(p, "model_dump") else p for p in data["ports"]]
    for k, v in data.items():
        setattr(server, k, v)
    await db.commit()
    await db.refresh(server)
    return _server_out(server)


@router.delete("/orgs/{org_id}/racks/{rack_id}/servers/{server_id}", status_code=204)
async def delete_server(
    org_id: UUID,
    rack_id: UUID,
    server_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    server = await _get_server(db, org_id, rack_id, server_id)
    await db.delete(server)
    await db.commit()


async def _get_rack(db: AsyncSession, org_id: UUID, rack_id: UUID) -> Rack:
    result = await db.execute(
        select(Rack)
        .where(Rack.id == rack_id, Rack.org_id == org_id)
        .options(selectinload(Rack.servers))
    )
    rack = result.scalar_one_or_none()
    if not rack:
        raise HTTPException(404, "Rack not found")
    return rack


async def _get_server(db: AsyncSession, org_id: UUID, rack_id: UUID, server_id: UUID) -> RackServer:
    result = await db.execute(
        select(RackServer)
        .join(Rack, Rack.id == RackServer.rack_id)
        .where(RackServer.id == server_id, RackServer.rack_id == rack_id, Rack.org_id == org_id)
    )
    server = result.scalar_one_or_none()
    if not server:
        raise HTTPException(404, "Server not found")
    return server

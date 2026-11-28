"""Read-only inventory import scaffolding (NetBox / DCImanager).

Accepts a dry-run payload shaped like a future sync contract.
Does NOT write racks, call external APIs, or store credentials.
See docs/inventory-import-readonly.md.
"""

from __future__ import annotations

from enum import StrEnum
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, HttpUrl
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import CurrentUser, get_current_user, get_user_org
from app.database import get_db

router = APIRouter(tags=["inventory-import"])


class InventorySource(StrEnum):
    netbox = "netbox"
    dcimanager = "dcimanager"
    generic = "generic"


class ImportedDeviceIn(BaseModel):
    external_id: str = Field(min_length=1, max_length=255)
    name: str = Field(min_length=1, max_length=255)
    hostname: str | None = Field(default=None, max_length=255)
    rack_name: str | None = Field(default=None, max_length=255)
    u_position: int | None = Field(default=None, ge=1, le=60)
    u_height: int | None = Field(default=None, ge=1, le=4)
    device_type: Literal["server", "switch", "pdu", "other"] = "server"
    reserved: bool = False
    tags: list[str] = Field(default_factory=list)


class InventoryImportDryRunIn(BaseModel):
    """Contract sketch for future read-only sync — no live credentials."""

    source: InventorySource = InventorySource.generic
    # Optional documentation-only base URL; never used to fetch.
    source_base_url: HttpUrl | None = None
    devices: list[ImportedDeviceIn] = Field(default_factory=list)
    dry_run: Literal[True] = True


class InventoryImportDevicePreview(BaseModel):
    external_id: str
    name: str
    rack_name: str | None
    device_type: str
    reserved: bool
    action: Literal["would_create", "would_skip", "invalid"]
    reason: str | None = None


class InventoryImportDryRunOut(BaseModel):
    status: Literal["accepted_dry_run"]
    source: InventorySource
    message: str
    summary: dict
    devices: list[InventoryImportDevicePreview]
    docs: str = "/docs/inventory-import-readonly.md"


@router.post(
    "/orgs/{org_id}/inventory/import/dry-run",
    response_model=InventoryImportDryRunOut,
    summary="Validate a read-only inventory import payload (no writes)",
)
async def inventory_import_dry_run(
    org_id: UUID,
    body: InventoryImportDryRunIn,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await get_user_org(org_id, current, db)
    if not body.dry_run:
        raise HTTPException(400, "Only dry_run=true is supported in this scaffold")
    if len(body.devices) > 5000:
        raise HTTPException(400, "Too many devices (max 5000 per dry-run)")

    previews: list[InventoryImportDevicePreview] = []
    would_create = 0
    invalid = 0
    for d in body.devices:
        if not d.name.strip():
            invalid += 1
            previews.append(
                InventoryImportDevicePreview(
                    external_id=d.external_id,
                    name=d.name,
                    rack_name=d.rack_name,
                    device_type=d.device_type,
                    reserved=d.reserved,
                    action="invalid",
                    reason="name required",
                )
            )
            continue
        would_create += 1
        previews.append(
            InventoryImportDevicePreview(
                external_id=d.external_id,
                name=d.name,
                rack_name=d.rack_name,
                device_type=d.device_type,
                reserved=d.reserved,
                action="would_create",
                reason="Scaffold only — no DB write",
            )
        )

    return InventoryImportDryRunOut(
        status="accepted_dry_run",
        source=body.source,
        message=(
            "Dry-run accepted. Live NetBox/DCImanager sync is not enabled; "
            "Monitra remains observe-only (no BMC/power/OS control)."
        ),
        summary={
            "total": len(body.devices),
            "would_create": would_create,
            "invalid": invalid,
            "writes": 0,
        },
        devices=previews[:100],
    )


@router.get("/orgs/{org_id}/inventory/import/contract")
async def inventory_import_contract(
    org_id: UUID,
    current: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """OpenAPI-shaped placeholder describing the future sync contract."""
    await get_user_org(org_id, current, db)
    return {
        "version": 1,
        "mode": "read_only_import",
        "supported_sources": [s.value for s in InventorySource],
        "out_of_scope": [
            "BMC power/reboot",
            "OS install / PXE",
            "PDU outlet switch",
            "VLAN / port control",
            "IPAM provisioning",
            "storing upstream API credentials in this scaffold",
        ],
        "endpoints": {
            "dry_run": "POST /orgs/{org_id}/inventory/import/dry-run",
            "apply": "not implemented",
        },
        "device_fields": list(ImportedDeviceIn.model_fields.keys()),
        "docs": "docs/inventory-import-readonly.md",
    }

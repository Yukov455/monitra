"""Inventory import dry-run scaffold — schema-only (no FastAPI app import)."""

from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, Field, HttpUrl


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
    source: InventorySource = InventorySource.generic
    source_base_url: HttpUrl | None = None
    devices: list[ImportedDeviceIn] = Field(default_factory=list)
    dry_run: Literal[True] = True


def test_dry_run_payload_accepts_netbox_shape():
    body = InventoryImportDryRunIn(
        source=InventorySource.netbox,
        dry_run=True,
        devices=[
            ImportedDeviceIn(
                external_id="nb-1",
                name="web-01",
                hostname="10.0.0.1",
                rack_name="A1",
                u_position=10,
                u_height=1,
                device_type="server",
            )
        ],
    )
    assert body.dry_run is True
    assert body.devices[0].device_type == "server"


def test_router_module_documents_observe_only():
    from pathlib import Path

    text = (
        Path(__file__).resolve().parents[1].joinpath("app/routers/inventory_import.py").read_text()
    )
    assert "dry_run" in text
    assert "BMC" in text or "observe" in text.lower()

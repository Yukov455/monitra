"""Honest integrations catalog.

Only email, Telegram, and webhook are real alert channels today.
Other marketplace entries are listed as unavailable — never fake-connected.
Configure available channels under Alert contacts (`/alert-contacts`).
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException

from app.auth import CurrentUser, get_current_user
from app.integrations_catalog import AVAILABLE_IDS, CATALOG, integration_dict
from app.schemas import IntegrationOut

router = APIRouter(prefix="/integrations", tags=["integrations"])

# Re-export for tests / callers that imported private names.
_AVAILABLE_IDS = AVAILABLE_IDS
_CATALOG = CATALOG


def _integration(item: dict) -> IntegrationOut:
    data = integration_dict(item)
    return IntegrationOut(**data)


@router.get("", response_model=list[IntegrationOut])
async def list_integrations(
    current: Annotated[CurrentUser, Depends(get_current_user)],
):
    _ = current
    return [_integration(item) for item in CATALOG]


@router.post("/{integration_id}/toggle", response_model=IntegrationOut)
async def toggle_integration(
    integration_id: str,
    current: Annotated[CurrentUser, Depends(get_current_user)],
):
    """Deprecated fake toggle — integrations are not in-memory switches."""
    _ = current
    item = next((i for i in CATALOG if i["id"] == integration_id), None)
    if not item:
        raise HTTPException(404, "Integration not found")
    if integration_id not in AVAILABLE_IDS:
        raise HTTPException(
            400,
            "This integration is not available yet. Use email, Telegram, or webhook.",
        )
    raise HTTPException(
        400,
        "Configure this channel under Alert contacts (/alert-contacts), not via toggle.",
    )

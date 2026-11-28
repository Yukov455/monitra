"""Edition info exposed by /health and the plan endpoint."""

from __future__ import annotations

from app.config import settings


def edition_payload() -> dict:
    return {
        "edition": settings.edition,
        "upgrade_url": settings.pro_upgrade_url,
    }

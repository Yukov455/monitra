"""Set PostgreSQL session variable for Row-Level Security (Module 5)."""

from __future__ import annotations

from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


async def set_org_rls_context(db: AsyncSession, org_id: UUID | None) -> None:
    """Bind current org for RLS policies using app.current_org_id."""
    # set_config() supports bind params; SET LOCAL does not reliably accept :org_id.
    value = "" if org_id is None else str(org_id)
    await db.execute(
        text("SELECT set_config('app.current_org_id', :org_id, true)"),
        {"org_id": value},
    )

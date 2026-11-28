"""Public agent bootstrap (install one-liner, no auth)."""

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import PlainTextResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent_install import render_install_script
from app.database import get_db
from app.install_store import consume_install_bundle
from app.models import AgentToken

router = APIRouter(prefix="/public/agent", tags=["agent-public"])


@router.get("/install/{install_key}", response_class=PlainTextResponse)
async def public_install_script(
    install_key: str,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AgentToken).where(
            AgentToken.install_key == install_key,
            AgentToken.enabled.is_(True),
        )
    )
    row = result.scalar_one_or_none()
    if not row:
        raise HTTPException(404, "Install link not found")

    bundle = await consume_install_bundle(row.org_id, install_key)
    if not bundle:
        raise HTTPException(410, "Install link expired or already used")

    hostname = (bundle.get("hostname") or row.host_label or "").strip() or None
    script = render_install_script(
        token=bundle["token"],
        server_url=bundle["server_url"],
        hostname=hostname,
    )
    return PlainTextResponse(script, media_type="text/x-shellscript; charset=utf-8")

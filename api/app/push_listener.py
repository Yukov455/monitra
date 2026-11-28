"""Listen to check:events and send FCM push to org members."""

from __future__ import annotations

import asyncio
import json
import logging
from uuid import UUID

import redis.asyncio as aioredis
from sqlalchemy import select

from app.config import settings
from app.database import async_session
from app.fcm import send_push
from app.models import Check, DeviceToken, OrgMember

logger = logging.getLogger(__name__)


async def _tokens_for_org(org_id: UUID) -> list[str]:
    async with async_session() as db:
        result = await db.execute(
            select(DeviceToken.fcm_token)
            .join(OrgMember, OrgMember.user_id == DeviceToken.user_id)
            .where(OrgMember.org_id == org_id)
        )
        return list({row[0] for row in result.all()})


async def _check_name(check_id: UUID) -> str:
    async with async_session() as db:
        check = await db.get(Check, check_id)
        return check.name if check else "Проверка"


async def _handle_event(payload: str) -> None:
    try:
        ev = json.loads(payload)
    except json.JSONDecodeError:
        return

    status = ev.get("status")
    if status not in ("down", "up"):
        return

    org_id_raw = ev.get("org_id")
    check_id_raw = ev.get("check_id")
    if not org_id_raw or not check_id_raw:
        return

    try:
        org_id = UUID(org_id_raw)
        check_id = UUID(check_id_raw)
    except ValueError:
        return

    tokens = await _tokens_for_org(org_id)
    if not tokens:
        return

    check_name = await _check_name(check_id)
    message = ev.get("message") or ""

    if status == "down":
        title = f"🔴 {check_name} — недоступен"
        body = message or "Проверка не отвечает"
        event_type = "incident_open"
    else:
        title = f"🟢 {check_name} — восстановлен"
        body = message or "Проверка снова отвечает штатно"
        event_type = "incident_resolved"

    data = {
        "type": event_type,
        "check_id": str(check_id),
        "org_id": str(org_id),
        "status": status,
    }
    sent = await asyncio.to_thread(send_push, tokens, title=title, body=body, data=data)
    if sent:
        logger.info("FCM sent %s/%s for %s (%s)", sent, len(tokens), check_name, status)


async def push_listener_loop() -> None:
    if not settings.firebase_credentials_path.strip():
        logger.info("Push listener disabled (no Firebase credentials)")
        return

    rdb = aioredis.from_url(settings.redis_url, decode_responses=True)
    pubsub = rdb.pubsub()
    await pubsub.subscribe("check:events")
    logger.info("Push listener subscribed to check:events")

    try:
        async for msg in pubsub.listen():
            if msg.get("type") != "message":
                continue
            payload = msg.get("data")
            if not payload:
                continue
            try:
                await _handle_event(payload)
            except Exception:
                logger.exception("Push listener event error")
    except asyncio.CancelledError:
        raise
    finally:
        await pubsub.unsubscribe("check:events")
        await pubsub.close()
        await rdb.close()

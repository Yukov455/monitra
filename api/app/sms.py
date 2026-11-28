"""SMS notifications via SMS.ru (or stub when not configured)."""

from __future__ import annotations

import logging
import os

import httpx

logger = logging.getLogger(__name__)

SMSRU_API_KEY = os.environ.get("SMSRU_API_KEY", "")
SMSRU_FROM = os.environ.get("SMSRU_FROM", "Monitra")


async def send_sms(to: str, message: str) -> bool:
    if not SMSRU_API_KEY:
        logger.warning("SMSRU_API_KEY not set — SMS skipped to %s", to)
        return False
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get(
                "https://sms.ru/sms/send",
                params={
                    "api_id": SMSRU_API_KEY,
                    "to": to,
                    "msg": message,
                    "from": SMSRU_FROM,
                    "json": 1,
                },
            )
            data = resp.json()
            return data.get("status") == "OK"
    except Exception:
        logger.exception("SMS send failed")
        return False

"""Redis-backed application rate limiting.

Policy when Redis is unavailable (documented choice for launch readiness):
- **Install / public agent paths** (`/i/`, `/public/agent/install/`): **fail-closed**
  with HTTP 503. These are high-abuse surfaces; allowing unlimited traffic without
  Redis would defeat the control.
- **Authenticated API** (`/api/v1`): **safe degrade** via a process-local sliding
  window (same limits). Protects a single API replica without Redis; for multi-
  replica production Redis remains required for cluster-wide enforcement.
"""

from __future__ import annotations

import logging
import time
from collections import defaultdict
from threading import Lock

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import settings

try:
    import redis.asyncio as aioredis
except ImportError:
    aioredis = None

logger = logging.getLogger(__name__)

_client = None
WINDOW_SEC = 60
MAX_REQUESTS = 120
INSTALL_MAX_REQUESTS = 20

# In-memory degrade for /api/v1 only (per-process).
_mem_counts: dict[str, int] = defaultdict(int)
_mem_lock = Lock()
_mem_window = 0


def _rate_limit_key(request: Request) -> str | None:
    path = request.url.path
    host = request.client.host if request.client else "unknown"
    bucket = int(time.time() // WINDOW_SEC)
    if path.startswith("/api/v1"):
        return f"rl:api:{host}:{bucket}"
    if path.startswith("/i/") or path.startswith("/public/agent/install/"):
        return f"rl:install:{host}:{bucket}"
    return None


async def _redis():
    global _client
    if aioredis is None:
        return None
    if _client is None:
        try:
            _client = aioredis.from_url(settings.redis_url, decode_responses=True)
            await _client.ping()
        except Exception as exc:  # noqa: BLE001 — degrade path
            logger.warning("rate_limit: redis unavailable: %s", exc)
            _client = None
            return None
    return _client


def _memory_incr(key: str) -> int:
    """Process-local counter for API safe-degrade when Redis is down."""
    global _mem_window, _mem_counts
    window = int(time.time() // WINDOW_SEC)
    with _mem_lock:
        if window != _mem_window:
            _mem_counts = defaultdict(int)
            _mem_window = window
        _mem_counts[key] += 1
        return _mem_counts[key]


class RateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        key = _rate_limit_key(request)
        if key is None:
            return await call_next(request)
        limit = INSTALL_MAX_REQUESTS if key.startswith("rl:install:") else MAX_REQUESTS
        client = await _redis()
        if client is None:
            if key.startswith("rl:install:"):
                # Fail-closed: do not expose unlimited install script endpoints.
                return Response(
                    "Rate limiter unavailable",
                    status_code=503,
                    headers={"Retry-After": "30"},
                )
            count = _memory_incr(key)
            if count > limit:
                return Response("Rate limit exceeded", status_code=429)
            response = await call_next(request)
            response.headers["X-RateLimit-Limit"] = str(limit)
            response.headers["X-RateLimit-Remaining"] = str(max(0, limit - count))
            response.headers["X-RateLimit-Mode"] = "memory-degrade"
            return response
        try:
            count = await client.incr(key)
            if count == 1:
                await client.expire(key, WINDOW_SEC)
        except Exception as exc:  # noqa: BLE001
            logger.warning("rate_limit: redis error: %s", exc)
            if key.startswith("rl:install:"):
                return Response(
                    "Rate limiter unavailable",
                    status_code=503,
                    headers={"Retry-After": "30"},
                )
            count = _memory_incr(key)
            if count > limit:
                return Response("Rate limit exceeded", status_code=429)
            response = await call_next(request)
            response.headers["X-RateLimit-Mode"] = "memory-degrade"
            return response
        if count > limit:
            return Response("Rate limit exceeded", status_code=429)
        response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(limit)
        response.headers["X-RateLimit-Remaining"] = str(max(0, limit - count))
        return response

"""Persist audit events for org and platform admins."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AuditEvent, User


def _client_ip(request: Request | None) -> str | None:
    if request is None:
        return None
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client:
        return request.client.host
    return None


async def log_audit(
    db: AsyncSession,
    *,
    action: str,
    user_id: UUID | None = None,
    user_email: str | None = None,
    user: User | None = None,
    org_id: UUID | None = None,
    resource_type: str | None = None,
    resource_id: str | None = None,
    details: dict[str, Any] | None = None,
    ip_address: str | None = None,
    request: Request | None = None,
) -> None:
    if user is not None:
        user_id = user.id
        user_email = user.email
    if ip_address is None and request is not None:
        ip_address = _client_ip(request)
    event = AuditEvent(
        org_id=org_id,
        user_id=user_id,
        user_email=user_email,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        details=details or {},
        ip_address=ip_address,
    )
    db.add(event)

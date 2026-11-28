"""Org-scoped RBAC: role defaults + per-member permission overrides."""

from __future__ import annotations

from typing import Any

from fastapi import Depends, HTTPException, status

from app.auth import get_user_org
from app.models import OrgMember, OrgRole

PERMISSION_KEYS = (
    "monitors",
    "racks",
    "incidents",
    "tasks",
    "alert_contacts",
    "status_pages",
    "maintenance",
    "api_keys",
    "team",
    "audit",
    "support",
    "billing",
)


def _full(read: bool = True, write: bool = True) -> dict[str, bool]:
    return {"read": read, "write": write}


def default_permissions(role: OrgRole) -> dict[str, dict[str, bool]]:
    if role == OrgRole.owner:
        return {k: _full() for k in PERMISSION_KEYS}
    if role == OrgRole.admin:
        return {
            **{k: _full() for k in PERMISSION_KEYS if k != "billing"},
            "billing": _full(read=True, write=False),
        }
    if role == OrgRole.member:
        return {
            "monitors": _full(),
            "racks": _full(read=True, write=True),
            "incidents": _full(read=True, write=False),
            "tasks": _full(read=True, write=True),
            "alert_contacts": _full(),
            "status_pages": _full(read=True, write=True),
            "maintenance": _full(read=True, write=True),
            "api_keys": _full(read=True, write=False),
            "team": _full(read=True, write=False),
            "audit": _full(read=True, write=False),
            "support": _full(),
            "billing": _full(read=True, write=False),
        }
    return {k: _full(read=True, write=False) for k in PERMISSION_KEYS}


def effective_permissions(member: OrgMember) -> dict[str, dict[str, bool]]:
    base = default_permissions(member.role)
    overrides: dict[str, Any] = member.permissions or {}
    if not isinstance(overrides, dict):
        return base
    for key, val in overrides.items():
        if key not in base or not isinstance(val, dict):
            continue
        base[key] = {
            "read": bool(val.get("read", base[key]["read"])),
            "write": bool(val.get("write", base[key]["write"])),
        }
    return base


def can(perms: dict[str, dict[str, bool]], resource: str, action: str = "read") -> bool:
    section = perms.get(resource, {"read": False, "write": False})
    if action == "write":
        return bool(section.get("write"))
    return bool(section.get("read") or section.get("write"))


def require_org_roles(*roles: OrgRole):
    async def _dep(
        org_member: tuple = Depends(get_user_org),
    ) -> tuple:
        _org, member = org_member
        if member.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Недостаточно прав в организации")
        return org_member

    return _dep


def require_permission(resource: str, action: str = "read"):
    async def _dep(
        org_member: tuple = Depends(get_user_org),
    ) -> tuple:
        _org, member = org_member
        perms = effective_permissions(member)
        if not can(perms, resource, action):
            raise HTTPException(
                status.HTTP_403_FORBIDDEN,
                f"Нет доступа: {resource} ({action})",
            )
        return org_member

    return _dep

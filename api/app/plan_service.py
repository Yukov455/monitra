from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import (
    AgentToken,
    ApiKey,
    Check,
    Organization,
    OrgMember,
    Rack,
    StatusPage,
    Subscription,
)
from app.plans import (
    BUSINESS_MAX_AGENTS,
    BUSINESS_MAX_CHECKS,
    PlanId,
    PlanLimits,
    limits_for,
)


class PlanLimitError(HTTPException):
    def __init__(self, code: str, message: str, *, limit: int, used: int):
        super().__init__(
            status_code=402,
            detail={
                "code": code,
                "message": message,
                "limit": limit,
                "used": used,
            },
        )


async def get_org_plan_id(db: AsyncSession, org: Organization) -> PlanId:
    """Community Edition is permanently locked to Starter limits."""
    return PlanId.starter


async def get_org_subscription(db: AsyncSession, org_id: UUID) -> Subscription | None:
    sub = await db.execute(select(Subscription).where(Subscription.org_id == org_id))
    return sub.scalar_one_or_none()


async def effective_limits(db: AsyncSession, org: Organization) -> PlanLimits:
    """Community Edition ignores per-org overrides stored in subscriptions."""
    return limits_for(await get_org_plan_id(db, org))


def trial_days_left(org: Organization) -> int:
    ends = getattr(org, "trial_ends_at", None)
    if not ends:
        return 0
    if ends.tzinfo is None:
        ends = ends.replace(tzinfo=UTC)
    delta = ends - datetime.now(UTC)
    return max(0, delta.days)


async def count_checks(db: AsyncSession, org_id: UUID) -> int:
    r = await db.execute(select(func.count(Check.id)).where(Check.org_id == org_id))
    return int(r.scalar() or 0)


async def count_agents(db: AsyncSession, org_id: UUID) -> int:
    r = await db.execute(
        select(func.count(AgentToken.id)).where(
            AgentToken.org_id == org_id,
            AgentToken.enabled.is_(True),
        )
    )
    return int(r.scalar() or 0)


async def count_racks(db: AsyncSession, org_id: UUID) -> int:
    r = await db.execute(select(func.count(Rack.id)).where(Rack.org_id == org_id))
    return int(r.scalar() or 0)


async def count_status_pages(db: AsyncSession, org_id: UUID) -> int:
    r = await db.execute(select(func.count(StatusPage.id)).where(StatusPage.org_id == org_id))
    return int(r.scalar() or 0)


async def count_api_keys(db: AsyncSession, org_id: UUID) -> int:
    r = await db.execute(
        select(func.count(ApiKey.id)).where(ApiKey.org_id == org_id, ApiKey.revoked_at.is_(None))
    )
    return int(r.scalar() or 0)


async def enforce_check_limit(db: AsyncSession, org: Organization) -> None:
    plan_id = await get_org_plan_id(db, org)
    limits = await effective_limits(db, org)
    # Business without personal override: no public hard cap
    if plan_id == PlanId.business and limits.max_checks >= BUSINESS_MAX_CHECKS:
        return
    used = await count_checks(db, org.id)
    if used >= limits.max_checks:
        raise PlanLimitError(
            "CHECK_001",
            f"Лимит проверок для тарифа {limits.name_ru}: {limits.max_checks}",
            limit=limits.max_checks,
            used=used,
        )


async def enforce_agent_limit(db: AsyncSession, org: Organization) -> None:
    plan_id = await get_org_plan_id(db, org)
    limits = await effective_limits(db, org)
    if plan_id == PlanId.business and limits.max_agents >= BUSINESS_MAX_AGENTS:
        return
    used = await count_agents(db, org.id)
    if used >= limits.max_agents:
        raise PlanLimitError(
            "AGENT_001",
            f"Лимит агентов для тарифа {limits.name_ru}: {limits.max_agents}",
            limit=limits.max_agents,
            used=used,
        )


async def enforce_rack_limit(db: AsyncSession, org: Organization) -> None:
    limits = await effective_limits(db, org)
    used = await count_racks(db, org.id)
    if used >= limits.max_racks:
        raise PlanLimitError(
            "RACK_001",
            f"Лимит стоек для тарифа {limits.name_ru}: {limits.max_racks}",
            limit=limits.max_racks,
            used=used,
        )


async def enforce_rack_server_limit(db: AsyncSession, org: Organization, rack_id: UUID) -> None:
    from app.models import RackServer

    limits = await effective_limits(db, org)
    # servers per rack: same as max_checks pragmatic cap per org total servers
    r = await db.execute(
        select(func.count(RackServer.id))
        .join(Rack, Rack.id == RackServer.rack_id)
        .where(Rack.org_id == org.id)
    )
    used = int(r.scalar() or 0)
    cap = min(limits.max_checks, BUSINESS_MAX_CHECKS) * 2
    if used >= cap:
        raise PlanLimitError(
            "RACK_002",
            "Лимит серверов в стойках исчерпан",
            limit=cap,
            used=used,
        )


async def enforce_status_page_limit(db: AsyncSession, org: Organization) -> None:
    limits = await effective_limits(db, org)
    used = await count_status_pages(db, org.id)
    if used >= limits.max_status_pages:
        raise PlanLimitError(
            "STATUS_001",
            f"Лимит страниц статуса: {limits.max_status_pages}",
            limit=limits.max_status_pages,
            used=used,
        )


async def count_members(db: AsyncSession, org_id: UUID) -> int:
    r = await db.execute(select(func.count(OrgMember.id)).where(OrgMember.org_id == org_id))
    return int(r.scalar() or 0)


async def enforce_member_limit(db: AsyncSession, org: Organization) -> None:
    limits = await effective_limits(db, org)
    used = await count_members(db, org.id)
    if used >= limits.max_members:
        raise PlanLimitError(
            "MEMBER_001",
            f"Лимит участников: {limits.max_members}",
            limit=limits.max_members,
            used=used,
        )


async def enforce_api_key_limit(db: AsyncSession, org: Organization) -> None:
    limits = await effective_limits(db, org)
    used = await count_api_keys(db, org.id)
    if used >= limits.max_api_keys:
        raise PlanLimitError(
            "APIKEY_001",
            f"Лимит ключей API: {limits.max_api_keys}",
            limit=limits.max_api_keys,
            used=used,
        )


async def enforce_csv_export(db: AsyncSession, org: Organization) -> None:
    limits = await effective_limits(db, org)
    if not limits.csv_export:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "CSV_001",
                "message": "Экспорт CSV доступен на тарифе Pro и выше",
            },
        )


async def enforce_sms_contact(db: AsyncSession, org: Organization) -> None:
    limits = await effective_limits(db, org)
    if not limits.sms_enabled:
        raise PlanLimitError(
            "SMS_001",
            "SMS недоступны на текущем тарифе",
            limit=0,
            used=0,
        )


async def enforce_webhook_contact(db: AsyncSession, org: Organization) -> None:
    limits = await effective_limits(db, org)
    if not limits.webhooks_enabled:
        raise PlanLimitError(
            "WEBHOOK_001",
            "Вебхуки доступны на тарифе Business",
            limit=0,
            used=0,
        )


async def enforce_check_interval(
    db: AsyncSession, org: Organization, interval_seconds: int
) -> None:
    limits = await effective_limits(db, org)
    if interval_seconds < limits.interval_min_seconds:
        raise PlanLimitError(
            "INTERVAL_001",
            f"Минимальный интервал для тарифа {limits.name_ru}: {limits.interval_min_seconds} с",
            limit=limits.interval_min_seconds,
            used=interval_seconds,
        )


async def build_plan_usage(db: AsyncSession, org: Organization) -> dict:
    plan_id = await get_org_plan_id(db, org)
    limits = await effective_limits(db, org)
    sub = await get_org_subscription(db, org.id)
    sms_used = int(getattr(sub, "sms_used", 0) or 0) if sub else 0

    checkout_message = (
        f"Community Edition — лимиты Starter. Pro и облако: "
        f"{settings.pro_upgrade_url.rstrip('/')}"
    )

    return {
        "plan_id": plan_id.value,
        "name": "Community (Starter)",
        "price_rub_month": limits.price_rub_month,
        "monitors_limit": limits.max_checks,
        "monitors_used": await count_checks(db, org.id),
        "agents_limit": limits.max_agents,
        "agents_used": await count_agents(db, org.id),
        "racks_limit": limits.max_racks,
        "racks_used": await count_racks(db, org.id),
        "status_pages_limit": limits.max_status_pages,
        "status_pages_used": await count_status_pages(db, org.id),
        "members_limit": limits.max_members,
        "members_used": await count_members(db, org.id),
        "interval_min_seconds": limits.interval_min_seconds,
        "sms_credits": limits.sms_monthly,
        "sms_used": sms_used,
        "trial_days_left": trial_days_left(org) if plan_id == PlanId.trial else 0,
        "log_retention_days": limits.log_retention_days,
        "log_gb": limits.log_gb,
        "webhooks_enabled": limits.webhooks_enabled,
        "csv_export": limits.csv_export,
        "checkout_available": False,
        "checkout_message": checkout_message,
        "edition": settings.edition,
        "upgrade_url": settings.pro_upgrade_url,
    }

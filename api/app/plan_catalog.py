"""Load / persist plan definitions from DB into the in-memory plans cache."""

from __future__ import annotations

import logging

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import PlanDefinition
from app.plans import (
    PLAN_LIMITS,
    PlanId,
    PlanLimits,
    limits_to_marketing,
    normalize_plan_id,
    set_runtime_limits,
)

logger = logging.getLogger(__name__)


def _row_to_limits(row: PlanDefinition) -> PlanLimits:
    return PlanLimits(
        name_ru=row.name_ru,
        price_rub_month=row.price_rub_month,
        max_checks=row.max_checks,
        max_agents=int(getattr(row, "max_agents", 1) or 1),
        max_racks=row.max_racks,
        max_status_pages=row.max_status_pages,
        max_api_keys=row.max_api_keys,
        max_members=row.max_members,
        log_retention_days=row.log_retention_days,
        log_gb=row.log_gb,
        sms_enabled=row.sms_enabled,
        sms_monthly=row.sms_monthly,
        webhooks_enabled=row.webhooks_enabled,
        csv_export=row.csv_export,
        interval_min_seconds=row.interval_min_seconds,
        trial_days=row.trial_days,
        priority_support=row.priority_support,
    )


async def refresh_plan_cache(db: AsyncSession) -> None:
    result = await db.execute(select(PlanDefinition))
    rows = result.scalars().all()
    if not rows:
        set_runtime_limits(dict(PLAN_LIMITS))
        return
    runtime: dict[PlanId, PlanLimits] = dict(PLAN_LIMITS)
    for row in rows:
        runtime[normalize_plan_id(row.id)] = _row_to_limits(row)
    set_runtime_limits(runtime)


async def ensure_plan_definitions_seeded(db: AsyncSession) -> None:
    existing = await db.execute(select(PlanDefinition.id))
    have = {r[0] for r in existing.all()}
    if have:
        await refresh_plan_cache(db)
        return
    for pid, limits in PLAN_LIMITS.items():
        m = limits_to_marketing(pid, limits)
        db.add(
            PlanDefinition(
                id=pid.value,
                name_ru=limits.name_ru,
                price_rub_month=limits.price_rub_month,
                max_checks=limits.max_checks,
                max_agents=limits.max_agents,
                max_racks=limits.max_racks,
                max_status_pages=limits.max_status_pages,
                max_api_keys=limits.max_api_keys,
                max_members=limits.max_members,
                log_retention_days=limits.log_retention_days,
                log_gb=limits.log_gb,
                sms_enabled=limits.sms_enabled,
                sms_monthly=limits.sms_monthly,
                webhooks_enabled=limits.webhooks_enabled,
                csv_export=limits.csv_export,
                interval_min_seconds=limits.interval_min_seconds,
                trial_days=limits.trial_days,
                priority_support=limits.priority_support,
                featured=bool(m.get("featured")),
                custom_pricing=bool(m.get("customPricing")),
                custom_checks_limit=bool(m.get("customChecksLimit")),
                min_checks_display=m.get("minChecksDisplay"),
                price_label=str(m.get("priceLabel") or ""),
                highlights=list(m.get("highlights") or []),
                show_on_landing=pid != PlanId.trial,
                sort_order={"starter": 10, "pro": 20, "business": 30, "trial": 40}.get(
                    pid.value, 99
                ),
            )
        )
    await db.commit()
    await refresh_plan_cache(db)
    logger.info("Seeded plan_definitions from defaults")



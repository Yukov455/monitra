"""Central plan definitions and limits (TZ §1.6 FR-6.2).

Defaults live in PLAN_LIMITS. Runtime overrides come from plan_definitions (DB)
via set_runtime_limits / refresh_plan_cache — used by enforcement and marketing.
"""

from __future__ import annotations

from dataclasses import dataclass, replace
from enum import StrEnum
from typing import Any

# Business: negotiated pricing; checks assigned per contract (no hard public cap)
BUSINESS_MAX_CHECKS = 999_999
# Sentinel for “custom / unlimited until admin sets personal limit”
BUSINESS_MAX_AGENTS = 999_999


class PlanId(StrEnum):
    starter = "starter"
    pro = "pro"
    business = "business"
    trial = "trial"


@dataclass(frozen=True)
class PlanLimits:
    name_ru: str
    price_rub_month: int | None
    max_checks: int
    max_agents: int
    max_racks: int
    max_status_pages: int
    max_api_keys: int
    max_members: int
    log_retention_days: int
    log_gb: int
    sms_enabled: bool
    sms_monthly: int
    webhooks_enabled: bool
    csv_export: bool
    interval_min_seconds: int
    trial_days: int
    priority_support: bool


PLAN_LIMITS: dict[PlanId, PlanLimits] = {
    PlanId.starter: PlanLimits(
        name_ru="Starter (бесплатно)",
        price_rub_month=0,
        max_checks=25,
        max_agents=1,
        max_racks=2,
        max_status_pages=1,
        max_api_keys=2,
        max_members=5,
        log_retention_days=30,
        log_gb=1,
        sms_enabled=False,
        sms_monthly=0,
        webhooks_enabled=False,
        csv_export=False,
        interval_min_seconds=300,
        trial_days=0,
        priority_support=False,
    ),
    PlanId.pro: PlanLimits(
        name_ru="Pro",
        price_rub_month=1990,
        max_checks=1000,
        max_agents=20,
        max_racks=10,
        max_status_pages=3,
        max_api_keys=10,
        max_members=15,
        log_retention_days=365,
        log_gb=10,
        sms_enabled=False,
        sms_monthly=0,
        webhooks_enabled=False,
        csv_export=True,
        interval_min_seconds=60,
        trial_days=14,
        priority_support=False,
    ),
    PlanId.business: PlanLimits(
        name_ru="Business",
        price_rub_month=None,
        max_checks=BUSINESS_MAX_CHECKS,
        max_agents=BUSINESS_MAX_AGENTS,
        max_racks=50,
        max_status_pages=20,
        max_api_keys=50,
        max_members=9999,
        log_retention_days=730,
        log_gb=50,
        sms_enabled=False,
        sms_monthly=0,
        webhooks_enabled=True,
        csv_export=True,
        interval_min_seconds=30,
        trial_days=0,
        priority_support=True,
    ),
    PlanId.trial: PlanLimits(
        name_ru="Пробный Pro",
        price_rub_month=0,
        max_checks=1000,
        max_agents=20,
        max_racks=10,
        max_status_pages=3,
        max_api_keys=10,
        max_members=15,
        log_retention_days=365,
        log_gb=10,
        sms_enabled=False,
        sms_monthly=0,
        webhooks_enabled=False,
        csv_export=True,
        interval_min_seconds=60,
        trial_days=14,
        priority_support=False,
    ),
}

_RUNTIME_LIMITS: dict[PlanId, PlanLimits] | None = None


def set_runtime_limits(limits: dict[PlanId, PlanLimits]) -> None:
    global _RUNTIME_LIMITS
    _RUNTIME_LIMITS = dict(limits)


def replace_runtime_limits(plan_id: PlanId | None, limits: PlanLimits) -> None:
    if plan_id is None:
        return
    global _RUNTIME_LIMITS
    base = dict(_RUNTIME_LIMITS or PLAN_LIMITS)
    base[plan_id] = limits
    _RUNTIME_LIMITS = base


def normalize_plan_id(raw: str | None) -> PlanId:
    if not raw:
        return PlanId.starter
    value = raw.lower().strip()
    legacy = {"free": PlanId.starter, "enterprise": PlanId.business}
    if value in legacy:
        return legacy[value]
    try:
        return PlanId(value)
    except ValueError:
        return PlanId.starter


def limits_for(plan_id: PlanId) -> PlanLimits:
    runtime = _RUNTIME_LIMITS
    if runtime and plan_id in runtime:
        return runtime[plan_id]
    return PLAN_LIMITS.get(plan_id, PLAN_LIMITS[PlanId.starter])


def _interval_label(seconds: int) -> str:
    if seconds < 60:
        return f"от {seconds} с"
    minutes = seconds // 60
    return f"от {minutes} мин"


def _agents_label(plan_id: PlanId, limits: PlanLimits) -> str | None:
    if plan_id == PlanId.business or limits.max_agents >= BUSINESS_MAX_AGENTS:
        return "Агенты — индивидуально"
    n = limits.max_agents
    if n == 1:
        return "1 агент"
    return f"{n} агентов"


def default_highlights(plan_id: PlanId, limits: PlanLimits) -> list[str]:
    if plan_id == PlanId.business:
        items = [
            "Лимиты — индивидуально / по запросу",
            "Агенты — индивидуально",
        ]
    else:
        items = [f"{limits.max_checks:,}".replace(",", " ") + " проверок"]
        agents = _agents_label(plan_id, limits)
        if agents:
            items.append(agents)

    if limits.webhooks_enabled:
        items.append("Email, Telegram и вебхуки")
    else:
        items.append("Email и Telegram")

    if limits.trial_days:
        items.append(f"{limits.trial_days} дней пробного периода")
    if limits.priority_support:
        items.append("Приоритетная поддержка")
    if limits.csv_export:
        items.append("Экспорт CSV")
    if limits.log_retention_days <= 31:
        items.append("Хранение логов 1 месяц")
    items.append(f"Интервал {_interval_label(limits.interval_min_seconds)}")
    seen: set[str] = set()
    out: list[str] = []
    for x in items:
        if x not in seen:
            seen.add(x)
            out.append(x)
    return out


def limits_to_marketing(plan_id: PlanId, limits: PlanLimits) -> dict[str, Any]:
    custom_pricing = limits.price_rub_month is None
    custom_checks = plan_id == PlanId.business
    custom_agents = plan_id == PlanId.business or limits.max_agents >= BUSINESS_MAX_AGENTS
    if custom_pricing:
        price_label = "По запросу"
    elif limits.price_rub_month == 0:
        price_label = "Бесплатно"
    else:
        price_label = f"{limits.price_rub_month:,}".replace(",", " ") + " ₽/мес"

    name = limits.name_ru
    if " (" in name and plan_id != PlanId.trial:
        name = name.split(" (", 1)[0]

    return {
        "id": plan_id.value,
        "name": name,
        "priceRub": limits.price_rub_month or 0,
        "priceLabel": price_label,
        "customPricing": custom_pricing,
        "maxChecks": limits.max_checks,
        "customChecksLimit": custom_checks,
        "minChecksDisplay": None,
        "maxAgents": limits.max_agents,
        "customAgentsLimit": custom_agents,
        "maxRacks": limits.max_racks,
        "maxStatusPages": limits.max_status_pages,
        "sms": limits.sms_enabled,
        "webhooks": limits.webhooks_enabled,
        "csvExport": limits.csv_export,
        "trialDays": limits.trial_days,
        "logRetentionDays": limits.log_retention_days,
        "minIntervalSeconds": limits.interval_min_seconds,
        "highlights": default_highlights(plan_id, limits),
        "featured": plan_id == PlanId.pro,
    }


# Keep dataclass.replace available for callers that patch limits
__all__ = [
    "BUSINESS_MAX_CHECKS",
    "BUSINESS_MAX_AGENTS",
    "PlanId",
    "PlanLimits",
    "PLAN_LIMITS",
    "normalize_plan_id",
    "limits_for",
    "set_runtime_limits",
    "replace_runtime_limits",
    "limits_to_marketing",
    "default_highlights",
    "replace",
]

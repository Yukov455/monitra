"""Prometheus metrics for Monitra API."""

from __future__ import annotations

import asyncio
import logging

from prometheus_client import CONTENT_TYPE_LATEST, Counter, Gauge, generate_latest
from prometheus_fastapi_instrumentator import Instrumentator
from sqlalchemy import func, select

logger = logging.getLogger(__name__)

USERS_TOTAL = Gauge("monitra_users_total", "Registered users")
ORGS_TOTAL = Gauge("monitra_orgs_total", "Organizations")
CHECKS_TOTAL = Gauge("monitra_checks_total", "Checks by status", ["status"])
CHECKS_BY_TYPE = Gauge("monitra_checks_by_type_total", "Checks by type", ["type"])
INCIDENTS_OPEN_TOTAL = Gauge("monitra_incidents_open_total", "Open incidents")
INCIDENTS_TOTAL = Gauge("monitra_incidents_total", "Incidents by status", ["status"])
RACKS_TOTAL = Gauge("monitra_racks_total", "Racks in DCIM")
RACK_SERVERS_TOTAL = Gauge("monitra_rack_servers_total", "Servers in racks")
AGENT_CHECKS_TOTAL = Gauge("monitra_agent_checks_total", "Agent monitors by status", ["status"])
TASKS_OPEN_TOTAL = Gauge("monitra_tasks_open_total", "Open tasks")
SUPPORT_TICKETS_OPEN = Gauge("monitra_support_tickets_open_total", "Open support tickets")
ALERT_CHANNELS_TOTAL = Gauge("monitra_alert_channels_total", "Alert channels by type", ["type"])

EMAILS_SENT = Counter(
    "monitra_emails_sent_total",
    "Emails sent successfully",
    ["kind"],
)
EMAILS_FAILED = Counter(
    "monitra_emails_failed_total",
    "Email send failures",
    ["kind"],
)
AUTH_LOGINS = Counter(
    "monitra_auth_logins_total",
    "Login attempts via API",
    ["result"],
)


def setup_instrumentator(app) -> None:
    Instrumentator(
        should_group_status_codes=True,
        should_ignore_untemplated=True,
        excluded_handlers={"/metrics", "/health", "/api/health"},
    ).instrument(app).expose(app, endpoint="/metrics", include_in_schema=False)


def metrics_response():
    return generate_latest(), CONTENT_TYPE_LATEST


def record_email_sent(kind: str) -> None:
    EMAILS_SENT.labels(kind=kind).inc()


def record_email_failed(kind: str) -> None:
    EMAILS_FAILED.labels(kind=kind).inc()


def record_auth_login(*, success: bool) -> None:
    AUTH_LOGINS.labels(result="success" if success else "failure").inc()


async def refresh_business_metrics_loop() -> None:
    from app.database import async_session
    from app.models import (
        AlertChannel,
        Check,
        CheckStatus,
        CheckType,
        Incident,
        IncidentStatus,
        Organization,
        Rack,
        RackServer,
        SupportTicket,
        Task,
        User,
    )

    while True:
        try:
            async with async_session() as db:
                users = await db.scalar(select(func.count(User.id)))
                orgs = await db.scalar(select(func.count(Organization.id)))
                USERS_TOTAL.set(users or 0)
                ORGS_TOTAL.set(orgs or 0)

                for status in CheckStatus:
                    count = await db.scalar(
                        select(func.count(Check.id)).where(Check.status == status)
                    )
                    CHECKS_TOTAL.labels(status=status.value).set(count or 0)

                for ctype in CheckType:
                    count = await db.scalar(select(func.count(Check.id)).where(Check.type == ctype))
                    CHECKS_BY_TYPE.labels(type=ctype.value).set(count or 0)

                for status in CheckStatus:
                    count = await db.scalar(
                        select(func.count(Check.id)).where(
                            Check.type == CheckType.agent, Check.status == status
                        )
                    )
                    AGENT_CHECKS_TOTAL.labels(status=status.value).set(count or 0)

                open_inc = await db.scalar(
                    select(func.count(Incident.id)).where(
                        Incident.status.in_([IncidentStatus.open, IncidentStatus.acknowledged])
                    )
                )
                INCIDENTS_OPEN_TOTAL.set(open_inc or 0)

                for status in IncidentStatus:
                    count = await db.scalar(
                        select(func.count(Incident.id)).where(Incident.status == status)
                    )
                    INCIDENTS_TOTAL.labels(status=status.value).set(count or 0)

                racks = await db.scalar(select(func.count(Rack.id)))
                RACKS_TOTAL.set(racks or 0)
                servers = await db.scalar(select(func.count(RackServer.id)))
                RACK_SERVERS_TOTAL.set(servers or 0)

                tasks_open = await db.scalar(
                    select(func.count(Task.id)).where(
                        ~Task.status.in_(["done", "cancelled", "closed"])
                    )
                )
                TASKS_OPEN_TOTAL.set(tasks_open or 0)

                tickets = await db.scalar(
                    select(func.count(SupportTicket.id)).where(SupportTicket.status == "open")
                )
                SUPPORT_TICKETS_OPEN.set(tickets or 0)

                channels = await db.execute(
                    select(AlertChannel.type, func.count(AlertChannel.id)).group_by(
                        AlertChannel.type
                    )
                )
                for row in channels.all():
                    ALERT_CHANNELS_TOTAL.labels(
                        type=row[0].value if hasattr(row[0], "value") else str(row[0])
                    ).set(row[1])
        except Exception:
            logger.exception("business metrics refresh failed")
        await asyncio.sleep(60)

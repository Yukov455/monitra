"""TimescaleDB-backed metrics and logs (replaces ClickHouse)."""

import json
from datetime import datetime
from uuid import UUID

from sqlalchemy import text

from app.database import async_session
from app.schemas import CheckResultPoint


async def fetch_check_results(
    check_id: UUID, org_id: UUID, limit: int = 200
) -> list[CheckResultPoint]:
    async with async_session() as db:
        result = await db.execute(
            text(
                """
                SELECT checked_at, status, response_ms
                FROM check_results
                WHERE check_id = :check_id AND org_id = :org_id
                ORDER BY checked_at DESC
                LIMIT :limit
                """
            ),
            {"check_id": str(check_id), "org_id": str(org_id), "limit": limit},
        )
        rows = result.fetchall()
    if not rows:
        return []
    return [
        CheckResultPoint(
            checked_at=row[0],
            status=str(row[1]),
            response_ms=row[2],
        )
        for row in reversed(rows)
    ]


async def fetch_uptime_stats(check_id: UUID, org_id: UUID) -> tuple[float, float | None]:
    async with async_session() as db:
        result = await db.execute(
            text(
                """
                SELECT
                    COALESCE(
                        100.0 * SUM(CASE WHEN status = 'up' THEN 1 ELSE 0 END)
                        / NULLIF(COUNT(*), 0),
                        100
                    ) AS uptime,
                    AVG(response_ms) FILTER (WHERE status = 'up') AS avg_ms
                FROM check_results
                WHERE check_id = :check_id
                  AND org_id = :org_id
                  AND checked_at > NOW() - INTERVAL '30 days'
                """
            ),
            {"check_id": str(check_id), "org_id": str(org_id)},
        )
        row = result.fetchone()
    if not row:
        return 100.0, None
    return float(row[0]), float(row[1]) if row[1] is not None else None


async def fetch_check_export_rows(check_id: UUID, org_id: UUID, since: datetime) -> list[tuple]:
    async with async_session() as db:
        result = await db.execute(
            text(
                """
                SELECT checked_at, status, response_ms, status_code, error
                FROM check_results
                WHERE check_id = :check_id
                  AND org_id = :org_id
                  AND checked_at >= :since
                ORDER BY checked_at ASC
                """
            ),
            {"check_id": str(check_id), "org_id": str(org_id), "since": since},
        )
        return [(row[0], str(row[1]), row[2], row[3], row[4] or "") for row in result.fetchall()]


async def fetch_org_checks_export_rows(org_id: UUID, since: datetime) -> list[tuple]:
    async with async_session() as db:
        result = await db.execute(
            text(
                """
                SELECT check_id, checked_at, status, response_ms
                FROM check_results
                WHERE org_id = :org_id
                  AND checked_at >= :since
                ORDER BY check_id, checked_at ASC
                """
            ),
            {"org_id": str(org_id), "since": since},
        )
        return [(UUID(str(row[0])), row[1], str(row[2]), row[3]) for row in result.fetchall()]


async def search_logs(
    org_id: UUID,
    q: str,
    service: str | None,
    level: str | None,
    host: str | None,
    limit: int,
    *,
    retention_days: int | None = None,
) -> list[tuple]:
    days = max(1, int(retention_days or 7))
    clauses = [
        "org_id = :org_id",
        "timestamp > NOW() - make_interval(days => :retention_days)",
    ]
    params: dict = {"org_id": str(org_id), "limit": limit, "retention_days": days}
    if q.strip():
        clauses.append("message ILIKE :q")
        params["q"] = f"%{q.strip()}%"
    if service:
        clauses.append("service = :service")
        params["service"] = service
    if level:
        clauses.append("level = :level")
        params["level"] = level
    if host:
        clauses.append("host = :host")
        params["host"] = host
    where = " AND ".join(clauses)
    async with async_session() as db:
        result = await db.execute(
            text(
                f"""
                SELECT timestamp, COALESCE(host, ''), COALESCE(service, ''), level, message
                FROM logs
                WHERE {where}
                ORDER BY timestamp DESC
                LIMIT :limit
                """
            ),
            params,
        )
        return result.fetchall()


async def list_log_hosts(org_id: UUID) -> list[tuple]:
    async with async_session() as db:
        await db.execute(text("SET LOCAL statement_timeout = '8s'"))
        result = await db.execute(
            text(
                """
                SELECT host, count(*)::int, max(timestamp)
                FROM logs
                WHERE org_id = :org_id
                  AND timestamp > NOW() - INTERVAL '7 days'
                  AND host <> ''
                GROUP BY host
                ORDER BY max(timestamp) DESC
                LIMIT 200
                """
            ),
            {"org_id": str(org_id)},
        )
        return result.fetchall()


async def insert_log(
    *,
    org_id: UUID,
    host: str,
    service: str | None,
    level: str,
    message: str,
    attributes: dict | None = None,
) -> None:
    async with async_session() as db:
        await db.execute(
            text(
                """
                INSERT INTO logs (org_id, host, service, level, message, attributes)
                VALUES (:org_id, :host, :service, :level, :message, CAST(:attributes AS jsonb))
                """
            ),
            {
                "org_id": str(org_id),
                "host": host,
                "service": service,
                "level": level,
                "message": message,
                "attributes": json.dumps(attributes or {}),
            },
        )
        await db.commit()

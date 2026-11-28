"""CSV export helpers and period parsing for check metrics."""

import csv
import io
from datetime import datetime, timedelta
from uuid import UUID


def parse_period(period: str) -> timedelta:
    value = (period or "30d").strip().lower()
    if value.endswith("d"):
        return timedelta(days=max(1, int(value[:-1] or "30")))
    if value.endswith("h"):
        return timedelta(hours=max(1, int(value[:-1] or "24")))
    return timedelta(days=30)


def check_results_to_csv(
    check_name: str,
    rows: list[tuple[datetime, str, int | None, int | None, str | None]],
) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["check_name", "checked_at", "status", "response_ms", "status_code", "error"])
    for checked_at, status, response_ms, status_code, error in rows:
        writer.writerow(
            [
                check_name,
                checked_at.isoformat() if isinstance(checked_at, datetime) else checked_at,
                status,
                response_ms if response_ms is not None else "",
                status_code if status_code is not None else "",
                error or "",
            ]
        )
    return buf.getvalue()


def org_checks_summary_to_csv(
    check_names: dict[UUID, str],
    rows: list[tuple[UUID, datetime, str, int | None]],
) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["check_id", "check_name", "checked_at", "status", "response_ms"])
    for check_id, checked_at, status, response_ms in rows:
        writer.writerow(
            [
                str(check_id),
                check_names.get(check_id, ""),
                checked_at.isoformat() if isinstance(checked_at, datetime) else checked_at,
                status,
                response_ms if response_ms is not None else "",
            ]
        )
    return buf.getvalue()

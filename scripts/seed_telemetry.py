#!/usr/bin/env python3
"""Seed historical agent telemetry for dashboard and DCIM demos."""

from __future__ import annotations

import argparse
import math
import os
import random
import sys
import uuid
from datetime import datetime, timedelta, timezone

try:
    import psycopg2
    from psycopg2.extras import execute_batch
except ImportError:
    print("Install psycopg2: pip install psycopg2-binary", file=sys.stderr)
    sys.exit(1)


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Seed system_metrics + DCIM temperature history")
    p.add_argument("--org-id", required=True, help="Organization UUID")
    p.add_argument("--agent-host", required=True, help="Agent host label")
    p.add_argument("--days", type=int, default=30)
    p.add_argument(
        "--scenario",
        choices=("normal", "predictive_disk", "thermal_anomaly"),
        default="normal",
    )
    p.add_argument(
        "--database-url",
        default=os.environ.get(
            "DATABASE_URL_SYNC",
            "postgres://monitra:monitra@localhost:5432/monitra?sslmode=disable",
        ),
    )
    p.add_argument("--interval-minutes", type=int, default=5)
    return p.parse_args()


def dsn(url: str) -> str:
    return url.replace("postgresql+asyncpg://", "postgres://").split("?")[0]


def metric_at(
    scenario: str,
    day_frac: float,
    step: int,
    total: int,
) -> tuple[float, float, float]:
    t = day_frac * 2 * math.pi
    noise = random.uniform(-2, 2)
    cpu = 35 + 15 * math.sin(t * 3) + noise
    cpu = max(5, min(98, cpu))

    ram = 40 + min(45, day_frac * 40) + random.uniform(-1, 1)
    ram = max(10, min(92, ram))

    if scenario == "predictive_disk":
        disk = 85 + (day_frac * 13) + random.uniform(-0.3, 0.3)
    else:
        disk = 45 + (day_frac * 20) + random.uniform(-0.5, 0.5)
    disk = max(5, min(99, disk))
    return cpu, ram, disk


def thermal_at(scenario: str, day_frac: float) -> float:
    base = 24 + 4 * math.sin(day_frac * math.pi * 4)
    if scenario == "thermal_anomaly" and 0.4 < day_frac < 0.55:
        base += 18 + random.uniform(0, 5)
    return max(18, min(48, base + random.uniform(-1, 1)))


def main() -> None:
    args = parse_args()
    org_id = uuid.UUID(args.org_id)
    host = args.agent_host.strip()
    now = datetime.now(timezone.utc)
    start = now - timedelta(days=args.days)
    steps = max(1, (args.days * 24 * 60) // args.interval_minutes)

    rows: list[tuple] = []
    for i in range(steps):
        ts = start + timedelta(minutes=i * args.interval_minutes)
        day_frac = i / steps
        cpu, ram, disk = metric_at(args.scenario, day_frac, i, steps)
        rows.append((ts, org_id, host, cpu, ram, disk))

    conn = psycopg2.connect(dsn(args.database_url))
    conn.autocommit = False
    try:
        with conn.cursor() as cur:
            cur.execute(
                "DELETE FROM system_metrics WHERE org_id = %s AND host = %s AND timestamp >= %s",
                (str(org_id), host, start),
            )
            execute_batch(
                cur,
                """
                INSERT INTO system_metrics (
                    timestamp, org_id, host,
                    cpu_usage_percent, ram_usage_percent, disk_usage_percent
                ) VALUES (%s, %s, %s, %s, %s, %s)
                """,
                rows,
                page_size=500,
            )
            temp = thermal_at(args.scenario, 0.5)
            thermal_status = "critical" if temp > 42 else ("warning" if temp > 35 else "norm")
            cur.execute(
                """
                UPDATE rack_servers rs
                SET temperature_celsius = %s,
                    thermal_status = %s::thermal_status,
                    power_draw_watts = COALESCE(power_draw_watts, 180 + %s::int),
                    dcim_updated_at = NOW()
                FROM racks r
                WHERE rs.rack_id = r.id
                  AND r.org_id = %s
                  AND rs.agent_host = %s
                """,
                (temp, thermal_status, int(temp * 3), str(org_id), host),
            )
            cur.execute("SELECT refresh_system_metrics_rollups(%s)", (f"{args.days + 1} days",))
        conn.commit()
        print(f"Inserted {len(rows)} system_metrics rows for {host} ({args.scenario})")
    finally:
        conn.close()


if __name__ == "__main__":
    main()

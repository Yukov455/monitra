# CPU compatibility (legacy x86-64-v1)

CPUs like **Intel Xeon E5405** expose `sse4_1` but **not** `sse4_2` / `popcnt`:

```bash
grep -E 'sse4_2|popcnt' /proc/cpuinfo || echo "NO SSE4.2 — use legacy compose"
```

## What fails on such CPUs

| Component | Modern image | Error |
|-----------|--------------|--------|
| Keycloak 21+ | 24.x | `Fatal glibc error: CPU does not support x86-64-v2` |

## Pinned versions (default compose)

| Service | Image |
|---------|--------|
| Keycloak | `quay.io/keycloak/keycloak:20.0.5` |
| PostgreSQL | `timescale/timescaledb:2.17.2-pg15` |

## Legacy compose

```bash
docker compose -f deploy/docker-compose.yml -f deploy/docker-compose.legacy.yml up -d --build
docker compose -f deploy/docker-compose.yml -f deploy/docker-compose.legacy.yml run --rm migrate
```

Or `make prod-legacy`.

## One-liner deploy on legacy server

```bash
cd /opt/twportainer/monitra && git pull && \
docker compose -f deploy/docker-compose.yml -f deploy/docker-compose.legacy.yml down && \
docker compose -f deploy/docker-compose.yml -f deploy/docker-compose.legacy.yml up -d --build && \
docker compose -f deploy/docker-compose.yml -f deploy/docker-compose.legacy.yml run --rm migrate && \
docker compose -f deploy/docker-compose.yml -f deploy/docker-compose.legacy.yml exec -T api python -m app.seed
```

Modern servers use default compose with TimescaleDB on PostgreSQL 15.

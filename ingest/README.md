# Ingest service

Go HTTP service accepting agent payloads and writing to TimescaleDB.

## Endpoints

- `GET /health`
- `POST /ingest/v1/logs` — NDJSON (optional AES-GCM via `X-Payload-Encrypted: true`)
- `POST /ingest/v1/metrics` — JSON system metrics

Headers:

- `X-Monitra-Token` or `X-Agent-Token`
- `X-Machine-Id`
- `X-Agent-Version`

## Run locally

```bash
export DATABASE_URL=postgres://monitra:monitra@localhost:5432/monitra?sslmode=disable
export REDIS_URL=redis://localhost:6379/0
go run .
```

Docker: included in `deploy/docker-compose.yml`, proxied at `/ingest/` via nginx.

# Agent → ingest → Timescale → Logs UI (verify path)

End-to-end path for host logs. Does **not** require live staging to read; use these checks when verifying a deploy.

```mermaid
flowchart LR
  Agent[monitra-agent] -->|POST /ingest/v1/logs + X-Monitra-Token| Ingest[ingest :8081]
  Ingest -->|insert| TS[(Timescale log_entries)]
  UI[Web Logs page] -->|GET /api/v1/orgs/.../logs/search| API[FastAPI]
  API --> TS
```

## Prerequisites

- Agent token created in org (`/orgs/{id}/agents` or install link `/i/...`).
- `INGEST_AES_KEY` shared by ingest (and agent encryption if enabled).
- Timescale migrations applied (`make migrate` / deploy migrate job).

## Build / run locally

```bash
# Agent binary
make -C agent agent-build

# Ingest service (compose profile or local)
docker compose -f deploy/docker-compose.yml up -d ingest postgres redis
# or: cd ingest && go run .
```

Agent config: see `agent/config.example.yaml` — `server` = ingest base URL (e.g. `https://monitra.example.com` or `http://127.0.0.1:8081`), `token` = `mag_...`.

## Curl checks (no UI)

1. **Ingest health**

   ```bash
   curl -fsS "$INGEST_URL/health"
   ```

2. **Auth rejection** (expect 401)

   ```bash
   curl -sS -o /dev/null -w '%{http_code}\n' \
     -X POST "$INGEST_URL/ingest/v1/logs" \
     -H 'Content-Type: application/json' \
     -d '{"lines":[]}'
   ```

3. **Authenticated log ingest** (NDJSON body — one JSON object per line; AES-GCM path also used by the agent)

   ```bash
   curl -fsS -X POST "$INGEST_URL/ingest/v1/logs" \
     -H "X-Monitra-Token: $MONITRA_AGENT_TOKEN" \
     -H 'Content-Type: application/x-ndjson' \
     --data-binary $'{"timestamp":"2026-08-09T12:00:00Z","host":"demo-host","service":"nginx","level":"info","message":"e2e smoke"}\n'
   ```

4. **API search** (requires user JWT)

   ```bash
   curl -fsS -H "Authorization: Bearer $ACCESS_TOKEN" \
     "$API_URL/orgs/$ORG_ID/logs/search?q=e2e%20smoke&host=demo-host"
   ```

## UI check

1. Open cabinet → **Логи** (`/logs`).
2. Filter by host/service; confirm the smoke line appears within a minute of ingest.

## Make / compose helpers

| Action | Command |
|--------|---------|
| Follow stack logs | `make logs` |
| Seed telemetry (related metrics path) | `make seed-telemetry ORG_ID=... AGENT_HOST=...` |

## Failure checklist

| Symptom | Likely cause |
|---------|----------------|
| 401 from ingest | Bad/disabled token hash; wrong pepper (`INGEST_AES_KEY` / `AGENT_TOKEN_PEPPER`) |
| 200 ingest, empty UI | Wrong `org_id` binding; Timescale search filters; API org permission |
| Decrypt errors in ingest logs | Agent/ingest `INGEST_AES_KEY` mismatch |
| mTLS 403 | `INGEST_MTLS_ENABLED=true` without client cert (`deploy/scripts/init_mtls.sh`) |

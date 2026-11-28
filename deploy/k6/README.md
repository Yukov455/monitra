# k6 load tests for Monitra

Scenarios live in this directory. Install [k6](https://k6.io/docs/get-started/installation/) locally or use the Grafana k6 Docker image.

| Script | Purpose |
|--------|---------|
| `smoke.js` | `/health` baseline |
| `api_concurrent.js` | Concurrent org API reads (needs `ACCESS_TOKEN` + `ORG_ID`) |
| `scheduler_pressure.js` | Ramp public health + status page while watching scheduler metrics |

```bash
# Local / staging smoke
k6 run -e BASE_URL=http://127.0.0.1:8000 deploy/k6/smoke.js

# Concurrent authenticated API
k6 run -e BASE_URL=https://monitra.example.com \
  -e ACCESS_TOKEN="$TOKEN" -e ORG_ID="$ORG_ID" \
  -e VUS=20 -e DURATION=2m \
  deploy/k6/api_concurrent.js

# Public pressure (pair with scheduler Prometheus :9101)
k6 run -e BASE_URL=https://monitra.example.com -e STATUS_SLUG=demo \
  deploy/k6/scheduler_pressure.js
```

Interpret results with scheduler backpressure logs (`batch limit`, `flush pending check_results`) and Grafana dashboards under `deploy/grafana/`.

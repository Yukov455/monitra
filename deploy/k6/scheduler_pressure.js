/**
 * Pressure scenario approximating many check-result writes hitting the API/health
 * and public status page while operators watch scheduler metrics.
 *
 * Pair with Prometheus scrape of scheduler `:9101/metrics` (checks_run_total,
 * cycle_duration, errors) while this runs against a busy org.
 *
 *   k6 run -e BASE_URL=https://monitra.example.com -e STATUS_SLUG=demo \
 *     deploy/k6/scheduler_pressure.js
 */
import http from 'k6/http'
import { check, sleep } from 'k6'

export const options = {
  scenarios: {
    ramp_public: {
      executor: 'ramping-vus',
      startVUs: 5,
      stages: [
        { duration: '30s', target: 50 },
        { duration: '1m', target: 100 },
        { duration: '30s', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<3000'],
  },
}

const BASE = (__ENV.BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')
const SLUG = __ENV.STATUS_SLUG || 'demo'

export default function () {
  const health = http.get(`${BASE}/health`)
  check(health, { 'health': (r) => r.status === 200 })

  const status = http.get(`${BASE}/api/v1/public/status-pages/${SLUG}`)
  check(status, {
    'status page': (r) => r.status === 200 || r.status === 404,
  })
  sleep(0.1)
}

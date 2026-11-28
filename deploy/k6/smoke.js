/**
 * k6 load scenarios for Monitra API / public surfaces.
 *
 * Usage (against staging or local):
 *   k6 run -e BASE_URL=https://monitra.example.com deploy/k6/smoke.js
 *   k6 run -e BASE_URL=http://127.0.0.1:8000 deploy/k6/api_concurrent.js
 *   k6 run -e BASE_URL=http://127.0.0.1:8000 deploy/k6/scheduler_pressure.js
 *
 * Auth-heavy paths need ACCESS_TOKEN + ORG_ID when hitting private APIs.
 */
import http from 'k6/http'
import { check, sleep } from 'k6'

export const options = {
  vus: Number(__ENV.VUS || 5),
  duration: __ENV.DURATION || '30s',
  thresholds: {
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<1500'],
  },
}

const BASE = (__ENV.BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')

export default function () {
  const health = http.get(`${BASE}/health`)
  check(health, {
    'health 200': (r) => r.status === 200,
  })
  sleep(0.5)
}

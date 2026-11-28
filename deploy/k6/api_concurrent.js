/**
 * Concurrent authenticated API reads (org checks / incidents / plan).
 *
 *   k6 run -e BASE_URL=https://app.example \
 *     -e ACCESS_TOKEN=... -e ORG_ID=... \
 *     deploy/k6/api_concurrent.js
 */
import http from 'k6/http'
import { check, sleep } from 'k6'

export const options = {
  scenarios: {
    concurrent_api: {
      executor: 'constant-vus',
      vus: Number(__ENV.VUS || 20),
      duration: __ENV.DURATION || '1m',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.1'],
    http_req_duration: ['p(95)<2000'],
  },
}

const BASE = (__ENV.BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')
const TOKEN = __ENV.ACCESS_TOKEN || ''
const ORG = __ENV.ORG_ID || ''

export default function () {
  const headers = TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}
  const paths = ORG && TOKEN
    ? [
        `/api/v1/orgs/${ORG}/checks`,
        `/api/v1/orgs/${ORG}/incidents`,
        `/api/v1/orgs/${ORG}/plan`,
      ]
    : ['/health', '/api/v1/plans']

  for (const p of paths) {
    const res = http.get(`${BASE}${p}`, { headers })
    check(res, {
      [`${p} ok`]: (r) => r.status === 200 || r.status === 401 || r.status === 403,
    })
  }
  sleep(0.2)
}

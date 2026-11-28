import type { Check } from './api'

function seedFromId(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return h
}

export interface DemoTimelineIncident {
  id: string
  label: string
  /** Смещение начала от «сейчас», в часах */
  startedHoursAgo: number
  durationHours: number
  severity: 'down' | 'degraded'
  /** Если задано — только для этой проверки */
  checkId?: string
}

/** Исторические инциденты для графиков за 30 суток */
export const DEMO_TIMELINE_INCIDENTS: DemoTimelineIncident[] = [
  {
    id: 'db-tuesday',
    label: 'Падение базы данных в прошлый вторник',
    startedHoursAgo: 98,
    durationHours: 2.5,
    severity: 'down',
    checkId: '10000000-0000-4000-8000-00000000000d',
  },
  {
    id: 'load-spike',
    label: 'Пиковый всплеск нагрузки на API',
    startedHoursAgo: 132,
    durationHours: 1.2,
    severity: 'degraded',
    checkId: '10000000-0000-4000-8000-000000000009',
  },
  {
    id: 'checkout-slow',
    label: 'Медленный checkout — keyword',
    startedHoursAgo: 48,
    durationHours: 0.8,
    severity: 'degraded',
    checkId: '10000000-0000-4000-8000-000000000004',
  },
  {
    id: 'legacy-outage',
    label: 'Legacy API недоступен',
    startedHoursAgo: 3,
    durationHours: 999,
    severity: 'down',
    checkId: '10000000-0000-4000-8000-000000000008',
  },
]

export const DEMO_SIMULATE_CHECK_ID = '10000000-0000-4000-8000-000000000009'

export interface DemoTimelinePoint {
  checked_at: string
  status: string
  response_ms: number | null
}

function incidentAt(checkId: string, hoursAgo: number): DemoTimelineIncident | null {
  for (const inc of DEMO_TIMELINE_INCIDENTS) {
    if (inc.checkId && inc.checkId !== checkId) continue
    if (hoursAgo >= inc.startedHoursAgo && hoursAgo < inc.startedHoursAgo + inc.durationHours) {
      return inc
    }
  }
  return null
}

export function incidentsForCheck(checkId: string): DemoTimelineIncident[] {
  return DEMO_TIMELINE_INCIDENTS.filter((i) => !i.checkId || i.checkId === checkId)
}

/** Генерация точек мониторинга за последние N часов (по умолчанию 30 суток). */
export function generateDemoTimelinePoints(
  checkId: string,
  check: Check | undefined,
  opts?: { hours?: number; stepMinutes?: number; liveDown?: boolean },
): DemoTimelinePoint[] {
  const hours = opts?.hours ?? 30 * 24
  const stepMinutes = opts?.stepMinutes ?? 60
  const count = Math.ceil((hours * 60) / stepMinutes)
  const now = Date.now()
  const seed = seedFromId(checkId)
  const baseMs = check?.last_response_ms ?? 40 + (seed % 80)
  const liveDown = opts?.liveDown ?? check?.status === 'down'
  const liveDegraded = check?.status === 'degraded'

  const points: DemoTimelinePoint[] = []
  for (let i = 0; i < count; i++) {
    const hoursAgo = ((count - 1 - i) * stepMinutes) / 60
    const inc = incidentAt(checkId, hoursAgo)
    let status = 'up'
    let responseMs: number | null = baseMs + ((seed + i) % 9) * 4

    if (inc) {
      status = inc.severity
      if (inc.severity === 'down') responseMs = null
      else responseMs = baseMs * 4 + (seed % 200)
    } else if (liveDown && i > count - 4) {
      status = 'down'
      responseMs = null
    } else if (liveDegraded && i > count - 8) {
      status = 'degraded'
      responseMs = baseMs * 3
    } else if (hoursAgo < 1 && liveDown) {
      status = 'down'
      responseMs = null
    }

    // Лёгкий шум «ночной» деградации для реализма
    if (status === 'up' && i % 47 === 0) {
      status = 'degraded'
      responseMs = baseMs * 2
    }

    points.push({
      checked_at: new Date(now - hoursAgo * 3600000).toISOString(),
      status,
      response_ms: responseMs,
    })
  }
  return points
}

export function aggregateOrgTimeline(checks: Check[]): DemoTimelinePoint[] {
  if (checks.length === 0) return []
  const hours = 30 * 24
  const stepMinutes = 120
  const count = Math.ceil((hours * 60) / stepMinutes)
  const now = Date.now()
  const perCheck = checks.map((c) =>
    generateDemoTimelinePoints(c.id, c, { hours, stepMinutes }),
  )

  return Array.from({ length: count }, (_, i) => {
    let worst: string = 'up'
    let sum = 0
    let n = 0
    for (const series of perCheck) {
      const p = series[i]
      if (!p) continue
      if (p.status === 'down') worst = 'down'
      else if (p.status === 'degraded' && worst !== 'down') worst = 'degraded'
      if (p.response_ms != null) {
        sum += p.response_ms
        n++
      }
    }
    return {
      checked_at: new Date(now - ((count - 1 - i) * stepMinutes * 60000)).toISOString(),
      status: worst,
      response_ms: n > 0 ? Math.round(sum / n) : null,
    }
  })
}

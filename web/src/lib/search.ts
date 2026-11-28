import type { Check, CheckStatus } from './api'
import { getServerStatus } from './racks'
import type { Rack, ServerHealthStatus } from '../types/rack'

export type SearchTargetKind = 'monitor' | 'rack'

export interface SearchTarget {
  kind: SearchTargetKind
  id: string
  rackId?: string
  name: string
  subtitle: string
  status: CheckStatus
  monitorType?: Check['type']
}

function matchesField(text: string | null | undefined, q: string): boolean {
  if (!text) return false
  return text.toLowerCase().includes(q)
}

function matchesAny(q: string, ...fields: (string | null | undefined)[]): boolean {
  return fields.some((f) => matchesField(f, q))
}

function healthToCheckStatus(s: ServerHealthStatus): CheckStatus {
  if (s === 'up' || s === 'down' || s === 'degraded') return s
  return 'pending'
}

function scoreTarget(name: string, q: string): number {
  const lower = name.toLowerCase()
  const idx = lower.indexOf(q)
  if (idx < 0) return 100
  if (idx === 0) return 0
  return 1 + idx
}

export function searchAllTargets(
  checks: Check[],
  racks: Rack[],
  query: string,
  maxResults = 8,
): SearchTarget[] {
  const q = query.trim().toLowerCase()
  if (!q) return []

  const hits: { target: SearchTarget; score: number }[] = []

  for (const c of checks) {
    if (!matchesAny(q, c.name, c.url, c.host, c.group)) continue
    hits.push({
      score: scoreTarget(c.name, q),
      target: {
        kind: 'monitor',
        id: c.id,
        name: c.name,
        subtitle: c.url ?? c.host ?? '',
        status: c.status,
        monitorType: c.type,
      },
    })
  }

  for (const rack of racks) {
    for (const server of rack.servers) {
      if (!server.ping_enabled) continue
      if (
        !matchesAny(
          q,
          server.name,
          server.hostname,
          server.ping_target,
          rack.name,
          rack.location,
        )
      )
        continue
      hits.push({
        score: scoreTarget(server.name, q) + 0.5,
        target: {
          kind: 'rack',
          id: server.id,
          rackId: rack.id,
          name: server.name,
          subtitle: `${server.hostname || server.ping_target} · ${rack.name}`,
          status: healthToCheckStatus(getServerStatus(server)),
        },
      })
    }
  }

  hits.sort((a, b) => a.score - b.score || a.target.name.localeCompare(b.target.name, 'ru'))
  return hits.slice(0, maxResults).map((h) => h.target)
}

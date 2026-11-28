import type { Check, CheckStatus } from './api'
import { demoServerStats } from './demo'
import { getServerStatus } from './racks'
import type { Rack, RackServer, ServerHealthStatus } from '../types/rack'

export interface RackDashboardEntry {
  kind: 'rack'
  id: string
  serverId: string
  rackId: string
  rackName: string
  name: string
  host: string
  status: CheckStatus
  last_checked_at: string
  last_response_ms: number | null
  uptime_percent: number
  uptime_24h: number
  uptime_7d: number
  uptime_30d: number
}

function toCheckStatus(s: ServerHealthStatus): CheckStatus {
  if (s === 'up' || s === 'down' || s === 'degraded') return s
  return 'pending'
}

function normalizeHost(value: string | null | undefined): string | null {
  if (!value) return null
  const trimmed = value.trim().toLowerCase()
  if (!trimmed) return null
  try {
    if (trimmed.includes('://')) {
      return new URL(trimmed).hostname.toLowerCase()
    }
  } catch {
    /* keep raw value */
  }
  return trimmed.replace(/\/+$/, '')
}

function hostFromCheck(check: Check): string[] {
  const keys: string[] = []
  const host = normalizeHost(check.host)
  if (host) keys.push(host)
  const urlHost = normalizeHost(check.url)
  if (urlHost) keys.push(urlHost)
  if (check.name) keys.push(check.name.trim().toLowerCase())
  return keys
}

/** Host/name keys for rack servers — checks matching these appear only in rack rows. */
export function collectRackHostKeys(racks: Rack[]): Set<string> {
  const keys = new Set<string>()
  for (const rack of racks) {
    for (const server of rack.servers) {
      for (const value of [server.agent_host, server.hostname, server.ping_target, server.name]) {
        const key = normalizeHost(value)
        if (key) keys.add(key)
      }
    }
  }
  return keys
}

export function checkIsInRack(check: Check, rackKeys: Set<string>): boolean {
  if (rackKeys.size === 0) return false
  return hostFromCheck(check).some((key) => rackKeys.has(key))
}

export function filterChecksForDashboard(checks: Check[], racks: Rack[]): Check[] {
  const rackKeys = collectRackHostKeys(racks)
  if (rackKeys.size === 0) return checks
  return checks.filter((check) => !checkIsInRack(check, rackKeys))
}

export function rackServersToDashboardEntries(racks: Rack[]): RackDashboardEntry[] {
  const entries: RackDashboardEntry[] = []
  for (const rack of racks) {
    for (const server of rack.servers) {
      if (!server.ping_enabled && !server.agent_host) continue
      const stats = demoServerStats(server.id)
      const status = toCheckStatus(getServerStatus(server))
      entries.push({
        kind: 'rack',
        id: `rack-${server.id}`,
        serverId: server.id,
        rackId: rack.id,
        rackName: rack.name,
        name: server.name,
        host: server.agent_host || server.hostname || server.ping_target,
        status,
        last_checked_at: stats.last_checked_at,
        last_response_ms: stats.avg_response_ms,
        uptime_percent: stats.uptime_percent,
        uptime_24h: stats.uptime_24h,
        uptime_7d: stats.uptime_7d,
        uptime_30d: stats.uptime_30d,
      })
    }
  }
  return entries
}

export function findRackServer(racks: Rack[], serverId: string): { rack: Rack; server: RackServer } | null {
  for (const rack of racks) {
    const server = rack.servers.find((s) => s.id === serverId)
    if (server) return { rack, server }
  }
  return null
}

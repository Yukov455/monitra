import type { Rack, RackServer, ServerHealthStatus } from '../types/rack'
import type { CheckStatus } from './api'

export function getServerStatus(
  server: RackServer,
  linkedCheckStatus?: CheckStatus | null,
): ServerHealthStatus {
  if (server.reserved) return 'unknown'
  if (linkedCheckStatus === 'down') return 'down'
  if (linkedCheckStatus === 'degraded') return 'degraded'

  const hasLocalMonitors = server.ping_enabled || server.ports.length > 0
  if (!hasLocalMonitors && !server.agent_host && !linkedCheckStatus) return 'unknown'

  const statuses: ServerHealthStatus[] = []
  if (server.ping_enabled) statuses.push(server.ping_status)
  server.ports.forEach((p) => statuses.push(p.status))
  if (linkedCheckStatus === 'up') {
    statuses.push('up')
  }
  if (statuses.length === 0 && server.agent_host) return 'up'
  if (statuses.some((s) => s === 'down')) return 'down'
  if (statuses.some((s) => s === 'degraded')) return 'degraded'
  if (statuses.every((s) => s === 'up' || s === 'unknown')) {
    return statuses.some((s) => s === 'up') ? 'up' : 'unknown'
  }
  return 'unknown'
}

/**
 * Contiguous U slots for a server at u_position (U counted from bottom).
 * u_position is the highest U in the block; the server extends toward U 1.
 * E.g. position 40, 2U → U 40 and U 39; position 4, 4U → U 4, 3, 2, 1.
 */
export function getSlotsForPlacement(uPosition: number, uHeight: number): number[] {
  const slots: number[] = []
  for (let u = uPosition - uHeight + 1; u <= uPosition; u++) slots.push(u)
  return slots
}

export function getOccupiedSlots(
  servers: RackServer[],
  excludeServerId?: string,
): Set<number> {
  const occupied = new Set<number>()
  for (const server of servers) {
    if (excludeServerId && server.id === excludeServerId) continue
    for (const u of getSlotsForPlacement(server.u_position, server.u_height)) {
      occupied.add(u)
    }
  }
  return occupied
}

export function getOccupiedSlotsForRack(rack: Rack, excludeServerId?: string): Set<number> {
  return getOccupiedSlots(rack.servers, excludeServerId)
}

export function canPlaceServer(
  rack: Rack,
  uPosition: number,
  uHeight: number,
  excludeServerId?: string,
): boolean {
  if (uPosition < 1 || uHeight < 1) return false
  if (uPosition < uHeight || uPosition > rack.height_u) return false
  const occupied = getOccupiedSlots(rack.servers, excludeServerId)
  for (const u of getSlotsForPlacement(uPosition, uHeight)) {
    if (occupied.has(u)) return false
  }
  return true
}

export function getAvailableStartPositions(
  rack: Rack,
  uHeight: number,
  excludeServerId?: string,
): number[] {
  const starts: number[] = []
  for (let u = uHeight; u <= rack.height_u; u++) {
    if (canPlaceServer(rack, u, uHeight, excludeServerId)) starts.push(u)
  }
  return starts
}

export function getUsedU(rack: Rack): number {
  return getOccupiedSlotsForRack(rack).size
}

export function rackHealthSummary(rack: Rack): { up: number; down: number; total: number } {
  let up = 0
  let down = 0
  for (const server of rack.servers) {
    const status = getServerStatus(server)
    if (status === 'up') up++
    else if (status === 'down' || status === 'degraded') down++
  }
  return { up, down, total: rack.servers.length }
}

export function newServerId(): string {
  return `srv-${crypto.randomUUID()}`
}

export function newRackId(): string {
  return `rack-${crypto.randomUUID()}`
}

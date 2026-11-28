import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { api } from '../lib/api'
import { DEMO_ENTERED_EVENT, isDemoApi } from '../lib/demoSession'
import { canPlaceServer, newRackId, newServerId } from '../lib/racks'
import type { Rack, RackInput, RackServer, RackServerInput } from '../types/rack'
import { useAuth } from './AuthContext'

const STORAGE_KEY = 'monitra-racks-v1'

interface RacksContextValue {
  racks: Rack[]
  loading: boolean
  getRack: (id: string) => Rack | undefined
  addRack: (input: RackInput) => Rack
  updateRack: (id: string, input: Partial<RackInput>) => void
  deleteRack: (id: string) => void
  addServer: (rackId: string, input: RackServerInput) => RackServer | null
  updateServer: (rackId: string, serverId: string, input: Partial<RackServerInput>) => void
  deleteServer: (rackId: string, serverId: string) => void
  refresh: () => Promise<void>
}

const RacksContext = createContext<RacksContextValue | null>(null)

function loadFromStorage(orgId: string): Rack[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Rack[]
    if (!Array.isArray(parsed)) return null
    return parsed.filter((r) => r.org_id === orgId)
  } catch {
    return null
  }
}

function saveToStorage(racks: Rack[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(racks))
  } catch {
    /* ignore quota */
  }
}

export function RacksProvider({ children }: { children: ReactNode }) {
  const { org } = useAuth()
  const [racks, setRacks] = useState<Rack[]>([])
  const [loading, setLoading] = useState(true)

  const persist = useCallback((next: Rack[]) => {
    setRacks(next)
    saveToStorage(next)
  }, [])

  const refresh = useCallback(async () => {
    if (!org) return
    setLoading(true)
    try {
      const data = await api.racks(org.id)
      persist(data)
    } catch {
      const stored = loadFromStorage(org.id)
      if (stored?.length) persist(stored)
    } finally {
      setLoading(false)
    }
  }, [org, persist])

  useEffect(() => {
    if (!org) return
    void refresh()
  }, [org, refresh])

  useEffect(() => {
    const onDemo = () => {
      if (org) void refresh()
    }
    window.addEventListener(DEMO_ENTERED_EVENT, onDemo)
    return () => window.removeEventListener(DEMO_ENTERED_EVENT, onDemo)
  }, [org, refresh])

  useEffect(() => {
    if (!org || !isDemoApi()) return
    const tickServerId = '80000000-0000-4000-8000-000000000001'
    const timer = window.setInterval(() => {
      setRacks((prev) => {
        const next = prev.map((rack) => ({
          ...rack,
          servers: rack.servers.map((s) => {
            if (s.id !== tickServerId || s.temperature_celsius == null) return s
            const delta = (Math.random() - 0.5) * 1.6
            const temp = Math.max(36, Math.min(48, s.temperature_celsius + delta))
            return {
              ...s,
              temperature_celsius: Math.round(temp * 10) / 10,
              power_draw_watts:
                s.power_draw_watts != null
                  ? Math.round(s.power_draw_watts + (Math.random() - 0.5) * 8)
                  : s.power_draw_watts,
            }
          }),
        }))
        saveToStorage(next)
        return next
      })
    }, 30000)
    return () => window.clearInterval(timer)
  }, [org])

  const getRack = useCallback((id: string) => racks.find((r) => r.id === id), [racks])

  const addRack = useCallback(
    (input: RackInput): Rack => {
      if (!org) throw new Error('no org')
      if (isDemoApi()) {
        const rack: Rack = {
          id: newRackId(),
          org_id: org.id,
          ...input,
          servers: [],
        }
        persist([...racks, rack])
        return rack
      }
      const optimistic: Rack = {
        id: newRackId(),
        org_id: org.id,
        ...input,
        servers: [],
      }
      persist([...racks, optimistic])
      void api
        .createRack(org.id, input)
        .then(() => refresh())
        .catch(() => {})
      return optimistic
    },
    [org, racks, persist, refresh],
  )

  const updateRack = useCallback(
    (id: string, input: Partial<RackInput>) => {
      if (!org) return
      const next = racks.map((r) => (r.id === id ? { ...r, ...input } : r))
      persist(next)
      void api.updateRack(org.id, id, input).catch(() => {})
    },
    [org, racks, persist],
  )

  const deleteRack = useCallback(
    (id: string) => {
      if (!org) return
      const next = racks.filter((r) => r.id !== id)
      persist(next)
      void api.deleteRack(org.id, id).catch(() => {})
    },
    [org, racks, persist],
  )

  const addServer = useCallback(
    (rackId: string, input: RackServerInput): RackServer | null => {
      const rack = racks.find((r) => r.id === rackId)
      if (!rack) return null
      if (!canPlaceServer(rack, input.u_position, input.u_height)) return null
      const server: RackServer = {
        id: newServerId(),
        rack_id: rackId,
        ping_status: input.ping_enabled ? 'up' : 'unknown',
        ...input,
        ports: input.ports.map((p) => ({ ...p, status: p.status ?? 'up' })),
      }
      const next = racks.map((r) =>
        r.id === rackId ? { ...r, servers: [...r.servers, server] } : r,
      )
      persist(next)
      if (org && !isDemoApi()) {
        void api.createRackServer(org.id, rackId, input).then(() => refresh()).catch(() => {})
      }
      return server
    },
    [org, racks, persist, refresh],
  )

  const normalizePorts = (ports: RackServerInput['ports'], prev: RackServer['ports']) =>
    (ports ?? prev).map((p) => ({
      port: p.port,
      status: ('status' in p && p.status) || prev.find((x) => x.port === p.port)?.status || 'up',
    }))

  const updateServer = useCallback(
    (rackId: string, serverId: string, input: Partial<RackServerInput>) => {
      const rack = racks.find((r) => r.id === rackId)
      if (!rack) return
      const target = rack.servers.find((s) => s.id === serverId)
      if (!target) return
      const uPosition = input.u_position ?? target.u_position
      const uHeight = input.u_height ?? target.u_height
      if (!canPlaceServer(rack, uPosition, uHeight, serverId)) return

      const next = racks.map((r) => {
        if (r.id !== rackId) return r
        return {
          ...r,
          servers: r.servers.map((s) => {
            if (s.id !== serverId) return s
            const ports = input.ports ? normalizePorts(input.ports, s.ports) : s.ports
            return { ...s, ...input, ports }
          }),
        }
      })
      persist(next)
      if (org && !isDemoApi()) {
        void api
          .updateRackServer(org.id, rackId, serverId, input)
          .then(() => refresh())
          .catch(() => {})
      }
    },
    [org, racks, persist, refresh],
  )

  const deleteServer = useCallback(
    (rackId: string, serverId: string) => {
      const next = racks.map((r) =>
        r.id === rackId ? { ...r, servers: r.servers.filter((s) => s.id !== serverId) } : r,
      )
      persist(next)
      if (org && !isDemoApi()) {
        void api.deleteRackServer(org.id, rackId, serverId).catch(() => {})
      }
    },
    [org, racks, persist],
  )

  const value = useMemo(
    () => ({
      racks,
      loading,
      getRack,
      addRack,
      updateRack,
      deleteRack,
      addServer,
      updateServer,
      deleteServer,
      refresh,
    }),
    [
      racks,
      loading,
      getRack,
      addRack,
      updateRack,
      deleteRack,
      addServer,
      updateServer,
      deleteServer,
      refresh,
    ],
  )

  return <RacksContext.Provider value={value}>{children}</RacksContext.Provider>
}

export function useRacks() {
  const ctx = useContext(RacksContext)
  if (!ctx) throw new Error('useRacks must be used within RacksProvider')
  return ctx
}

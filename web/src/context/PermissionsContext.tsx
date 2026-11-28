import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { api, type OrgPermissions } from '../lib/api'
import { PERMISSION_KEYS } from '../lib/permissionsUi'
import { useAuth } from './AuthContext'
import { isDemoSession, isDemoMode } from '../lib/demoSession'

type PermMap = OrgPermissions

interface PermissionsContextValue {
  permissions: PermMap | null
  loading: boolean
  can: (resource: string, action?: 'read' | 'write') => boolean
  refresh: () => Promise<void>
}

const PermissionsContext = createContext<PermissionsContextValue | null>(null)

function demoApiActive(): boolean {
  return isDemoMode() || isDemoSession()
}

/** Full owner-equivalent access so demo sidebar matches a normal full-access user. */
const DEMO_PERMS: PermMap = Object.fromEntries(
  PERMISSION_KEYS.map((key) => [key, { read: true, write: true }]),
)

export function PermissionsProvider({ children }: { children: ReactNode }) {
  const { org, authenticated } = useAuth()
  const [permissions, setPermissions] = useState<PermMap | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    if (!org || !authenticated) {
      setPermissions(null)
      setLoading(false)
      return
    }
    if (demoApiActive()) {
      setPermissions(DEMO_PERMS)
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const data = await api.myPermissions(org.id)
      setPermissions(data.permissions)
    } catch {
      setPermissions(DEMO_PERMS)
    } finally {
      setLoading(false)
    }
  }, [org, authenticated])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const can = useCallback(
    (resource: string, action: 'read' | 'write' = 'read') => {
      if (!permissions) return true
      if (demoApiActive()) return true
      const section = permissions[resource]
      if (!section) return false
      if (action === 'write') return !!section.write
      return !!(section.read || section.write)
    },
    [permissions],
  )

  return (
    <PermissionsContext.Provider value={{ permissions, loading, can, refresh }}>
      {children}
    </PermissionsContext.Provider>
  )
}

export function usePermissions() {
  const ctx = useContext(PermissionsContext)
  if (!ctx) throw new Error('usePermissions outside provider')
  return ctx
}

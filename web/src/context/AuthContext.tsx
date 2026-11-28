import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import keycloak, {
  applyKeycloakSession,
  clearStoredSession,
  ensureFreshToken,
  initKeycloak,
  isDemoMode,
  login as kcLogin,
  logout as kcLogout,
} from '../lib/keycloak'
import { api, type Org, type User } from '../lib/api'
import { enterDemoSession, exitDemoSession, isDemoSession, isDemoApi } from '../lib/demoSession'
import * as store from '../lib/demoStore'

interface AuthState {
  ready: boolean
  authenticated: boolean
  user: User | null
  org: Org | null
  demoMode: boolean
  login: (loginHint?: string, redirectUri?: string) => void
  loginWithPassword: (email: string, password: string, redirectUri?: string) => Promise<void>
  logout: () => void
  enterDemo: () => void
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

function loadDemoUser(): { user: User; org: Org } {
  return { user: store.demoMe(), org: store.demoOrgs()[0] }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [authenticated, setAuthenticated] = useState(false)
  const [user, setUser] = useState<User | null>(null)
  const [org, setOrg] = useState<Org | null>(null)
  const [demoMode, setDemoMode] = useState(false)

  const applyDemo = useCallback(() => {
    const d = loadDemoUser()
    setDemoMode(true)
    setAuthenticated(true)
    setUser(d.user)
    setOrg(d.org)
  }, [])

  const refresh = useCallback(async () => {
    if (isDemoApi() || isDemoSession()) {
      applyDemo()
      return
    }
    if (!keycloak.token) {
      setAuthenticated(false)
      setUser(null)
      setOrg(null)
      setDemoMode(false)
      return
    }
    try {
      const ok = await ensureFreshToken((refreshToken) => api.refreshToken(refreshToken))
      if (!ok) {
        clearStoredSession()
        setAuthenticated(false)
        setUser(null)
        setOrg(null)
        setDemoMode(false)
        return
      }
      let lastErr: unknown
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const me = await api.me()
          setUser(me)
          const orgs = await api.orgs()
          setOrg(orgs[0] ?? null)
          setAuthenticated(true)
          setDemoMode(false)
          return
        } catch (e) {
          lastErr = e
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 500 * (attempt + 1)))
          }
        }
      }
      throw lastErr
    } catch {
      clearStoredSession()
      setAuthenticated(false)
      setUser(null)
      setOrg(null)
      setDemoMode(false)
    }
  }, [applyDemo])

  useEffect(() => {
    ;(async () => {
      if (isDemoMode() || isDemoSession()) {
        applyDemo()
        setReady(true)
        return
      }
      const auth = await initKeycloak()
      setAuthenticated(auth || !!keycloak.token)
      if (auth || keycloak.token) {
        await refresh()
      }
      setReady(true)
    })()
  }, [applyDemo, refresh])

  const value: AuthState = {
    ready,
    authenticated,
    user,
    org,
    demoMode,
    login: (loginHint?: string, redirectUri?: string) => {
      if (isDemoMode() || isDemoSession()) {
        window.location.href = redirectUri ?? '/dashboard'
        return
      }
      void kcLogin(loginHint, redirectUri)
    },
    loginWithPassword: async (email: string, password: string, _redirectUri?: string) => {
      if (isDemoMode() || isDemoSession()) {
        applyDemo()
        return
      }
      const tokens = await api.login({ email: email.trim().toLowerCase(), password })
      applyKeycloakSession(tokens)
      await refresh()
    },
    logout: () => {
      clearStoredSession()
      exitDemoSession()
      setUser(null)
      setOrg(null)
      setAuthenticated(false)
      setDemoMode(false)
      if (isDemoMode() || !keycloak.authenticated) {
        window.location.href = '/login'
        return
      }
      void kcLogout()
    },
    enterDemo: () => {
      enterDemoSession()
      applyDemo()
    },
    refresh,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth outside provider')
  return ctx
}

import Keycloak from 'keycloak-js'
import { isDemoMode } from './demoSession'

const AUTH_STORAGE_KEY = 'monitra_session'

/** Production must not fall back to localhost — otherwise login/logout redirects break. */
export function resolveKeycloakUrl(): string {
  const fromEnv = import.meta.env.VITE_KEYCLOAK_URL?.trim()
  if (fromEnv && !fromEnv.includes('localhost')) {
    return fromEnv.replace(/\/$/, '')
  }
  if (typeof window !== 'undefined') {
    return `${window.location.origin}/auth`
  }
  return 'http://localhost/auth'
}

const keycloak = new Keycloak({
  url: resolveKeycloakUrl(),
  realm: import.meta.env.VITE_KEYCLOAK_REALM || 'monitra',
  clientId: import.meta.env.VITE_KEYCLOAK_CLIENT_ID || 'monitra-web',
})

export default keycloak

export { isDemoMode }

export interface KeycloakSessionTokens {
  access_token: string
  refresh_token?: string | null
  expires_in?: number
}

function tokenExpiresInSeconds(token?: string): number | null {
  try {
    const src = token ?? keycloak.token
    if (!src) return null
    const payload = src.split('.')[1]
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    const exp = JSON.parse(json).exp as number | undefined
    if (!exp) return null
    return exp - Math.floor(Date.now() / 1000)
  } catch {
    return null
  }
}

export function persistKeycloakSession(tokens: KeycloakSessionTokens): void {
  if (typeof window === 'undefined') return
  const expiresAt = tokens.expires_in
    ? Date.now() + tokens.expires_in * 1000
    : undefined
  sessionStorage.setItem(
    AUTH_STORAGE_KEY,
    JSON.stringify({
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token ?? null,
      expires_at: expiresAt,
    }),
  )
}

export function loadStoredSession(): KeycloakSessionTokens | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(AUTH_STORAGE_KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as {
      access_token?: string
      refresh_token?: string | null
      expires_at?: number
    }
    if (!data.access_token) return null
    if (data.expires_at && data.expires_at < Date.now() + 10_000) return null
    return {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
    }
  } catch {
    return null
  }
}

export function clearStoredSession(): void {
  if (typeof window === 'undefined') return
  sessionStorage.removeItem(AUTH_STORAGE_KEY)
}

/** Apply tokens from /auth/login (password grant via API). */
export function applyKeycloakSession(tokens: KeycloakSessionTokens): void {
  keycloak.token = tokens.access_token
  keycloak.refreshToken = tokens.refresh_token ?? undefined
  keycloak.authenticated = true
  try {
    const payload = tokens.access_token.split('.')[1]
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    keycloak.tokenParsed = JSON.parse(json)
    keycloak.subject = keycloak.tokenParsed?.sub
    keycloak.realmAccess = keycloak.tokenParsed?.realm_access
    keycloak.resourceAccess = keycloak.tokenParsed?.resource_access
    keycloak.timeSkew = 0
  } catch {
    /* token still usable for API calls */
  }
  persistKeycloakSession(tokens)
}

/** Keep access token fresh; API-login tokens cannot use keycloak-js refresh (wrong client). */
export async function ensureFreshToken(
  refreshViaApi?: (refreshToken: string) => Promise<KeycloakSessionTokens>,
): Promise<boolean> {
  if (!keycloak.token) return false
  const expiresIn = tokenExpiresInSeconds()
  if (expiresIn !== null && expiresIn > 30) return true

  if (keycloak.refreshToken && refreshViaApi) {
    try {
      const tokens = await refreshViaApi(keycloak.refreshToken)
      applyKeycloakSession(tokens)
      return true
    } catch {
      clearStoredSession()
      keycloak.token = undefined
      keycloak.refreshToken = undefined
      keycloak.authenticated = false
      return false
    }
  }

  try {
    await keycloak.updateToken(30)
    if (keycloak.token) {
      persistKeycloakSession({
        access_token: keycloak.token,
        refresh_token: keycloak.refreshToken,
        expires_in: tokenExpiresInSeconds() ?? undefined,
      })
    }
    return !!keycloak.token
  } catch {
    return tokenExpiresInSeconds() !== null && (tokenExpiresInSeconds() ?? 0) > 0
  }
}

export async function initKeycloak(): Promise<boolean> {
  if (isDemoMode()) return false

  const stored = loadStoredSession()
  if (stored) {
    applyKeycloakSession(stored)
    return true
  }

  try {
    const authenticated = await keycloak.init({
      onLoad: 'check-sso',
      pkceMethod: 'S256',
      silentCheckSsoRedirectUri: `${window.location.origin}/silent-check-sso.html`,
      checkLoginIframe: false,
    })
    if (authenticated && keycloak.token) {
      persistKeycloakSession({
        access_token: keycloak.token,
        refresh_token: keycloak.refreshToken,
        expires_in: tokenExpiresInSeconds() ?? undefined,
      })
    }
    return authenticated
  } catch (e) {
    console.warn('Keycloak init failed', e)
    return false
  }
}

function appOrigin(): string {
  return window.location.origin
}

export function login(loginHint?: string, redirectUri?: string) {
  if (isDemoMode()) {
    window.location.href = redirectUri ?? '/dashboard'
    return Promise.resolve()
  }
  return keycloak.login({
    redirectUri: redirectUri ?? `${appOrigin()}/dashboard`,
    ...(loginHint ? { loginHint } : {}),
  })
}

export function logout() {
  clearStoredSession()
  if (isDemoMode()) {
    window.location.href = '/login'
    return Promise.resolve()
  }
  return keycloak.logout({ redirectUri: `${appOrigin()}/login` })
}

export function getToken(): string | undefined {
  return keycloak.token
}

/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_KEYCLOAK_URL: string
  readonly VITE_KEYCLOAK_REALM: string
  readonly VITE_KEYCLOAK_CLIENT_ID: string
  readonly VITE_API_URL: string
  readonly VITE_APP_URL: string
  readonly VITE_DEMO_MODE: string
  /** Optional PostHog project API key — enables client analytics when set. */
  readonly VITE_POSTHOG_KEY?: string
  /** Optional PostHog host (default https://eu.i.posthog.com). */
  readonly VITE_POSTHOG_HOST?: string
  /** Alias for VITE_POSTHOG_KEY. */
  readonly VITE_ANALYTICS_KEY?: string
  /** Optional first-party analytics POST URL (JSON body); skips PostHog when set. */
  readonly VITE_ANALYTICS_URL?: string
  readonly VITE_SENTRY_DSN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

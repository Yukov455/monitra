import * as Sentry from '@sentry/react'

/** Optional GlitchTip / Sentry-compatible error tracking (VITE_SENTRY_DSN). */
export function initSentry(): void {
  const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined
  if (!dsn?.trim()) return
  Sentry.init({
    dsn: dsn.trim(),
    environment: import.meta.env.MODE,
    tracesSampleRate: 0.1,
    integrations: [Sentry.browserTracingIntegration()],
  })
}

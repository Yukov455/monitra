/**
 * Optional product analytics (page views + funnel events).
 * No-ops unless VITE_POSTHOG_KEY / VITE_ANALYTICS_KEY or VITE_ANALYTICS_URL is set.
 * Safe to call always — missing keys never break UX.
 */

type AnalyticsProps = Record<string, string | number | boolean | undefined | null>

const POSTHOG_HOST =
  (import.meta.env.VITE_POSTHOG_HOST as string | undefined)?.replace(/\/$/, '') ||
  'https://eu.i.posthog.com'

function analyticsKey(): string {
  return (
    (import.meta.env.VITE_POSTHOG_KEY as string | undefined)?.trim() ||
    (import.meta.env.VITE_ANALYTICS_KEY as string | undefined)?.trim() ||
    ''
  )
}

function customEndpoint(): string {
  return (import.meta.env.VITE_ANALYTICS_URL as string | undefined)?.trim() || ''
}

export function analyticsEnabled(): boolean {
  return Boolean(analyticsKey() || customEndpoint())
}

function distinctId(): string {
  try {
    const key = 'monitra_aid'
    let id = localStorage.getItem(key)
    if (!id) {
      id = crypto.randomUUID()
      localStorage.setItem(key, id)
    }
    return id
  } catch {
    return 'anonymous'
  }
}

function post(body: unknown, url: string): void {
  try {
    const payload = JSON.stringify(body)
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' })
      if (navigator.sendBeacon(url, blob)) return
    }
    void fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
      mode: 'cors',
      credentials: 'omit',
    }).catch(() => {
      /* analytics must never break UX */
    })
  } catch {
    /* ignore */
  }
}

/** Track a named product event (e.g. signup_cta_click, page_view). */
export function track(event: string, properties: AnalyticsProps = {}): void {
  if (typeof window === 'undefined') return
  const key = analyticsKey()
  const custom = customEndpoint()
  if (!key && !custom) return

  const props = {
    ...properties,
    $current_url: window.location.href,
    path: window.location.pathname,
    demo_mode: import.meta.env.VITE_DEMO_MODE === 'true',
  }

  if (custom) {
    post({ event, properties: props, distinct_id: distinctId(), ts: Date.now() }, custom)
    return
  }

  post(
    {
      api_key: key,
      event,
      properties: {
        distinct_id: distinctId(),
        ...props,
      },
    },
    `${POSTHOG_HOST}/capture/`,
  )
}

export function trackPageView(path?: string): void {
  track('page_view', { path: path || window.location.pathname })
}

export function trackSignupCta(placement: string): void {
  track('signup_cta_click', { placement })
}

export function trackDemoCta(placement: string): void {
  track('demo_cta_click', { placement })
}

/** Funnel: completed signup / register success */
export function trackSignup(method: string = 'email'): void {
  track('signup', { method })
}

/** Funnel: first uptime check created */
export function trackFirstCheck(checkType?: string): void {
  try {
    if (localStorage.getItem('monitra_first_check')) {
      track('check_created', { check_type: checkType ?? null, first: false })
      return
    }
    localStorage.setItem('monitra_first_check', '1')
  } catch {
    /* ignore storage */
  }
  track('first_check_created', { check_type: checkType ?? null })
}

/** Funnel: Pro trial started / visible */
export function trackTrialStart(plan: string = 'pro'): void {
  track('trial_start', { plan })
}


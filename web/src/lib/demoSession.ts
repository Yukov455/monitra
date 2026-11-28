import { seedDemoStorage } from './demoStore'

const DEMO_KEY = 'monitra-demo'
export const DEMO_ENTERED_EVENT = 'monitra-demo-entered'

export function isDemoSession(): boolean {
  return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(DEMO_KEY) === '1'
}

export function enterDemoSession(): void {
  sessionStorage.setItem(DEMO_KEY, '1')
  seedDemoStorage()
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(DEMO_ENTERED_EVENT))
  }
}

export function exitDemoSession(): void {
  sessionStorage.removeItem(DEMO_KEY)
}

export function isDemoMode(): boolean {
  return import.meta.env.VITE_DEMO_MODE === 'true'
}

export function isDemoApi(): boolean {
  return isDemoMode() || isDemoSession()
}

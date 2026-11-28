import type { User } from './api'

/** First name for friendly greetings: display_name → email local part → fallback. */
export function firstName(user: User | null | undefined, fallback = 'друг'): string {
  const fromDisplay = user?.display_name?.trim()
  if (fromDisplay) {
    const first = fromDisplay.split(/\s+/)[0]
    if (first) return first
  }
  const email = user?.email?.trim()
  if (email) {
    const local = email.split('@')[0]?.trim()
    if (local) {
      const cleaned = local.replace(/[._+-]+/g, ' ').trim().split(/\s+/)[0]
      if (cleaned) {
        return cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
      }
    }
  }
  return fallback
}

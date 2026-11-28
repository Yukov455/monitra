import type { User } from './api'
import { isDemoApi } from './demoSession'

const ADMIN_EMAILS = (import.meta.env.VITE_ADMIN_EMAILS || '')
  .split(',')
  .map((e: string) => e.trim().toLowerCase())
  .filter(Boolean)

/** Platform admin — never in demo cabinet (local session). */
export function isPlatformAdmin(user: User | null | undefined): boolean {
  if (!user?.email || isDemoApi()) return false
  if (user.is_platform_admin === true) return true
  const email = user.email.toLowerCase()
  return ADMIN_EMAILS.includes(email)
}

import { useEffect, useState } from 'react'
import { api, type AdminStats } from '../../lib/api'
import { ru } from '../../lib/i18n'

export function AdminDashboard() {
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.adminStats().then(setStats).catch((e) => setError(String(e)))
  }, [])

  if (error) {
    return <p className="text-down text-sm">{error}</p>
  }
  if (!stats) {
    return <p className="text-muted">{ru.common.loading}</p>
  }

  const cards = [
    { label: ru.admin.stats.users, value: stats.users_count },
    { label: ru.admin.stats.orgs, value: stats.orgs_count },
    { label: ru.admin.stats.checks, value: stats.checks_count },
  ]

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-extrabold text-ink">{ru.admin.nav.dashboard}</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="card p-5">
            <p className="text-xs font-bold uppercase text-muted">{c.label}</p>
            <p className="mt-2 text-2xl font-extrabold text-ink">{c.value}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { api, type AdminOrg } from '../../lib/api'
import { ru } from '../../lib/i18n'

export function AdminOrgs() {
  const [orgs, setOrgs] = useState<AdminOrg[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api
      .adminOrgs()
      .then(setOrgs)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <p className="text-muted">{ru.common.loading}</p>

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-extrabold text-ink">{ru.admin.nav.orgs}</h2>
        <p className="mt-1 text-sm text-muted">{ru.admin.orgsLimitsHint}</p>
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="bg-[var(--cabinet-hover)] text-left text-xs font-bold uppercase text-muted">
            <tr>
              <th className="px-4 py-3">{ru.admin.table.org}</th>
              <th className="px-4 py-3">{ru.admin.table.checks}</th>
              <th className="px-4 py-3">{ru.admin.table.agentsLimit}</th>
              <th className="px-4 py-3">{ru.admin.table.members}</th>
            </tr>
          </thead>
          <tbody>
            {orgs.map((o) => (
              <tr key={o.id} className="border-t border-line">
                <td className="px-4 py-3">
                  <p className="font-medium text-ink">{o.name}</p>
                  <p className="text-xs text-muted">{o.slug}</p>
                </td>
                <td className="px-4 py-3 text-muted tabular-nums">
                  {o.checks_count} / {o.checks_limit}
                </td>
                <td className="px-4 py-3 text-muted tabular-nums">{o.agents_limit}</td>
                <td className="px-4 py-3 text-muted tabular-nums">{o.members_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

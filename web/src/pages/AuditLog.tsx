import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { api, type AuditEventRow } from '../lib/api'
import { formatDateTime, ru } from '../lib/i18n'
import { PageHeader } from '../components/PageHeader'

export function AuditLog() {
  const { org } = useAuth()
  const [rows, setRows] = useState<AuditEventRow[]>([])
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    if (!org) return
    setLoading(true)
    try {
      setRows(await api.orgAudit(org.id, q || undefined))
    } finally {
      setLoading(false)
    }
  }, [org, q])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="space-y-6">
      <PageHeader title={ru.audit.title} description={ru.audit.subtitle} />
      <div className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={ru.audit.search}
          className="input-field max-w-md flex-1"
        />
        <button type="button" className="btn-secondary" onClick={() => void load()}>
          {ru.common.refresh}
        </button>
      </div>
      {loading ? (
        <p className="text-muted">{ru.common.loading}</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[700px] text-sm">
            <thead className="bg-[var(--cabinet-hover)] text-left text-xs font-bold uppercase text-muted">
              <tr>
                <th className="px-4 py-3">{ru.audit.time}</th>
                <th className="px-4 py-3">{ru.audit.user}</th>
                <th className="px-4 py-3">{ru.audit.action}</th>
                <th className="px-4 py-3">{ru.audit.resource}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-line">
                  <td className="px-4 py-3 text-muted">{formatDateTime(r.created_at)}</td>
                  <td className="px-4 py-3">{r.user_email ?? ru.common.dash}</td>
                  <td className="px-4 py-3 font-mono text-xs">{r.action}</td>
                  <td className="px-4 py-3 text-muted">
                    {r.resource_type ?? ''} {r.resource_id ?? ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="p-6 text-muted">{ru.audit.empty}</p>}
        </div>
      )}
    </div>
  )
}

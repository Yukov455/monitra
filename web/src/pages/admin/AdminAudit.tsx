import { useCallback, useEffect, useState } from 'react'
import { api, type AuditEventRow } from '../../lib/api'
import { formatDateTime, ru } from '../../lib/i18n'

export function AdminAudit() {
  const [rows, setRows] = useState<AuditEventRow[]>([])
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setRows(await api.adminAudit(q || undefined))
    } finally {
      setLoading(false)
    }
  }, [q])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-extrabold text-ink">{ru.audit.adminTitle}</h2>
      <p className="text-sm text-muted">{ru.audit.adminSubtitle}</p>
      <div className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="input-field max-w-md flex-1"
          placeholder={ru.audit.search}
        />
        <button type="button" className="btn-secondary" onClick={() => void load()}>
          {ru.common.refresh}
        </button>
      </div>
      {loading ? (
        <p>{ru.common.loading}</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[800px] text-sm">
            <thead className="bg-[var(--cabinet-hover)] text-xs font-bold uppercase text-muted">
              <tr>
                <th className="px-4 py-3">{ru.audit.time}</th>
                <th className="px-4 py-3">{ru.audit.user}</th>
                <th className="px-4 py-3">{ru.audit.action}</th>
                <th className="px-4 py-3">org</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-line">
                  <td className="px-4 py-3">{formatDateTime(r.created_at)}</td>
                  <td className="px-4 py-3">{r.user_email ?? '—'}</td>
                  <td className="px-4 py-3 font-mono text-xs">{r.action}</td>
                  <td className="px-4 py-3 text-xs">{r.org_id ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

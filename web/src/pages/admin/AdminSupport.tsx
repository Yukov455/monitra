import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type SupportTicket } from '../../lib/api'
import { formatDateTime, ru } from '../../lib/i18n'

const STATUS_TABS = [
  { id: 'all', label: ru.support.filterAll },
  { id: 'open', label: ru.support.filterOpen },
  { id: 'in_progress', label: ru.support.filterProgress },
  { id: 'resolved', label: ru.support.filterResolved },
] as const

export function AdminSupport() {
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [tickets, setTickets] = useState<SupportTicket[]>([])
  const [selected, setSelected] = useState<SupportTicket | null>(null)
  const [reply, setReply] = useState('')
  const [status, setStatus] = useState('in_progress')

  const load = useCallback(() => {
    api
      .adminSupportTickets(statusFilter === 'all' ? undefined : statusFilter)
      .then(setTickets)
  }, [statusFilter])

  useEffect(() => {
    load()
  }, [load])

  async function sendStaffReply(e: React.FormEvent) {
    e.preventDefault()
    if (!selected || !reply.trim()) return
    await api.adminSupportReply(selected.id, { body: reply, status })
    setReply('')
    setSelected(null)
    load()
  }

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-extrabold text-ink">{ru.support.adminTitle}</h2>
      <p className="text-sm text-muted">{ru.support.adminSubtitle}</p>

      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              statusFilter === tab.id
                ? 'bg-accent-500 text-white'
                : 'bg-[var(--cabinet-hover)] text-muted hover:bg-[var(--cabinet-hover)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ul className="max-h-[32rem] space-y-2 overflow-y-auto">
          {tickets.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => setSelected(t)}
                className={`card w-full px-4 py-3 text-left text-sm ${
                  selected?.id === t.id ? 'ring-2 ring-accent-500' : ''
                }`}
              >
                <p className="font-bold text-ink">{t.subject}</p>
                <p className="text-xs text-muted">
                  {t.user_email} · {t.org_name} · {t.status}
                </p>
                <p className="mt-1 text-[11px] text-muted">
                  {formatDateTime(t.updated_at)}
                </p>
              </button>
            </li>
          ))}
          {tickets.length === 0 && <p className="text-muted">{ru.support.adminEmpty}</p>}
        </ul>
        <div>
          {selected ? (
            <form onSubmit={sendStaffReply} className="card space-y-4 p-6">
              <h3 className="font-bold text-ink">{selected.subject}</h3>
              <p className="text-xs text-muted">
                {selected.user_email} · {selected.org_name}
              </p>
              <div className="max-h-64 space-y-2 overflow-y-auto">
                {selected.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-lg px-3 py-2 text-sm ${
                      m.is_staff ? 'bg-accent-500/10' : 'bg-[var(--cabinet-hover)]'
                    }`}
                  >
                    {m.body}
                  </div>
                ))}
              </div>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="input-field">
                <option value="open">open</option>
                <option value="in_progress">in_progress</option>
                <option value="resolved">resolved</option>
              </select>
              <textarea
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                rows={4}
                className="input-field w-full"
                placeholder={ru.support.replyPlaceholder}
              />
              <button type="submit" className="btn-primary">
                {ru.support.sendReply}
              </button>
            </form>
          ) : (
            <p className="text-muted">{ru.support.adminPick}</p>
          )}
          <Link to="/admin" className="mt-4 inline-block text-sm text-accent-600 hover:underline">
            ← {ru.admin.backToApp}
          </Link>
        </div>
      </div>
    </div>
  )
}

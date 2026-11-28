import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { usePermissions } from '../context/PermissionsContext'
import { api, type SupportTicket } from '../lib/api'
import { PageHeader } from '../components/PageHeader'
import { ru } from '../lib/i18n'

const STATUS_TABS = [
  { id: 'all', label: ru.support.filterAll },
  { id: 'open', label: ru.support.filterOpen },
  { id: 'in_progress', label: ru.support.filterProgress },
  { id: 'resolved', label: ru.support.filterResolved },
] as const

export function Support() {
  const { org } = useAuth()
  const { can } = usePermissions()
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [tickets, setTickets] = useState<SupportTicket[]>([])
  const [showForm, setShowForm] = useState(false)
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!org) return
    api.supportTickets(org.id, statusFilter === 'all' ? undefined : statusFilter).then(setTickets)
  }, [org, statusFilter])

  async function createTicket(e: React.FormEvent) {
    e.preventDefault()
    if (!org) return
    const t = await api.createSupportTicket(org.id, { subject, message })
    setTickets((prev) => [t, ...prev])
    setShowForm(false)
    setSubject('')
    setMessage('')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={ru.support.title}
        description={ru.support.subtitle}
        actions={
          can('support', 'write') ? (
            <button type="button" className="btn-primary" onClick={() => setShowForm(true)}>
              <Plus className="h-4 w-4" />
              {ru.support.newTicket}
            </button>
          ) : undefined
        }
      />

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

      {showForm && (
        <form onSubmit={createTicket} className="card space-y-4 p-6">
          <input
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={ru.support.subject}
            className="input-field w-full"
          />
          <textarea
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={5}
            className="input-field w-full"
            placeholder={ru.support.message}
          />
          <div className="flex gap-2">
            <button type="submit" className="btn-primary">
              {ru.support.send}
            </button>
            <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>
              {ru.common.cancel}
            </button>
          </div>
        </form>
      )}
      <ul className="space-y-2">
        {tickets.map((t) => (
          <li key={t.id}>
            <Link
              to={`/support/${t.id}`}
              className="card flex items-center justify-between px-4 py-3 hover:ring-1 hover:ring-accent-500/30"
            >
              <div>
                <p className="font-bold text-ink">{t.subject}</p>
                <p className="text-xs text-muted">
                  {ru.support.statusLabel}: {t.status}
                </p>
              </div>
              <span className="text-xs text-muted">
                {new Date(t.updated_at).toLocaleDateString('ru-RU')}
              </span>
            </Link>
          </li>
        ))}
        {tickets.length === 0 && <p className="text-muted">{ru.support.empty}</p>}
      </ul>
    </div>
  )
}

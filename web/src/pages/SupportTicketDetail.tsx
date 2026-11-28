import { FormEvent, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { api, type SupportTicket } from '../lib/api'
import { formatDateTime, ru } from '../lib/i18n'

export function SupportTicketDetail() {
  const { id } = useParams<{ id: string }>()
  const { org } = useAuth()
  const [ticket, setTicket] = useState<SupportTicket | null>(null)
  const [reply, setReply] = useState('')

  useEffect(() => {
    if (!org || !id) return
    api.getSupportTicket(org.id, id).then(setTicket)
  }, [org, id])

  async function sendReply(e: FormEvent) {
    e.preventDefault()
    if (!org || !id || !reply.trim()) return
    await api.addSupportMessage(org.id, id, { body: reply })
    setReply('')
    setTicket(await api.getSupportTicket(org.id, id))
  }

  if (!ticket) return <p className="text-muted">{ru.common.loading}</p>

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link to="/support" className="text-sm font-semibold text-accent-600 hover:underline">
        ← {ru.support.back}
      </Link>
      <h1 className="text-xl font-extrabold text-ink">{ticket.subject}</h1>
      <p className="text-sm text-muted">
        {ru.support.statusLabel}: {ticket.status}
      </p>
      <div className="space-y-3">
        {ticket.messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-xl px-4 py-3 text-sm ${
              m.is_staff ? 'bg-accent-500/10 text-ink' : 'bg-[var(--cabinet-hover)] text-ink'
            }`}
          >
            <p className="mb-1 text-xs font-bold text-muted">
              {m.is_staff ? ru.support.staff : ru.support.you} · {formatDateTime(m.created_at)}
            </p>
            <p className="whitespace-pre-wrap">{m.body}</p>
          </div>
        ))}
      </div>
      <form onSubmit={sendReply} className="card space-y-3 p-4">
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
    </div>
  )
}

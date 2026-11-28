import { useCallback, useEffect, useState } from 'react'
import {
  Bell,
  Info,
  Mail,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  Webhook,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { api, type AlertContact } from '../lib/api'
import { ru } from '../lib/i18n'
import { PageHeader } from '../components/PageHeader'
import { AlertContactModal } from '../components/AlertContactModal'

const typeIcons = {
  email: Mail,
  sms: MessageSquare,
  webhook: Webhook,
  telegram: Bell,
}

export function AlertContacts() {
  const { org } = useAuth()
  const [contacts, setContacts] = useState<AlertContact[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [verifyingId, setVerifyingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!org) return
    setLoading(true)
    setError(null)
    try {
      setContacts(await api.alertContacts(org.id))
    } catch (e) {
      setError(e instanceof Error ? e.message : ru.alertContacts.loadError)
    } finally {
      setLoading(false)
    }
  }, [org])

  useEffect(() => {
    load()
  }, [load])

  async function handleToggleEnabled(contact: AlertContact) {
    if (!org) return
    try {
      await api.updateAlertContact(org.id, contact.id, { enabled: !contact.enabled })
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : ru.alertContacts.updateError)
    }
  }

  async function handleDelete(contact: AlertContact) {
    if (!org) return
    if (!window.confirm(ru.alertContacts.deleteConfirm(contact.name))) return
    try {
      await api.deleteAlertContact(org.id, contact.id)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : ru.alertContacts.deleteError)
    }
  }

  async function handleVerify(contact: AlertContact) {
    if (!org) return
    setVerifyingId(contact.id)
    setError(null)
    try {
      await api.verifyAlertContact(org.id, contact.id)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : ru.alertContacts.verifyError)
    } finally {
      setVerifyingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div
        role="status"
        className="flex items-start gap-3 rounded-2xl border border-line bg-[var(--cabinet-hover)] px-4 py-3 text-sm text-muted"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
        <p>{ru.alertContacts.hintBanner}</p>
      </div>

      <PageHeader
        title={ru.alertContacts.title}
        description={ru.alertContacts.description}
        actions={
          <button
            type="button"
            className="btn-primary"
            onClick={() => setCreateOpen(true)}
            disabled={!org}
          >
            <Plus className="h-4 w-4" />
            {ru.alertContacts.add}
          </button>
        }
      />

      {error && (
        <p className="rounded-xl bg-down/10 px-4 py-3 text-sm font-medium text-down">{error}</p>
      )}

      <div className="overflow-hidden rounded-2xl border border-line bg-panel shadow-card">
        {loading ? (
          <p className="p-6 text-sm text-muted">{ru.common.loading}</p>
        ) : contacts.length === 0 ? (
          <p className="p-6 text-sm text-muted">{ru.alertContacts.empty}</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-[var(--cabinet-hover)]">
              <tr>
                <th className="table-th pl-6">{ru.alertContacts.table.contact}</th>
                <th className="table-th">{ru.alertContacts.table.type}</th>
                <th className="table-th">{ru.alertContacts.table.value}</th>
                <th className="table-th">{ru.alertContacts.table.verified}</th>
                <th className="table-th">{ru.alertContacts.table.status}</th>
                <th className="table-th pr-6 text-right">{ru.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cabinet-line)]">
              {contacts.map((c) => {
                const Icon = typeIcons[c.type] ?? Mail
                const typeLabel = ru.alertContacts.types[c.type] ?? c.type
                const isVerifying = verifyingId === c.id
                return (
                  <tr key={c.id} className="hover:bg-[var(--cabinet-hover)]">
                    <td className="table-td pl-6">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--cabinet-hover)]">
                          <Icon className="h-4 w-4 text-muted" />
                        </span>
                        <span className="font-bold text-ink">{c.name}</span>
                      </div>
                    </td>
                    <td className="table-td text-muted">{typeLabel}</td>
                    <td className="table-td font-mono text-xs text-muted">{c.value}</td>
                    <td className="table-td">
                      {c.verified ? (
                        <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-bold text-up">
                          {ru.status.verified}
                        </span>
                      ) : (
                        <span className="rounded-full bg-[var(--cabinet-hover)] px-2 py-0.5 text-xs font-bold text-muted">
                          {ru.status.unverified}
                        </span>
                      )}
                    </td>
                    <td className="table-td">
                      <button
                        type="button"
                        onClick={() => handleToggleEnabled(c)}
                        className={`rounded-full px-2 py-0.5 text-xs font-bold transition-colors ${
                          c.enabled
                            ? 'bg-emerald-500/10 text-up hover:bg-emerald-500/20'
                            : 'bg-[var(--cabinet-hover)] text-muted hover:bg-[var(--cabinet-hover)]'
                        }`}
                        title={c.enabled ? ru.alertContacts.disable : ru.alertContacts.enable}
                      >
                        {c.enabled ? ru.status.active : ru.status.disabled}
                      </button>
                    </td>
                    <td className="table-td pr-6">
                      <div className="flex items-center justify-end gap-1">
                        {c.type === 'email' && !c.verified && (
                          <button
                            type="button"
                            className="btn-ghost rounded-lg px-2 py-1.5 text-xs font-bold text-brand-600"
                            onClick={() => handleVerify(c)}
                            disabled={isVerifying}
                            title={ru.alertContacts.verifyNow}
                          >
                            <Send className="h-3.5 w-3.5" />
                            {isVerifying ? ru.common.saving : ru.alertContacts.verifyNow}
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-ghost rounded-lg p-2 text-down hover:bg-down/10"
                          onClick={() => handleDelete(c)}
                          title={ru.common.delete}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {org && (
        <AlertContactModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          orgId={org.id}
          onCreated={() => void load()}
        />
      )}
    </div>
  )
}

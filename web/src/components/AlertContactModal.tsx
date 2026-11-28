import { useEffect, useState } from 'react'
import { Mail, Send, X } from 'lucide-react'
import { api } from '../lib/api'
import { ru } from '../lib/i18n'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface Props {
  open: boolean
  onClose: () => void
  orgId: string
  onCreated: () => void
}

export function AlertContactModal({ open, onClose, orgId, onCreated }: Props) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [enabled, setEnabled] = useState(true)
  const [sendTest, setSendTest] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setName('')
    setEmail('')
    setEnabled(true)
    setSendTest(false)
    setError(null)
    setSaving(false)
  }, [open])

  if (!open) return null

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const trimmedName = name.trim()
    const trimmedEmail = email.trim().toLowerCase()
    if (!trimmedName) {
      setError(ru.alertContacts.nameRequired)
      return
    }
    if (!trimmedEmail || !EMAIL_RE.test(trimmedEmail)) {
      setError(ru.alertContacts.emailInvalid)
      return
    }
    setSaving(true)
    setError(null)
    try {
      const created = await api.createAlertContact(orgId, {
        name: trimmedName,
        type: 'email',
        value: trimmedEmail,
        enabled,
      })
      if (sendTest) {
        await api.verifyAlertContact(orgId, created.id)
      }
      onCreated()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : ru.alertContacts.createError)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-sm animate-modal-fade">
      <div className="w-full max-w-lg animate-modal-slide rounded-2xl bg-panel shadow-2xl ring-1 ring-line">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink">
            <Mail className="h-5 w-5 text-brand-600" />
            {ru.alertContacts.modalTitle}
          </h2>
          <button type="button" onClick={onClose} className="btn-ghost rounded-xl p-2">
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <p className="text-sm text-muted">{ru.alertContacts.modalHint}</p>
          <label className="block">
            <span className="text-sm font-medium text-ink">{ru.alertContacts.fieldName}</span>
            <input
              className="input-field mt-1"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={ru.alertContacts.namePlaceholder}
              autoFocus
              required
              maxLength={255}
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-ink">{ru.alertContacts.fieldEmail}</span>
            <input
              className="input-field mt-1"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={ru.alertContacts.emailPlaceholder}
              required
              maxLength={255}
            />
          </label>
          <label className="flex cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-line text-brand-600 focus:ring-brand-500"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />
            <span className="text-sm font-medium text-ink">{ru.alertContacts.enabledLabel}</span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-[var(--cabinet-hover)] px-4 py-3">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-line text-brand-600 focus:ring-brand-500"
              checked={sendTest}
              onChange={(e) => setSendTest(e.target.checked)}
            />
            <span className="text-sm text-ink">
              <span className="flex items-center gap-1.5 font-medium text-ink">
                <Send className="h-3.5 w-3.5" />
                {ru.alertContacts.sendTestLabel}
              </span>
              <span className="mt-0.5 block text-muted">{ru.alertContacts.sendTestHint}</span>
            </span>
          </label>
          {error && (
            <p className="rounded-xl bg-down/10 px-4 py-3 text-sm font-medium text-down">{error}</p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary" disabled={saving}>
              {ru.common.cancel}
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? ru.common.saving : ru.alertContacts.add}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

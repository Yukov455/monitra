import { useEffect, useState } from 'react'
import { Copy, KeyRound, X } from 'lucide-react'
import { api, type ApiKeyCreated } from '../lib/api'
import { ru } from '../lib/i18n'

interface Props {
  open: boolean
  onClose: () => void
  orgId: string
  onCreated: (created: ApiKeyCreated) => void
}

export function ApiKeyModal({ open, onClose, orgId, onCreated }: Props) {
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setName('')
    setError(null)
    setSaving(false)
  }, [open])

  if (!open) return null

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError(ru.apiKeys.nameRequired)
      return
    }
    setSaving(true)
    setError(null)
    try {
      const created = await api.createApiKey(orgId, { name: trimmed })
      onCreated(created)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : ru.apiKeys.createError)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-sm animate-modal-fade">
      <div className="w-full max-w-lg animate-modal-slide rounded-2xl bg-panel shadow-2xl ring-1 ring-line">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink">
            <KeyRound className="h-5 w-5 text-brand-600" />
            {ru.apiKeys.modalTitle}
          </h2>
          <button type="button" onClick={onClose} className="btn-ghost rounded-xl p-2">
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <p className="text-sm text-muted">{ru.apiKeys.modalHint}</p>
          <label className="block">
            <span className="text-sm font-medium text-ink">{ru.apiKeys.table.name}</span>
            <input
              className="input-field mt-1"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={ru.apiKeys.namePlaceholder}
              autoFocus
              required
              maxLength={255}
            />
          </label>
          {error && (
            <p className="rounded-xl bg-down/10 px-4 py-3 text-sm font-medium text-down">{error}</p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary" disabled={saving}>
              {ru.common.cancel}
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? ru.common.saving : ru.apiKeys.create}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

interface SecretModalProps {
  open: boolean
  secret: ApiKeyCreated | null
  onClose: () => void
}

export function ApiKeySecretModal({ open, secret, onClose }: SecretModalProps) {
  if (!open || !secret) return null

  async function copySecret(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      window.alert(ru.apiKeys.copied)
    } catch {
      window.alert(`${ru.apiKeys.copyManual}\n\n${text}`)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-sm animate-modal-fade">
      <div className="w-full max-w-xl animate-modal-slide rounded-2xl bg-panel shadow-2xl ring-1 ring-amber-200/80">
        <div className="flex items-center justify-between border-b border-amber-100 bg-amber-50/80 px-6 py-4">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-amber-900">
            <KeyRound className="h-5 w-5" />
            {ru.apiKeys.secretOnce}
          </h2>
          <button type="button" onClick={onClose} className="btn-ghost rounded-xl p-2">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-4 p-6">
          <p className="text-sm text-amber-800">{ru.apiKeys.secretWarning}</p>
          <p className="text-sm font-medium text-ink">
            {ru.apiKeys.table.name}: <span className="font-bold text-ink">{secret.name}</span>
          </p>
          <code className="block break-all rounded-xl bg-[var(--cabinet-hover)] px-4 py-3 font-mono text-sm text-ink ring-1 ring-line">
            {secret.key}
          </code>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => copySecret(secret.key)}>
              <Copy className="h-4 w-4" />
              {ru.apiKeys.copy}
            </button>
            <button type="button" className="btn-primary" onClick={onClose}>
              {ru.common.continue}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

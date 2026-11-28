import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import type { Check, MaintenanceInput, MaintenanceWindow } from '../lib/api'
import { api } from '../lib/api'
import { ru } from '../lib/i18n'

function toLocalInputValue(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function defaultRange(): { starts_at: string; ends_at: string } {
  const start = new Date()
  start.setDate(start.getDate() + 1)
  start.setMinutes(0, 0, 0)
  const end = new Date(start)
  end.setHours(end.getHours() + 2)
  return { starts_at: start.toISOString(), ends_at: end.toISOString() }
}

interface Props {
  open: boolean
  onClose: () => void
  onSave: (data: MaintenanceInput) => Promise<void>
  onDelete?: () => Promise<void>
  initial?: MaintenanceWindow | null
  orgId?: string
}

export function MaintenanceModal({
  open,
  onClose,
  onSave,
  onDelete,
  initial,
  orgId,
}: Props) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [startsAt, setStartsAt] = useState('')
  const [endsAt, setEndsAt] = useState('')
  const [checkIds, setCheckIds] = useState<string[]>([])
  const [checks, setChecks] = useState<Check[]>([])
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (!open || !orgId) return
    api.checks(orgId).then(setChecks).catch(() => setChecks([]))
  }, [open, orgId])

  useEffect(() => {
    if (!open) return
    if (initial) {
      setName(initial.name)
      setDescription(initial.description ?? '')
      setStartsAt(toLocalInputValue(initial.starts_at))
      setEndsAt(toLocalInputValue(initial.ends_at))
      setCheckIds(initial.affected_check_ids ?? [])
    } else {
      const range = defaultRange()
      setName('')
      setDescription('')
      setStartsAt(toLocalInputValue(range.starts_at))
      setEndsAt(toLocalInputValue(range.ends_at))
      setCheckIds([])
    }
  }, [initial, open])

  if (!open) return null

  function toggleCheck(id: string) {
    setCheckIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const startIso = new Date(startsAt).toISOString()
    const endIso = new Date(endsAt).toISOString()
    if (new Date(endIso) <= new Date(startIso)) return
    setSaving(true)
    try {
      await onSave({
        name: name.trim(),
        description: description.trim() || undefined,
        starts_at: startIso,
        ends_at: endIso,
        check_ids: checkIds,
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!onDelete || !confirm(ru.maintenance.deleteConfirm)) return
    setDeleting(true)
    try {
      await onDelete()
      onClose()
    } finally {
      setDeleting(false)
    }
  }

  const rangeInvalid = new Date(endsAt) <= new Date(startsAt)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-panel shadow-2xl ring-1 ring-line">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="text-lg font-extrabold text-ink">
            {initial ? ru.maintenance.editTitle : ru.maintenance.modalTitle}
          </h2>
          <button type="button" onClick={onClose} className="btn-ghost rounded-xl p-2">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto p-6">
            <label className="block">
              <span className="text-sm font-medium text-ink">{ru.maintenance.fields.title}</span>
              <input
                className="input-field mt-1"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-ink">
                {ru.maintenance.fields.description}
              </span>
              <textarea
                className="input-field mt-1 min-h-[72px] resize-y"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={ru.maintenance.fields.descriptionPlaceholder}
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-sm font-medium text-ink">
                  {ru.maintenance.fields.startsAt}
                </span>
                <input
                  type="datetime-local"
                  className="input-field mt-1"
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                  required
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-ink">
                  {ru.maintenance.fields.endsAt}
                </span>
                <input
                  type="datetime-local"
                  className="input-field mt-1"
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                  required
                />
              </label>
            </div>
            {rangeInvalid && (
              <p className="text-sm text-down">{ru.maintenance.rangeError}</p>
            )}
            <div>
              <p className="mb-2 text-sm font-medium text-ink">
                {ru.maintenance.fields.checks}
              </p>
              <p className="mb-3 text-xs text-muted">{ru.maintenance.fields.checksHint}</p>
              <div className="max-h-48 space-y-2 overflow-y-auto">
                {checks.length === 0 ? (
                  <p className="text-sm text-muted">{ru.maintenance.noChecks}</p>
                ) : (
                  checks.map((c) => (
                    <label
                      key={c.id}
                      className="flex cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-3 hover:bg-[var(--cabinet-hover)]"
                    >
                      <input
                        type="checkbox"
                        checked={checkIds.includes(c.id)}
                        onChange={() => toggleCheck(c.id)}
                        className="h-4 w-4 rounded border-line text-accent-600"
                      />
                      <span className="text-sm font-semibold text-ink">{c.name}</span>
                    </label>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-6 py-4">
            <div>
              {initial && onDelete && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="btn-secondary text-down hover:bg-red-50"
                >
                  {deleting ? ru.common.loading : ru.maintenance.cancelWindow}
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="btn-secondary">
                {ru.common.cancel}
              </button>
              <button
                type="submit"
                disabled={saving || !name.trim() || rangeInvalid}
                className="btn-primary"
              >
                {saving ? ru.common.loading : ru.common.save}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

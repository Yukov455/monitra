import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { ru } from '../../lib/i18n'
import type { Rack, RackInput } from '../../types/rack'

const HEIGHT_OPTIONS = [12, 24, 36, 42, 48]

interface RackModalProps {
  open: boolean
  onClose: () => void
  onSave: (input: RackInput) => void
  initial?: Rack | null
}

export function RackModal({ open, onClose, onSave, initial }: RackModalProps) {
  const [name, setName] = useState('')
  const [location, setLocation] = useState('')
  const [heightU, setHeightU] = useState(42)
  const [description, setDescription] = useState('')

  useEffect(() => {
    if (!open) return
    if (initial) {
      setName(initial.name)
      setLocation(initial.location)
      setHeightU(initial.height_u)
      setDescription(initial.description ?? '')
    } else {
      setName('')
      setLocation('')
      setHeightU(42)
      setDescription('')
    }
  }, [open, initial])

  if (!open) return null

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    onSave({
      name: name.trim(),
      location: location.trim(),
      height_u: heightU,
      description: description.trim() || undefined,
    })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-sm animate-modal-fade">
      <div className="w-full max-w-lg animate-modal-slide rounded-2xl bg-panel shadow-2xl ring-1 ring-line">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="text-lg font-extrabold text-ink">
            {initial ? ru.racks.editRack : ru.racks.addRack}
          </h2>
          <button type="button" onClick={onClose} className="btn-ghost rounded-xl p-2">
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <label className="block">
            <span className="text-sm font-medium text-ink">{ru.racks.name}</span>
            <input
              className="input-field mt-1"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-ink">{ru.racks.room}</span>
            <input
              className="input-field mt-1"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Зал 1 — ряд A"
              required
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-ink">{ru.racks.height}</span>
            <select
              className="input-field mt-1"
              value={heightU}
              onChange={(e) => setHeightU(Number(e.target.value))}
              disabled={!!initial && (initial.servers.length > 0)}
            >
              {HEIGHT_OPTIONS.map((h) => (
                <option key={h} value={h}>
                  {ru.racks.heightU(h)}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-medium text-ink">{ru.racks.notes}</span>
            <textarea
              className="input-field mt-1 min-h-[80px] resize-y"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              {ru.common.cancel}
            </button>
            <button type="submit" className="btn-primary">
              {ru.common.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

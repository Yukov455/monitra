import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { MapPin, Plus, Server } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { RackModal } from '../components/rack/RackModal'
import { useRacks } from '../context/RacksContext'
import { getUsedU, rackHealthSummary } from '../lib/racks'
import { ru } from '../lib/i18n'
import type { Rack, RackInput } from '../types/rack'

function HealthDots({ up, down, total }: { up: number; down: number; total: number }) {
  if (total === 0) {
    return <span className="text-xs text-muted">{ru.common.dash}</span>
  }
  return (
    <div className="flex items-center gap-1.5" title={ru.racks.monitors}>
      {up > 0 && (
        <span className="flex items-center gap-1 text-xs text-up">
          <span className="h-2 w-2 rounded-full bg-up shadow-[0_0_6px_rgba(34,211,168,0.8)]" />
          {up}
        </span>
      )}
      {down > 0 && (
        <span className="flex items-center gap-1 text-xs text-down">
          <span className="h-2 w-2 rounded-full bg-down shadow-[0_0_6px_rgba(248,113,113,0.8)]" />
          {down}
        </span>
      )}
    </div>
  )
}

function RackCard({ rack, onEdit }: { rack: Rack; onEdit: () => void }) {
  const used = getUsedU(rack)
  const health = rackHealthSummary(rack)

  return (
    <Link
      to={`/racks/${rack.id}`}
      className="card-interactive group relative overflow-hidden p-5 animate-rack-card"
    >
      <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-accent-500/10 blur-2xl transition group-hover:bg-accent-400/20" />
      <div className="relative flex items-start justify-between gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-ink shadow-inner ring-1 ring-accent-500/20">
          <Server className="h-5 w-5 text-accent-400" />
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault()
            onEdit()
          }}
          className="rounded-lg px-2 py-1 text-xs font-medium text-muted opacity-0 transition hover:bg-[var(--cabinet-hover)] hover:text-ink group-hover:opacity-100"
        >
          {ru.common.edit}
        </button>
      </div>
      <h3 className="relative mt-4 text-lg font-bold text-ink">{rack.name}</h3>
      <p className="relative mt-1 flex items-center gap-1.5 text-sm text-muted">
        <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-500" />
        {rack.location}
      </p>
      {rack.description && (
        <p className="relative mt-2 line-clamp-2 text-sm text-muted">{rack.description}</p>
      )}
      <div className="relative mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-muted">U</p>
          <p className="mt-0.5 font-mono font-semibold text-ink">
            {ru.racks.usedU(used, rack.height_u)}
          </p>
        </div>
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-muted">
            {ru.racks.servers}
          </p>
          <p className="mt-0.5 font-semibold text-ink">
            {ru.racks.serverCount(rack.servers.length)}
          </p>
        </div>
      </div>
      <div className="relative mt-3 flex items-center justify-between">
        <HealthDots {...health} />
        <span className="text-xs font-medium text-accent-600 opacity-0 transition group-hover:opacity-100">
          {ru.racks.openRack} →
        </span>
      </div>
    </Link>
  )
}

export function Racks() {
  const navigate = useNavigate()
  const { racks, loading, addRack, updateRack } = useRacks()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Rack | null>(null)

  function handleSave(input: RackInput) {
    if (editing) {
      updateRack(editing.id, input)
    } else {
      const rack = addRack(input)
      setEditing(null)
      setModalOpen(false)
      navigate(`/racks/${rack.id}`)
      return
    }
    setModalOpen(false)
    setEditing(null)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={ru.racks.title}
        description={ru.racks.description}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setEditing(null)
                setModalOpen(true)
              }}
            >
              <Plus className="h-4 w-4" />
              {ru.racks.addRack}
            </button>
          </div>
        }
      />

      {loading && racks.length === 0 ? (
        <p className="text-sm text-muted">{ru.common.loading}</p>
      ) : racks.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-16 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-ink ring-1 ring-accent-500/30">
            <Server className="h-8 w-8 text-accent-400" />
          </div>
          <h2 className="mt-6 text-lg font-bold text-ink">{ru.racks.noRacks}</h2>
          <p className="mt-2 max-w-md text-sm text-muted">{ru.racks.noRacksDesc}</p>
          <button
            type="button"
            className="btn-primary mt-6"
            onClick={() => setModalOpen(true)}
          >
            <Plus className="h-4 w-4" />
            {ru.racks.addRack}
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {racks.map((rack) => (
            <RackCard
              key={rack.id}
              rack={rack}
              onEdit={() => {
                setEditing(rack)
                setModalOpen(true)
              }}
            />
          ))}
        </div>
      )}

      <RackModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setEditing(null)
        }}
        onSave={handleSave}
        initial={editing}
      />
    </div>
  )
}

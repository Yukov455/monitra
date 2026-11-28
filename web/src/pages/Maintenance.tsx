import { useCallback, useEffect, useState } from 'react'
import { Calendar, Plus } from 'lucide-react'
import { MaintenanceModal } from '../components/MaintenanceModal'
import { useAuth } from '../context/AuthContext'
import { api, type MaintenanceInput, type MaintenanceWindow } from '../lib/api'
import { formatDateTime, ru } from '../lib/i18n'
import { PageHeader } from '../components/PageHeader'

const statusStyle = {
  scheduled: 'bg-blue-500/10 text-blue-700',
  active: 'bg-amber-500/10 text-amber-700',
  completed: 'bg-[var(--cabinet-hover)] text-muted',
}

const statusLabel = {
  scheduled: ru.status.scheduled,
  active: ru.maintenance.inProgress,
  completed: ru.status.completed,
}

export function Maintenance() {
  const { org } = useAuth()
  const [windows, setWindows] = useState<MaintenanceWindow[]>([])
  const [error, setError] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<MaintenanceWindow | null>(null)

  const load = useCallback(async () => {
    if (!org) return
    try {
      setError(null)
      setWindows(await api.maintenance(org.id))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить окна обслуживания')
      setWindows([])
    }
  }, [org])

  useEffect(() => {
    load()
  }, [load])

  async function handleSave(data: MaintenanceInput) {
    if (!org) return
    if (editing) {
      await api.updateMaintenance(org.id, editing.id, data)
    } else {
      await api.createMaintenance(org.id, data)
    }
    await load()
  }

  async function handleDelete() {
    if (!org || !editing) return
    await api.deleteMaintenance(org.id, editing.id)
    await load()
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={ru.maintenance.title}
        description={ru.maintenance.description}
        actions={
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              setEditing(null)
              setModalOpen(true)
            }}
          >
            <Plus className="h-4 w-4" />
            {ru.maintenance.schedule}
          </button>
        }
      />

      {error && (
        <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-down">{error}</p>
      )}

      <div className="space-y-3">
        {windows.length === 0 && !error && (
          <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
            {ru.maintenance.empty}
          </p>
        )}
        {windows.map((w) => (
          <div key={w.id} className="card flex flex-wrap items-center gap-4 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--cabinet-hover)]">
              <Calendar className="h-5 w-5 text-muted" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold text-ink">{w.name}</h3>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-bold ${statusStyle[w.status]}`}
                >
                  {statusLabel[w.status]}
                </span>
              </div>
              {w.description && (
                <p className="mt-1 text-sm text-muted">{w.description}</p>
              )}
              <p className="mt-1 text-sm text-muted">
                {formatDateTime(w.starts_at)} — {formatDateTime(w.ends_at)}
              </p>
              <p className="mt-2 text-xs text-muted">
                {w.monitors.length > 0
                  ? ru.maintenance.monitors(w.monitors.join(', '))
                  : ru.maintenance.monitorsNone}
              </p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setEditing(w)
                setModalOpen(true)
              }}
            >
              {ru.common.edit}
            </button>
          </div>
        ))}
      </div>

      <MaintenanceModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setEditing(null)
        }}
        onSave={handleSave}
        onDelete={editing ? handleDelete : undefined}
        initial={editing}
        orgId={org?.id}
      />
    </div>
  )
}

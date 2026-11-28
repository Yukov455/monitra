import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { RackModal } from '../components/rack/RackModal'
import { RackThermalLegend } from '../components/rack/RackThermalLegend'
import { RackVisualization } from '../components/rack/RackVisualization'
import { ServerDetailPanel } from '../components/rack/ServerDetailPanel'
import { ServerModal } from '../components/rack/ServerModal'
import { useAuth } from '../context/AuthContext'
import { useRacks } from '../context/RacksContext'
import { api, type CheckStatus } from '../lib/api'
import { isDemoApi } from '../lib/demoSession'
import { getUsedU, rackHealthSummary } from '../lib/racks'
import { ru } from '../lib/i18n'
import type { RackInput, RackServer, RackServerInput } from '../types/rack'

export function RackDetail() {
  const { id } = useParams<{ id: string }>()
  const { org } = useAuth()
  const isDemo = isDemoApi()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const { getRack, updateRack, deleteRack, addServer, updateServer, deleteServer } = useRacks()
  const rack = id ? getRack(id) : undefined
  const [linkedStatus, setLinkedStatus] = useState<Record<string, CheckStatus>>({})

  const [rackModalOpen, setRackModalOpen] = useState(false)
  const [serverModalOpen, setServerModalOpen] = useState(false)
  const [panelServer, setPanelServer] = useState<RackServer | null>(null)
  const [editingServer, setEditingServer] = useState<RackServer | null>(null)
  const [placeU, setPlaceU] = useState(1)
  const [previewPlacement, setPreviewPlacement] = useState<{ u: number; h: number } | null>(
    null,
  )

  const health = useMemo(() => (rack ? rackHealthSummary(rack) : null), [rack])
  const used = rack ? getUsedU(rack) : 0

  const serverIdFromUrl = searchParams.get('server')

  useEffect(() => {
    if (!org || !rack) return
    void api.checks(org.id).then((checks) => {
      const map: Record<string, CheckStatus> = {}
      for (const c of checks) {
        if (c.rack_server_id && rack.servers.some((s) => s.id === c.rack_server_id)) {
          const prev = map[c.rack_server_id]
          if (c.status === 'down' || prev === 'down') map[c.rack_server_id] = 'down'
          else if (c.status === 'degraded' || prev === 'degraded') map[c.rack_server_id] = 'degraded'
          else if (c.status === 'up') map[c.rack_server_id] = prev ?? 'up'
          else if (!prev) map[c.rack_server_id] = c.status
        }
      }
      setLinkedStatus(map)
    })
  }, [org, rack])

  useEffect(() => {
    if (!rack || !serverIdFromUrl) return
    const server = rack.servers.find((s) => s.id === serverIdFromUrl)
    if (server) setPanelServer(server)
  }, [rack, serverIdFromUrl])

  function openServerPanel(server: RackServer) {
    setPanelServer(server)
    setSearchParams({ server: server.id }, { replace: true })
  }

  function closeServerPanel() {
    setPanelServer(null)
    setSearchParams({}, { replace: true })
  }

  if (!rack) {
    return (
      <div className="space-y-4">
        <Link to="/racks" className="btn-ghost inline-flex w-fit">
          <ArrowLeft className="h-4 w-4" />
          {ru.racks.backToRacks}
        </Link>
        <p className="text-muted">{ru.racks.noRacks}</p>
      </div>
    )
  }

  const rackId = rack.id

  function handleRackSave(input: RackInput) {
    updateRack(rackId, input)
    setRackModalOpen(false)
  }

  function handleServerSave(input: RackServerInput) {
    if (editingServer) {
      updateServer(rackId, editingServer.id, input)
    } else {
      addServer(rackId, input)
    }
    setServerModalOpen(false)
    setEditingServer(null)
  }

  function handlePanelSave(input: RackServerInput) {
    if (!panelServer) return
    updateServer(rackId, panelServer.id, input)
  }

  const panelServerLive =
    panelServer != null ? rack.servers.find((s) => s.id === panelServer.id) ?? panelServer : null

  const hasDcim = rack.servers.some(
    (s) =>
      s.agent_host ||
      s.power_draw_watts != null ||
      s.temperature_celsius != null,
  )

  function handleDeleteRack() {
    if (!window.confirm(ru.racks.deleteRackConfirm)) return
    deleteRack(rackId)
    navigate('/racks')
  }

  return (
    <div className="space-y-6">
      <Link to="/racks" className="btn-ghost inline-flex w-fit text-muted">
        <ArrowLeft className="h-4 w-4" />
        {ru.racks.backToRacks}
      </Link>

      <PageHeader
        title={rack.name}
        description={`${rack.location} · ${ru.racks.usedU(used, rack.height_u)} · ${ru.racks.serverCount(rack.servers.length)}`}
        actions={
          <>
            <button type="button" onClick={handleDeleteRack} className="btn-secondary text-down">
              <Trash2 className="h-4 w-4" />
              {ru.racks.deleteRack}
            </button>
            <button type="button" onClick={() => setRackModalOpen(true)} className="btn-secondary">
              {ru.common.edit}
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setEditingServer(null)
                setPlaceU(1)
                setServerModalOpen(true)
              }}
            >
              <Plus className="h-4 w-4" />
              {ru.racks.addServer}
            </button>
          </>
        }
      />

      <p className="rounded-xl border border-line bg-[var(--cabinet-hover)] px-4 py-3 text-sm text-muted">
        {ru.racks.observeOnlyNote}
      </p>

      {isDemo && hasDcim && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-950">
          <strong>Телеметрия в демо:</strong> агент читает сенсоры (ipmitool sensor) только для наблюдения;
          ingest обновляет поля стойки по <span className="font-mono">agent_host</span>. Управление BMC/power нет.
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-stretch sm:gap-4">
        <div className="card flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3.5 text-sm">
          <span className="w-full font-bold text-ink sm:w-auto">{ru.racks.monitors}</span>
          <span className="flex items-center gap-1.5 text-up">
            <span className="h-2.5 w-2.5 rounded-full bg-up" />
            {ru.racks.legend.up}: {health?.up ?? 0}
          </span>
          <span className="flex items-center gap-1.5 text-down">
            <span className="h-2.5 w-2.5 rounded-full bg-down" />
            {ru.racks.legend.down}: {health?.down ?? 0}
          </span>
        </div>
        <div className="card flex flex-1 flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3.5 text-xs text-muted">
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-3 w-3 shrink-0 rounded border border-accent-500/40 bg-ink rack-legend-up" />
            {ru.racks.legend.up}
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-3 w-3 shrink-0 rounded border border-red-500/40 bg-ink rack-legend-down" />
            {ru.racks.legend.down}
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-3 w-3 shrink-0 rounded border border-amber-500/40 bg-ink rack-legend-degraded" />
            {ru.racks.legend.degraded}
          </span>
        </div>
      </div>

      <RackThermalLegend rack={rack} />

      <div className="card p-4 sm:p-5 lg:p-6">
        <RackVisualization
          rack={rack}
          placingHeight={previewPlacement?.h ?? 1}
          excludeServerId={editingServer?.id}
          previewPosition={serverModalOpen ? previewPlacement?.u : undefined}
          previewHeight={previewPlacement?.h ?? 1}
          linkedCheckStatusByServer={linkedStatus}
          onSlotClick={(u) => {
            setEditingServer(null)
            setPlaceU(u)
            setServerModalOpen(true)
          }}
          onServerClick={openServerPanel}
        />
      </div>

      <RackModal
        open={rackModalOpen}
        onClose={() => setRackModalOpen(false)}
        onSave={handleRackSave}
        initial={rack}
      />

      <ServerModal
        open={serverModalOpen}
        onClose={() => {
          setServerModalOpen(false)
          setEditingServer(null)
          setPreviewPlacement(null)
        }}
        rack={rack}
        initial={editingServer}
        defaultPosition={placeU}
        onPlacementPreview={(u, h) => setPreviewPlacement({ u, h })}
        onSave={handleServerSave}
        onDelete={
          editingServer
            ? () => {
                deleteServer(rack.id, editingServer.id)
                setServerModalOpen(false)
                setEditingServer(null)
              }
            : undefined
        }
      />

      <ServerDetailPanel
        open={panelServerLive != null}
        rack={rack}
        server={panelServerLive}
        onClose={closeServerPanel}
        onSave={handlePanelSave}
        onDelete={
          panelServer
            ? () => {
                deleteServer(rack.id, panelServer.id)
                closeServerPanel()
              }
            : undefined
        }
      />
    </div>
  )
}

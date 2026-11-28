import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Server, X } from 'lucide-react'
import { canPlaceServer, getServerStatus } from '../../lib/racks'
import { demoServerStats, type ServerStats } from '../../lib/demo'
import { isDemoApi } from '../../lib/demoSession'
import { formatDateTime, ru } from '../../lib/i18n'
import type { Rack, RackServer, RackServerInput } from '../../types/rack'
import type { CheckStatus } from '../../lib/api'
import { StatusBadge } from '../StatusBadge'
import { UptimeBar } from '../UptimeBar'
import { ServerResponseChart } from './ServerResponseChart'
import { AgentHostField } from './AgentHostField'
import { RackAgentTelemetry } from './RackAgentTelemetry'
import { RackDcimPanel } from './RackDcimPanel'

const U_HEIGHTS = [1, 2, 4] as const

function rackStatusToCheck(status: ReturnType<typeof getServerStatus>): CheckStatus {
  if (status === 'up' || status === 'down' || status === 'degraded') return status
  return 'pending'
}

interface ServerDetailPanelProps {
  open: boolean
  rack: Rack
  server: RackServer | null
  onClose: () => void
  onSave: (input: RackServerInput) => void
  onDelete?: () => void
}

export function ServerDetailPanel({
  open,
  rack,
  server,
  onClose,
  onSave,
  onDelete,
}: ServerDetailPanelProps) {
  const [stats, setStats] = useState<ServerStats | null>(null)
  const [name, setName] = useState('')
  const [hostname, setHostname] = useState('')
  const [uPosition, setUPosition] = useState(1)
  const [uHeight, setUHeight] = useState<1 | 2 | 4>(1)
  const [pingEnabled, setPingEnabled] = useState(true)
  const [pingTarget, setPingTarget] = useState('')
  const [agentHost, setAgentHost] = useState('')
  const [ports, setPorts] = useState<number[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open || !server) return
    if (isDemoApi()) setStats(demoServerStats(server.id))
    else setStats(null)
    setError('')
    setName(server.name)
    setHostname(server.hostname)
    setUPosition(server.u_position)
    setUHeight(server.u_height)
    setPingEnabled(server.ping_enabled)
    setPingTarget(server.ping_target)
    setAgentHost(server.agent_host || '')
    setPorts(server.ports.map((p) => p.port))
  }, [open, server])

  if (!open || !server) return null

  const status = rackStatusToCheck(getServerStatus(server))

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!server) return
    if (!canPlaceServer(rack, uPosition, uHeight, server.id)) {
      setError(ru.racks.placementInvalid)
      return
    }
    onSave({
      name: name.trim(),
      hostname: hostname.trim(),
      u_position: uPosition,
      u_height: uHeight,
      ping_enabled: pingEnabled,
      ping_target: pingEnabled ? pingTarget.trim() || hostname.trim() : '',
      agent_host: agentHost.trim() || null,
      ports: ports.filter((p) => p > 0 && p <= 65535).map((port) => ({ port })),
      device_type: server.device_type || 'server',
      reserved: Boolean(server.reserved),
    })
  }

  return (
    <>
      <button
        type="button"
        className="fixed inset-0 z-40 bg-ink/40 backdrop-blur-sm animate-modal-fade"
        onClick={onClose}
        aria-label={ru.aria.closeMenu}
      />
      <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col border-l border-line bg-panel shadow-2xl animate-modal-slide">
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-lg font-extrabold text-ink">{server.name}</h2>
              <StatusBadge status={status} pulse={status === 'up'} />
            </div>
            <p className="mt-1 font-mono text-sm text-muted">{server.hostname}</p>
            <Link
              to={`/racks/${rack.id}`}
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-accent-600 hover:text-accent-700"
            >
              <Server className="h-3.5 w-3.5" />
              {rack.name} · {ru.racks.uPosition} {server.u_position}
            </Link>
          </div>
          <button type="button" onClick={onClose} className="btn-ghost shrink-0 rounded-xl p-2">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <RackDcimPanel server={server} rack={rack} />

          <section className="mt-6 space-y-4">
            <h3 className="text-sm font-bold text-ink">{ru.racks.serverStats}</h3>
            {server.agent_host && !isDemoApi() ? (
              <RackAgentTelemetry agentHost={server.agent_host} />
            ) : stats ? (
              <>
                <UptimeBar points={stats.points} label={ru.racks.uptime24h} />
                <div className="flex flex-wrap gap-6 text-sm">
                  <div>
                    <span className="text-muted">24 ч</span>
                    <p className="font-extrabold text-ink">{stats.uptime_24h.toFixed(3)}%</p>
                  </div>
                  <div>
                    <span className="text-muted">7 сут</span>
                    <p className="font-extrabold text-ink">{stats.uptime_7d.toFixed(3)}%</p>
                  </div>
                  <div>
                    <span className="text-muted">30 сут</span>
                    <p className="font-extrabold text-ink">{stats.uptime_30d.toFixed(3)}%</p>
                  </div>
                  <div>
                    <span className="text-muted">{ru.monitor.avgResponse}</span>
                    <p className="font-extrabold font-mono text-ink">
                      {stats.avg_response_ms != null
                        ? `${stats.avg_response_ms} ${ru.common.ms}`
                        : ru.common.dash}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-muted">
                  {ru.monitor.lastCheck}{' '}
                  {stats.last_checked_at ? formatDateTime(stats.last_checked_at) : ru.common.dash}
                </p>
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
                    {ru.monitor.responseChart}
                  </h4>
                  <ServerResponseChart stats={stats} />
                </div>
              </>
            ) : (
              <p className="text-sm text-muted">{ru.racks.agentHostHint}</p>
            )}

            {server.ports.length > 0 && (
              <div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
                  {ru.racks.portChecks}
                </h4>
                <ul className="space-y-1.5">
                  {server.ports.map((p) => (
                    <li
                      key={p.port}
                      className="flex items-center justify-between rounded-lg border border-line bg-[var(--cabinet-hover)] px-3 py-2 text-sm"
                    >
                      <span className="font-mono text-ink">
                        {ru.racks.port} {p.port}
                      </span>
                      <StatusBadge
                        status={
                          p.status === 'up' || p.status === 'down' || p.status === 'degraded'
                            ? p.status
                            : 'pending'
                        }
                        compact
                      />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4 border-t border-line pt-6">
            <h3 className="text-sm font-bold text-ink">{ru.racks.editServer}</h3>
            {error && (
              <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-down">{error}</p>
            )}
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
              <span className="text-sm font-medium text-ink">{ru.racks.hostname}</span>
              <input
                className="input-field mt-1 font-mono"
                value={hostname}
                onChange={(e) => setHostname(e.target.value)}
                required
              />
            </label>
            <AgentHostField value={agentHost} onChange={setAgentHost} />
            <div className="grid grid-cols-2 gap-4">
              <label className="block">
                <span className="text-sm font-medium text-ink">{ru.racks.uPosition}</span>
                <input
                  type="number"
                  min={1}
                  max={rack.height_u}
                  className="input-field mt-1 font-mono"
                  value={uPosition}
                  onChange={(e) => setUPosition(Number(e.target.value))}
                  required
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-ink">{ru.racks.uHeight}</span>
                <select
                  className="input-field mt-1"
                  value={uHeight}
                  onChange={(e) => setUHeight(Number(e.target.value) as 1 | 2 | 4)}
                >
                  {U_HEIGHTS.map((h) => (
                    <option key={h} value={h}>
                      {ru.racks.uHeights[String(h) as '1' | '2' | '4']}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={pingEnabled}
                onChange={(e) => setPingEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-line text-accent-600"
              />
              <span className="text-sm font-semibold text-ink">{ru.racks.pingCheck}</span>
            </label>
            {pingEnabled && (
              <label className="block">
                <span className="text-sm text-muted">{ru.racks.pingTarget}</span>
                <input
                  className="input-field mt-1 font-mono"
                  value={pingTarget}
                  onChange={(e) => setPingTarget(e.target.value)}
                />
              </label>
            )}
            <div className="flex flex-wrap justify-between gap-2 pt-2">
              {onDelete && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(ru.racks.deleteServerConfirm)) onDelete()
                  }}
                  className="rounded-xl px-4 py-2 text-sm font-semibold text-down hover:bg-red-50"
                >
                  {ru.racks.deleteServer}
                </button>
              )}
              <div className="ml-auto flex gap-2">
                <button type="button" onClick={onClose} className="btn-secondary">
                  {ru.common.cancel}
                </button>
                <button type="submit" className="btn-primary">
                  {ru.common.save}
                </button>
              </div>
            </div>
          </form>
        </div>
      </aside>
    </>
  )
}

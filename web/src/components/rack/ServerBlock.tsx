import { Activity, Network, Radio } from 'lucide-react'
import { getServerStatus } from '../../lib/racks'
import { ru } from '../../lib/i18n'
import type { RackServer } from '../../types/rack'

const STATUS_STYLES = {
  up: 'rack-server--up',
  down: 'rack-server--down',
  degraded: 'rack-server--degraded',
  unknown: 'rack-server--unknown',
} as const

interface ServerBlockProps {
  server: RackServer
  onClick: () => void
  compact?: boolean
  linkedCheckStatus?: import('../../lib/api').CheckStatus | null
}

export function ServerBlock({ server, onClick, compact, linkedCheckStatus }: ServerBlockProps) {
  const status = getServerStatus(server, linkedCheckStatus)
  const reserved = Boolean(server.reserved)
  const styleClass = reserved ? 'rack-server--unknown opacity-80' : STATUS_STYLES[status]
  const thermal = server.thermal_status || 'norm'
  const thermalClass =
    thermal === 'critical'
      ? 'rack-thermal--critical'
      : thermal === 'warning'
        ? 'rack-thermal--warning'
        : 'rack-thermal--norm'
  const deviceType = server.device_type || 'server'
  const deviceLabel = ru.racks.deviceTypes[deviceType] ?? deviceType

  const statusLabel = reserved
    ? 'RSV'
    : status === 'up'
      ? 'UP'
      : status === 'down'
        ? 'DOWN'
        : status === 'degraded'
          ? 'WARN'
          : '—'

  const powerTip = [
    server.name,
    server.hostname,
    deviceLabel,
    reserved ? ru.racks.reserved : `Availability: ${statusLabel}`,
    server.temperature_celsius != null ? `${server.temperature_celsius.toFixed(0)}°C` : null,
    server.power_draw_watts != null ? `${server.power_draw_watts} Вт` : null,
    thermal !== 'norm' ? `Тепло: ${thermal}` : null,
    server.agent_host ? `Агент (telemetry) · ${server.agent_host}` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      className={`rack-server ${styleClass} ${thermalClass} group relative flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden rounded-[5px] border text-left transition-[box-shadow,ring-color] duration-200 hover:ring-1 hover:ring-inset hover:ring-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400/50 ${compact ? 'gap-0 px-1.5 py-px text-[10px]' : 'justify-between gap-0.5 px-2 py-1 text-xs'}`}
      title={powerTip}
    >
      <span className="rack-server-led" aria-hidden />
      <div className="relative z-10 min-h-0 min-w-0 shrink-0">
        <p className="truncate font-bold leading-tight text-white">{server.name}</p>
        {!compact && (
          <p className="truncate text-[10px] leading-tight text-muted">{server.hostname}</p>
        )}
        {compact && (
          <p className="truncate text-[9px] leading-tight text-muted">{server.hostname}</p>
        )}
      </div>
      <div
        className={`relative z-10 mt-auto flex min-h-0 shrink-0 items-center gap-1 text-[9px] text-muted ${compact ? 'flex-nowrap' : 'flex-wrap'}`}
      >
        <span className="shrink-0 rounded bg-white/10 px-1 py-px font-mono leading-none">
          {ru.racks.heightU(server.u_height)}
        </span>
        <span className="shrink-0 rounded bg-white/10 px-1 py-px text-[8px] font-semibold uppercase leading-none tracking-wide">
          {reserved ? ru.racks.legend.reserved : deviceLabel}
        </span>
        {server.ping_enabled && !reserved && (
          <span className="inline-flex shrink-0 items-center" title={ru.racks.pingCheck}>
            <Radio className="h-2.5 w-2.5" />
          </span>
        )}
        {server.ports.length > 0 && (
          <span className="inline-flex shrink-0 items-center gap-px" title={ru.racks.portChecks}>
            <Network className="h-2.5 w-2.5" />
            <span className="font-mono">{server.ports.length}</span>
          </span>
        )}
        {server.agent_host && (
          <span className="inline-flex shrink-0 items-center" title={ru.racks.agentLink}>
            <Activity className="h-2.5 w-2.5 text-emerald-400" />
          </span>
        )}
        {(server.ping_enabled || server.ports.length > 0 || server.agent_host) && (
          <Activity className="ml-auto h-2.5 w-2.5 shrink-0 text-accent-400/80 rack-pulse-icon" />
        )}
      </div>
    </button>
  )
}

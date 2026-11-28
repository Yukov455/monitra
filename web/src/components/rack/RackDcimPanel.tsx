import { Flame, Network, Thermometer, Zap } from 'lucide-react'
import { isDemoApi } from '../../lib/demoSession'
import { serverDcimAdvice } from '../../lib/rackDcim'
import type { Rack, RackServer } from '../../types/rack'

const THERMAL_LABELS = {
  norm: 'Норма',
  warning: 'Предупреждение',
  critical: 'Критично',
} as const

interface RackDcimPanelProps {
  server: RackServer
  rack: Rack
}

export function RackDcimPanel({ server, rack }: RackDcimPanelProps) {
  const isDemo = isDemoApi()
  const thermal = server.thermal_status || 'norm'
  const tips = serverDcimAdvice(server, rack)
  const hasData =
    server.power_draw_watts != null ||
    server.temperature_celsius != null ||
    server.network_uplink_speed_mbps != null

  if (!hasData && thermal === 'norm') {
    return (
      <div className="rounded-xl border border-dashed border-line bg-[var(--cabinet-hover)]/50 px-4 py-3 text-sm text-muted">
        DCIM-телеметрия появится после отправки данных агентом (чтение сенсоров / Proxmox). Только
        наблюдение — без BMC power/reboot. Привяжите{' '}
        <span className="font-mono">agent_host</span> к серверу в стойке.
      </div>
    )
  }

  const sourceLabel = isDemo
    ? 'Демо: имитация чтения сенсоров → ingest → стойка (без управления)'
    : server.agent_host
      ? `Телеметрия агента · ${server.agent_host}`
      : 'Агент / сенсоры'

  return (
    <section className="space-y-3 rounded-xl border border-line bg-gradient-to-br from-slate-50 to-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
          <Flame className="h-4 w-4 text-amber-500" />
          Цифровой двойник (DCIM)
        </h3>
        {server.agent_host && (
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
            Observe
          </span>
        )}
      </div>
      <p className="text-xs text-muted">{sourceLabel}</p>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg border border-line bg-panel px-3 py-2">
          <span className="flex items-center gap-1 text-xs text-muted">
            <Zap className="h-3 w-3" /> Питание
          </span>
          <p className="mt-1 font-bold text-ink">
            {server.power_draw_watts != null ? `${server.power_draw_watts} Вт` : '—'}
          </p>
        </div>
        <div className="rounded-lg border border-line bg-panel px-3 py-2">
          <span className="flex items-center gap-1 text-xs text-muted">
            <Thermometer className="h-3 w-3" /> Температура
          </span>
          <p className="mt-1 font-bold text-ink">
            {server.temperature_celsius != null ? `${server.temperature_celsius.toFixed(1)} °C` : '—'}
          </p>
        </div>
        <div className="rounded-lg border border-line bg-panel px-3 py-2">
          <span className="text-xs text-muted">Тепловой статус</span>
          <p
            className={`mt-1 font-bold ${
              thermal === 'critical'
                ? 'text-rose-600'
                : thermal === 'warning'
                  ? 'text-amber-600'
                  : 'text-emerald-600'
            }`}
          >
            {THERMAL_LABELS[thermal]}
          </p>
        </div>
        <div className="rounded-lg border border-line bg-panel px-3 py-2">
          <span className="flex items-center gap-1 text-xs text-muted">
            <Network className="h-3 w-3" /> Uplink
          </span>
          <p className="mt-1 font-bold text-ink">
            {server.network_uplink_speed_mbps != null
              ? `${server.network_uplink_speed_mbps} Мбит/с`
              : '—'}
          </p>
        </div>
      </div>
      {tips.length > 0 && (
        <ul className="space-y-1 text-xs text-muted">
          {tips.map((t) => (
            <li key={t} className="rounded-lg bg-amber-50/80 px-3 py-2 text-amber-950">
              {t}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

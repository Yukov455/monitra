import { Flame, Zap } from 'lucide-react'
import { dcimBalanceAdvice, rackThermalSummary } from '../../lib/rackDcim'
import type { Rack } from '../../types/rack'

interface RackThermalLegendProps {
  rack: Rack
}

export function RackThermalLegend({ rack }: RackThermalLegendProps) {
  const { norm, warning, critical, totalWatts, withPower } = rackThermalSummary(rack)
  const tips = dcimBalanceAdvice(rack)

  return (
    <div className="space-y-3">
      <div className="card flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3.5 text-xs text-muted">
        <span className="flex w-full items-center gap-2 font-bold text-ink sm:w-auto">
          <Flame className="h-4 w-4 text-amber-500" />
          Тепловые зоны
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-6 rounded border border-line0/40 bg-ink rack-thermal--norm" />
          Норма: {norm}
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-6 rounded border border-amber-500/50 bg-gradient-to-b from-amber-500/20 to-transparent rack-thermal--warning" />
          Предупреждение: {warning}
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-6 rounded border border-rose-500/50 bg-gradient-to-b from-rose-500/25 to-transparent rack-thermal--critical" />
          Критично: {critical}
        </span>
        {withPower > 0 && (
          <span className="inline-flex items-center gap-1.5 font-mono text-ink">
            <Zap className="h-3.5 w-3.5 text-amber-500" />
            ~{totalWatts} Вт
          </span>
        )}
      </div>
      {tips.length > 0 && (
        <div className="rounded-xl border border-line bg-[var(--cabinet-hover)] px-4 py-3 text-sm text-ink">
          <p className="text-xs font-bold uppercase tracking-wide text-muted">Балансировка нагрузки</p>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            {tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

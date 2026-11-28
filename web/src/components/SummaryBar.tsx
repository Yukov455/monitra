import type { DashboardSummary } from '../lib/api'
import { ru } from '../lib/i18n'

export function SummaryBar({ summary }: { summary: DashboardSummary }) {
  const items: { label: string; value: number; color: string }[] = [
    { label: ru.dashboard.summary.total, value: summary.total, color: 'text-[var(--cabinet-ink)]' },
    { label: ru.dashboard.summary.up, value: summary.up, color: 'text-up' },
    { label: ru.dashboard.summary.down, value: summary.down, color: 'text-down' },
    {
      label: ru.dashboard.summary.paused,
      value: summary.paused ?? 0,
      color: 'text-paused',
    },
  ]

  if (summary.degraded > 0) {
    items.push({
      label: ru.dashboard.summary.degraded,
      value: summary.degraded,
      color: 'text-degraded',
    })
  }

  if (summary.avg_response_ms != null) {
    items.push({
      label: ru.dashboard.summary.avgMs,
      value: summary.avg_response_ms,
      color: 'text-[var(--cabinet-ink)]',
    })
  }

  const cols =
    items.length >= 5
      ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
      : items.length === 4
        ? 'grid-cols-2 sm:grid-cols-4'
        : 'grid-cols-2 sm:grid-cols-3'

  return (
    <div
      data-demo-tour="summary"
      className={`quiet-kpi-grid ${cols}`}
      title="Сводка по проверкам и серверам в стойках"
    >
      {items.map((item) => (
        <div key={item.label} className="quiet-kpi">
          <p className="text-xs text-[var(--cabinet-muted)]">{item.label}</p>
          <p className={`mt-1.5 text-2xl font-bold tabular-nums ${item.color}`}>{item.value}</p>
        </div>
      ))}
    </div>
  )
}

import { useMemo } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { Check } from '../../lib/api'
import {
  aggregateOrgTimeline,
  DEMO_TIMELINE_INCIDENTS,
  incidentsForCheck,
} from '../../lib/demoTimeline'
import { formatDateTime, formatTime } from '../../lib/i18n'

export function DemoOverviewChart({ checks }: { checks: Check[] }) {
  const points = useMemo(() => aggregateOrgTimeline(checks), [checks])

  const chartData = useMemo(
    () =>
      points.map((p, idx) => ({
        idx,
        time: formatTime(p.checked_at),
        full: formatDateTime(p.checked_at),
        ms: p.response_ms ?? 0,
        status: p.status,
      })),
    [points],
  )

  const incidentBands = useMemo(() => {
    const stepMinutes = 120
    const count = points.length
    const bands: { x1: number; x2: number; label: string; fill: string }[] = []
    for (const inc of DEMO_TIMELINE_INCIDENTS) {
      const startIdx = Math.max(
        0,
        count -
          Math.ceil(((inc.startedHoursAgo + inc.durationHours) * 60) / stepMinutes),
      )
      const endIdx = Math.min(
        count - 1,
        count - Math.ceil((inc.startedHoursAgo * 60) / stepMinutes),
      )
      if (endIdx <= startIdx) continue
      bands.push({
        x1: startIdx,
        x2: endIdx,
        label: inc.label,
        fill: inc.severity === 'down' ? 'rgba(248,113,113,0.18)' : 'rgba(251,191,36,0.2)',
      })
    }
    return bands
  }, [points.length])

  return (
    <div
      data-demo-tour="overview-chart"
      className="rounded-2xl border border-line bg-panel p-5 shadow-card"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-ink">Нагрузка и инциденты за 30 суток</h2>
          <p className="mt-1 text-xs text-muted">
            Симуляция реального продакшена: простои, пики и восстановления уже на графике
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-down/80" /> простой
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-degraded/80" /> деградация
          </span>
        </div>
      </div>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="demoLoad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#06b6d4" stopOpacity={0.35} />
                <stop offset="100%" stopColor="#06b6d4" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="time" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
            <YAxis tick={{ fontSize: 10 }} width={42} unit=" ms" />
            {incidentBands.map((b) => (
              <ReferenceArea
                key={b.label}
                x1={b.x1}
                x2={b.x2}
                fill={b.fill}
                strokeOpacity={0}
              />
            ))}
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.[0]) return null
                const row = payload[0].payload as (typeof chartData)[0]
                return (
                  <div className="rounded-xl border border-line bg-panel px-3 py-2 text-xs shadow-lg">
                    <p className="font-semibold text-ink">{row.full}</p>
                    <p className="text-muted">Отклик: {row.ms} ms</p>
                    <p className="text-muted">Статус: {row.status}</p>
                  </div>
                )
              }}
            />
            <Area
              type="monotone"
              dataKey="ms"
              stroke="#0891b2"
              strokeWidth={2}
              fill="url(#demoLoad)"
              dot={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-4 flex flex-wrap gap-2">
        {DEMO_TIMELINE_INCIDENTS.slice(0, 3).map((inc) => (
          <li
            key={inc.id}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
              inc.severity === 'down'
                ? 'bg-red-50 text-red-700'
                : 'bg-amber-50 text-amber-800'
            }`}
          >
            {inc.label}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function DemoCheckIncidentLegend({ checkId }: { checkId: string }) {
  const items = incidentsForCheck(checkId)
  if (items.length === 0) return null
  return (
    <ul className="mt-3 flex flex-wrap gap-2">
      {items.map((inc) => (
        <li
          key={inc.id}
          className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
            inc.severity === 'down' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'
          }`}
        >
          {inc.label}
        </li>
      ))}
    </ul>
  )
}

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { ServerStats } from '../../lib/demo'
import { formatTime, ru } from '../../lib/i18n'

interface ServerResponseChartProps {
  stats: ServerStats
  height?: number
}

export function ServerResponseChart({ stats, height = 200 }: ServerResponseChartProps) {
  const chartData = stats.points.slice(-48).map((p) => ({
    time: formatTime(p.checked_at),
    ms: p.response_ms ?? 0,
  }))

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData}>
          <defs>
            <linearGradient id="rackMsGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#06b6d4" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#06b6d4" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey="time" tick={{ fontSize: 10 }} stroke="#94a3b8" />
          <YAxis tick={{ fontSize: 10 }} stroke="#94a3b8" unit={` ${ru.common.ms}`} />
          <Tooltip
            contentStyle={{
              borderRadius: 12,
              border: '1px solid #e2e8f0',
              fontSize: 12,
            }}
          />
          <Area
            type="monotone"
            dataKey="ms"
            stroke="#0891b2"
            strokeWidth={2}
            fill="url(#rackMsGrad)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

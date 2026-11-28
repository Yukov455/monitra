import { ru } from '../lib/i18n'

const color: Record<string, string> = {
  up: 'bg-up',
  down: 'bg-down',
  degraded: 'bg-degraded',
  paused: 'bg-paused',
}

export function UptimeBar({
  points,
  segments = 45,
  label,
}: {
  points?: { status: string }[]
  segments?: number
  label?: string
}) {
  const bars: string[] = []
  if (points?.length) {
    const step = Math.max(1, Math.floor(points.length / segments))
    for (let i = 0; i < segments; i++) {
      const p = points[Math.min(i * step, points.length - 1)]
      bars.push(color[p?.status] || 'bg-slate-200')
    }
  } else {
    for (let i = 0; i < segments; i++) {
      bars.push(i % 11 === 5 ? 'bg-down' : 'bg-up')
    }
  }

  return (
    <div>
      {label && (
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">
          {label}
        </p>
      )}
      <div className="flex gap-[2px]" title={label ?? ru.aria.uptimeHistory}>
        {bars.map((c, i) => (
          <div
            key={i}
            className={`h-7 flex-1 min-w-[2px] max-w-[5px] rounded-sm ${c}`}
          />
        ))}
      </div>
    </div>
  )
}

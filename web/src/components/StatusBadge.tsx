import type { CheckStatus } from '../lib/api'
import { statusLabels } from '../lib/i18n'

const badgeStyle: Record<CheckStatus, string> = {
  up: 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/25',
  down: 'bg-red-500/10 text-red-700 ring-red-500/25',
  degraded: 'bg-amber-500/10 text-amber-800 ring-amber-500/25',
  paused: 'bg-[var(--cabinet-hover)]0/10 text-muted ring-slate-400/25',
  pending: 'bg-[var(--cabinet-hover)] text-muted ring-slate-300/30',
}

const dotColor: Record<CheckStatus, string> = {
  up: 'bg-up',
  down: 'bg-down',
  degraded: 'bg-degraded',
  paused: 'bg-paused',
  pending: 'bg-slate-400',
}

const pulseColor: Record<CheckStatus, string> = {
  up: 'ring-up/50',
  down: 'ring-down/50',
  degraded: 'ring-degraded/40',
  paused: '',
  pending: '',
}

export function StatusDot({ status, pulse }: { status: CheckStatus; pulse?: boolean }) {
  const showPulse = pulse && (status === 'up' || status === 'down' || status === 'degraded')
  return (
    <span className="relative inline-flex h-3 w-3 shrink-0 items-center justify-center" title={statusLabels[status]}>
      {showPulse && (
        <span
          className={`absolute inset-0 rounded-full ${dotColor[status]} opacity-40 animate-pulse-ring ${pulseColor[status]}`}
        />
      )}
      <span className={`relative h-2.5 w-2.5 rounded-full ${dotColor[status]} ring-2 ring-white`} />
    </span>
  )
}

export function StatusBadge({
  status,
  compact,
  pulse,
}: {
  status: CheckStatus
  compact?: boolean
  pulse?: boolean
}) {
  if (compact) return <StatusDot status={status} pulse={pulse} />
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${badgeStyle[status]}`}
    >
      <StatusDot status={status} pulse={pulse} />
      {statusLabels[status]}
    </span>
  )
}

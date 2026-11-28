import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import {
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  Server,
  Trash2,
} from 'lucide-react'
import type { Check } from '../lib/api'
import type { RackDashboardEntry } from '../lib/rackDashboard'
import { formatRelativeTime, ru } from '../lib/i18n'
import { MonitorTypeIcon } from './MonitorTypeIcon'
import { StatusDot } from './StatusBadge'

type UptimePeriod = '24h' | '7d' | '30d'

const periodLabels: Record<UptimePeriod, string> = {
  '24h': '24 ч',
  '7d': '7 сут',
  '30d': '30 сут',
}

function uptimeForCheck(check: Check, period: UptimePeriod) {
  if (period === '24h') return check.uptime_24h ?? check.uptime_percent
  if (period === '7d') return check.uptime_7d ?? check.uptime_percent
  return check.uptime_30d ?? check.uptime_percent
}

function uptimeForRack(entry: RackDashboardEntry, period: UptimePeriod) {
  if (period === '24h') return entry.uptime_24h
  if (period === '7d') return entry.uptime_7d
  return entry.uptime_30d
}

function rowStatusClass(status: Check['status']) {
  return `monitor-row monitor-row--${status}`
}

interface Props {
  checks: Check[]
  rackEntries?: RackDashboardEntry[]
  onEdit: (check: Check) => void
  onPause?: (check: Check) => void
  onDelete?: (check: Check) => void
}

type MenuState = {
  check: Check
  x: number
  y: number
}

export function MonitorTable({ checks, rackEntries = [], onEdit, onPause, onDelete }: Props) {
  const [period, setPeriod] = useState<UptimePeriod>('24h')
  const [menu, setMenu] = useState<MenuState | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const hasRack = rackEntries.length > 0
  const empty = checks.length === 0 && !hasRack

  useEffect(() => {
    if (!menu) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenu(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [menu])

  useEffect(() => {
    if (!menu || !menuRef.current) return
    const rect = menuRef.current.getBoundingClientRect()
    const padding = 8
    let x = menu.x
    let y = menu.y
    if (rect.right > window.innerWidth - padding) {
      x -= rect.right - (window.innerWidth - padding)
    }
    if (rect.bottom > window.innerHeight - padding) {
      y -= rect.height + 36
    }
    if (x !== menu.x || y !== menu.y) {
      setMenu((current) => (current ? { ...current, x, y } : null))
    }
  }, [menu])

  function openMenu(e: React.MouseEvent<HTMLButtonElement>, check: Check) {
    const rect = e.currentTarget.getBoundingClientRect()
    setMenu({
      check,
      x: rect.right - 176,
      y: rect.bottom + 4,
    })
  }

  return (
    <div className="soft-panel overflow-hidden !p-0" data-demo-tour="monitors">
      <div className="flex items-center justify-between border-b border-[var(--cabinet-line)] px-4 py-2.5">
        <span className="text-xs font-semibold text-[var(--cabinet-muted)]">
          {ru.dashboard.uptimePeriod}
        </span>
        <div className="flex rounded-lg bg-[var(--cabinet-hover)] p-0.5">
          {(['24h', '7d', '30d'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={period === p ? 'tab-pill-active' : 'tab-pill-inactive'}
            >
              {periodLabels[p]}
            </button>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[800px] text-left">
          <thead className="border-b border-[var(--cabinet-line)]">
            <tr>
              <th className="table-th w-12 pl-5">{ru.dashboard.table.status}</th>
              <th className="table-th">{ru.dashboard.table.monitor}</th>
              <th className="table-th">{ru.dashboard.table.uptime}</th>
              <th className="table-th">{ru.dashboard.table.response}</th>
              <th className="table-th">{ru.dashboard.table.lastChecked}</th>
              <th className="table-th pr-6 text-right">{ru.common.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--cabinet-line)]">
            {checks.map((c) => (
              <tr key={c.id} className={rowStatusClass(c.status)}>
                <td className="table-td pl-5">
                  <StatusDot status={c.status} pulse={c.status === 'up'} />
                </td>
                <td className="table-td">
                  <div className="flex items-center gap-3">
                    <MonitorTypeIcon type={c.type} />
                    <div className="min-w-0">
                      <Link
                        to={
                          c.type === 'agent' && c.host
                            ? `/servers/${encodeURIComponent(c.host)}`
                            : `/monitors/${c.id}`
                        }
                        className="font-semibold text-[var(--cabinet-ink)] hover:text-[var(--cabinet-accent)]"
                      >
                        {c.name}
                      </Link>
                      <p className="mt-0.5 max-w-[280px] truncate text-xs text-[var(--cabinet-muted)]">
                        {c.url || (c.host ? `${c.host}${c.port ? `:${c.port}` : ''}` : ru.common.dash)}
                      </p>
                      {c.group && (
                        <span className="mt-1 inline-block rounded-md bg-[var(--cabinet-hover)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--cabinet-muted)]">
                          {c.group}
                        </span>
                      )}
                      {c.type === 'agent' && c.notes && (
                        <p className="mt-1 max-w-[280px] truncate text-[11px] text-[var(--cabinet-muted)]">
                          {c.notes}
                        </p>
                      )}
                    </div>
                  </div>
                </td>
                <td className="table-td">
                  <span
                    className={`font-bold tabular-nums ${
                      uptimeForCheck(c, period) >= 99
                        ? 'text-up'
                        : uptimeForCheck(c, period) >= 95
                          ? 'text-degraded'
                          : 'text-down'
                    }`}
                  >
                    {uptimeForCheck(c, period).toFixed(2)}%
                  </span>
                </td>
                <td className="table-td font-mono text-[var(--cabinet-ink)]">
                  {c.last_response_ms != null ? `${c.last_response_ms} ${ru.common.ms}` : ru.common.dash}
                </td>
                <td className="table-td text-[var(--cabinet-muted)]">
                  {formatRelativeTime(c.last_checked_at)}
                </td>
                <td className="table-td pr-6 text-right">
                  <button
                    type="button"
                    onClick={(e) => openMenu(e, c)}
                    className="rounded-lg p-2 text-[var(--cabinet-muted)] hover:bg-[var(--cabinet-hover)] hover:text-[var(--cabinet-ink)]"
                    aria-expanded={menu?.check.id === c.id}
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
            {rackEntries.map((r) => (
              <tr key={r.id} className={rowStatusClass(r.status)}>
                <td className="table-td pl-5">
                  <StatusDot status={r.status} pulse={r.status === 'up'} />
                </td>
                <td className="table-td">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--cabinet-hover)] text-[var(--cabinet-accent)]">
                      <Server className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <Link
                        to={`/racks/${r.rackId}?server=${r.serverId}`}
                        className="font-semibold text-[var(--cabinet-ink)] hover:text-[var(--cabinet-accent)]"
                      >
                        {r.name}
                      </Link>
                      <p className="mt-0.5 max-w-[280px] truncate font-mono text-xs text-[var(--cabinet-muted)]">
                        {r.host}
                      </p>
                      <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-[var(--cabinet-hover)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--cabinet-accent)]">
                        <Server className="h-3 w-3" />
                        {ru.dashboard.rackBadge} · {r.rackName}
                      </span>
                    </div>
                  </div>
                </td>
                <td className="table-td">
                  <span
                    className={`font-bold tabular-nums ${
                      uptimeForRack(r, period) >= 99
                        ? 'text-up'
                        : uptimeForRack(r, period) >= 95
                          ? 'text-degraded'
                          : 'text-down'
                    }`}
                  >
                    {uptimeForRack(r, period).toFixed(2)}%
                  </span>
                </td>
                <td className="table-td font-mono text-[var(--cabinet-ink)]">
                  {r.last_response_ms != null
                    ? `${r.last_response_ms} ${ru.common.ms}`
                    : ru.common.dash}
                </td>
                <td className="table-td text-[var(--cabinet-muted)]">
                  {formatRelativeTime(r.last_checked_at)}
                </td>
                <td className="table-td pr-6 text-right">
                  <Link
                    to={`/racks/${r.rackId}?server=${r.serverId}`}
                    className="btn-ghost inline-flex text-xs font-semibold text-[var(--cabinet-accent)]"
                  >
                    {ru.racks.openRack}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {empty && (
        <p className="py-12 text-center text-sm text-[var(--cabinet-muted)]">{ru.dashboard.noMonitors}</p>
      )}

      {menu &&
        createPortal(
          <>
            <button
              type="button"
              className="fixed inset-0 z-[100]"
              onClick={() => setMenu(null)}
              aria-label={ru.aria.closeMenu}
            />
            <div
              ref={menuRef}
              style={{ top: menu.y, left: menu.x }}
              className="fixed z-[101] w-44 rounded-xl border border-[var(--cabinet-line)] bg-[var(--dropdown-bg)] py-1 shadow-lg"
            >
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-2 text-sm text-[var(--cabinet-ink)] hover:bg-[var(--cabinet-hover)]"
                onClick={() => {
                  onEdit(menu.check)
                  setMenu(null)
                }}
              >
                <Pencil className="h-4 w-4" /> {ru.common.edit}
              </button>
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-2 text-sm text-[var(--cabinet-ink)] hover:bg-[var(--cabinet-hover)]"
                onClick={() => {
                  onPause?.(menu.check)
                  setMenu(null)
                }}
              >
                {menu.check.status === 'paused' ? (
                  <>
                    <Play className="h-4 w-4" /> {ru.dashboard.resume}
                  </>
                ) : (
                  <>
                    <Pause className="h-4 w-4" /> {ru.dashboard.pause}
                  </>
                )}
              </button>
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-2 text-sm text-down hover:bg-red-50 dark:hover:bg-red-950/40"
                onClick={() => {
                  onDelete?.(menu.check)
                  setMenu(null)
                }}
              >
                <Trash2 className="h-4 w-4" /> {ru.common.delete}
              </button>
            </div>
          </>,
          document.body,
        )}
    </div>
  )
}

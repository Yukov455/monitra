import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ArrowLeft, Download, Pause, Pencil, Play, Settings, Zap } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { api, type Check, type CheckStats, type Incident, type UserPlan } from '../lib/api'
import { buildCheckLogs } from '../lib/demoStore'
import { formatDateTime, formatTime, ru } from '../lib/i18n'
import { AddMonitorModal } from '../components/AddMonitorModal'
import { MonitorTypeIcon } from '../components/MonitorTypeIcon'
import { StatusBadge } from '../components/StatusBadge'
import { UptimeBar } from '../components/UptimeBar'
import { DemoCheckIncidentLegend } from '../components/demo/DemoOverviewChart'
import { isDemoApi } from '../lib/demoSession'
import { heartbeatPingUrl } from '../lib/monitorPayload'

type Range = '1h' | '24h' | '7d' | '30d'

const rangeLabels: Record<Range, string> = {
  '1h': '1 ч',
  '24h': '24 ч',
  '7d': '7 сут',
  '30d': '30 сут',
}

export function MonitorDetail() {
  const { id } = useParams<{ id: string }>()
  const { org } = useAuth()
  const demoApi = isDemoApi()
  const [check, setCheck] = useState<Check | null>(null)
  const [stats, setStats] = useState<CheckStats | null>(null)
  const [incidents, setIncidents] = useState<Incident[]>([])
  const [range, setRange] = useState<Range>('24h')
  const [testing, setTesting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [plan, setPlan] = useState<UserPlan | null>(null)
  const [editOpen, setEditOpen] = useState(false)

  const periodForRange: Record<Range, string> = {
    '1h': '1h',
    '24h': '24h',
    '7d': '7d',
    '30d': '30d',
  }

  const load = useCallback(async () => {
    if (!org || !id) return
    const [list, st, inc] = await Promise.all([
      api.checks(org.id),
      api.checkStats(org.id, id),
      api.incidents(org.id),
    ])
    const found = list.find((x) => x.id === id) ?? null
    setCheck(found)
    setStats(st)
    setIncidents(inc.filter((i) => i.check_id === id))
  }, [org, id])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!org) return
    api.plan(org.id).then(setPlan)
  }, [org])

  const logs = check ? buildCheckLogs(check) : []

  const chartData =
    stats?.points.slice(-48).map((p) => ({
      time: formatTime(p.checked_at),
      ms: p.response_ms ?? 0,
      status: p.status,
    })) ?? []

  if (!check) {
    return <p className="text-muted">{ru.monitor.loading}</p>
  }

  if (check.type === 'agent' && check.host) {
    return <Navigate to={`/servers/${encodeURIComponent(check.host)}?tab=telemetry`} replace />
  }

  return (
    <div className="space-y-6">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" />
        {ru.monitor.back}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-line bg-panel p-5 shadow-card">
        <div className="flex items-start gap-4">
          <MonitorTypeIcon type={check.type} />
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-xl font-extrabold text-ink">{check.name}</h1>
              <StatusBadge status={check.status} pulse={check.status === 'up'} />
            </div>
            <p className="mt-1 font-mono text-sm text-muted">
              {check.url ||
                (check.host ? `${check.host}${check.port ? `:${check.port}` : ''}` : ru.common.dash)}
            </p>
            {check.group && (
              <span className="mt-2 inline-block rounded-md bg-[var(--cabinet-hover)] px-2 py-0.5 text-xs font-semibold text-muted">
                {check.group}
              </span>
            )}
            {check.type === 'heartbeat' && check.heartbeat_token && (
              <p className="mt-2 max-w-xl break-all font-mono text-xs text-muted">
                {ru.monitor.heartbeatUrl}: {heartbeatPingUrl(check.heartbeat_token)}
              </p>
            )}
            <p className="mt-2 text-xs text-muted">
              {ru.monitor.every(check.interval_seconds)} · {ru.monitor.lastCheck}{' '}
              {check.last_checked_at ? formatDateTime(check.last_checked_at) : ru.common.dash}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="btn-secondary"
            disabled={testing}
            onClick={async () => {
              if (!org || !id) return
              setTesting(true)
              try {
                const updated = await api.testCheck(org.id, id)
                setCheck(updated)
                const st = await api.checkStats(org.id, id)
                setStats(st)
                const inc = await api.incidents(org.id)
                setIncidents(inc.filter((i) => i.check_id === id))
              } finally {
                setTesting(false)
              }
            }}
          >
            <Zap className="h-4 w-4" />
            {testing ? ru.monitor.testing : ru.monitor.testCheck}
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={async () => {
              if (!org || !check) return
              const nextStatus = check.status === 'paused' ? 'up' : 'paused'
              const updated = await api.updateCheck(org.id, check.id, { status: nextStatus })
              setCheck(updated)
            }}
          >
            {check.status === 'paused' ? (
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
            className="btn-secondary"
            disabled={exporting || !plan?.csv_export}
            title={!plan?.csv_export ? ru.monitor.exportCsvProOnly : undefined}
            onClick={async () => {
              if (!org || !id || !plan?.csv_export) return
              setExporting(true)
              try {
                await api.exportCheckCsv(org.id, id, periodForRange[range])
              } catch (e) {
                window.alert(e instanceof Error ? e.message : ru.monitor.exportCsvProOnly)
              } finally {
                setExporting(false)
              }
            }}
          >
            <Download className="h-4 w-4" />
            {exporting ? ru.monitor.exportCsvExporting : ru.monitor.exportCsv}
          </button>
          <button type="button" className="btn-secondary" onClick={() => setEditOpen(true)}>
            <Pencil className="h-4 w-4" />
            {ru.common.edit}
          </button>
          <button type="button" className="btn-ghost">
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="card p-5">
            <UptimeBar points={stats?.points} label={ru.monitor.uptimeRatio(rangeLabels[range])} />
            {demoApi && id && <DemoCheckIncidentLegend checkId={id} />}
            <div className="mt-4 flex flex-wrap gap-6 text-sm">
              <div>
                <span className="text-muted">24 ч</span>
                <p className="font-extrabold text-ink">
                  {(check.uptime_24h ?? check.uptime_percent).toFixed(3)}%
                </p>
              </div>
              <div>
                <span className="text-muted">7 сут</span>
                <p className="font-extrabold text-ink">
                  {(check.uptime_7d ?? check.uptime_percent).toFixed(3)}%
                </p>
              </div>
              <div>
                <span className="text-muted">30 сут</span>
                <p className="font-extrabold text-ink">
                  {(check.uptime_30d ?? check.uptime_percent).toFixed(3)}%
                </p>
              </div>
              <div>
                <span className="text-muted">{ru.monitor.avgResponse}</span>
                <p className="font-extrabold font-mono text-ink">
                  {stats?.avg_response_ms ?? check.last_response_ms ?? ru.common.dash}
                  {stats?.avg_response_ms != null ? ` ${ru.common.ms}` : ''}
                </p>
              </div>
            </div>
          </div>

          <div className="card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-ink">{ru.monitor.responseChart}</h2>
              <div className="flex rounded-xl bg-[var(--cabinet-hover)] p-0.5">
                {(['1h', '24h', '7d', '30d'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRange(r)}
                    className={range === r ? 'tab-pill-active' : 'tab-pill-inactive'}
                  >
                    {rangeLabels[r]}
                  </button>
                ))}
              </div>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="msGrad" x1="0" y1="0" x2="0" y2="1">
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
                    fill="url(#msGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card overflow-hidden p-0">
            <h2 className="border-b border-line px-5 py-3 text-sm font-bold text-ink">
              {ru.monitor.latestChecks}
            </h2>
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--cabinet-hover)] text-xs font-bold uppercase text-muted">
                <tr>
                  <th className="px-5 py-2">{ru.monitor.table.time}</th>
                  <th className="px-4 py-2">{ru.monitor.table.status}</th>
                  <th className="px-4 py-2">{ru.monitor.table.response}</th>
                  <th className="px-5 py-2">{ru.monitor.table.message}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cabinet-line)]">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-[var(--cabinet-hover)]/50">
                    <td className="px-5 py-2.5 text-muted">
                      {formatTime(log.checked_at)} {ru.common.timezone}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge
                        status={log.status === 'down' ? 'down' : 'up'}
                        compact
                        pulse
                      />
                    </td>
                    <td className="px-4 py-2.5 font-mono">
                      {log.response_ms != null ? `${log.response_ms} ${ru.common.ms}` : ru.common.dash}
                    </td>
                    <td className="px-5 py-2.5 text-muted">{log.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-4">
          <div className="card p-5">
            <h3 className="text-sm font-bold text-ink">{ru.monitor.incidentHistory}</h3>
            <ul className="mt-4 space-y-3">
              {incidents.length === 0 ? (
                <li className="text-sm text-muted">{ru.monitor.noIncidents}</li>
              ) : (
                incidents.map((i) => (
                  <li
                    key={i.id}
                    className="rounded-xl border border-line bg-[var(--cabinet-hover)]/50 p-3 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-bold ${
                          i.status === 'open' ? 'text-down' : 'text-up'
                        }`}
                      >
                        {i.status === 'open' ? ru.status.open : ru.status.resolved}
                      </span>
                      {i.duration_minutes != null && (
                        <span className="text-xs text-muted">
                          {i.duration_minutes} {ru.common.min}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-muted">{i.message}</p>
                    <p className="mt-2 text-xs text-muted">{formatDateTime(i.started_at)}</p>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      </div>

      <AddMonitorModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        initial={check}
        orgId={org?.id}
        onSave={async (data) => {
          if (!org || !check) return
          const updated = await api.updateCheck(org.id, check.id, data)
          setCheck(updated)
          await load()
        }}
      />
    </div>
  )
}

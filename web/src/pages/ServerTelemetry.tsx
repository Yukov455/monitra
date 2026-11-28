import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Activity,
  ArrowLeft,
  Box,
  Cpu,
  FileText,
  HardDrive,
  MemoryStick,
  Network,
  RefreshCw,
  Save,
  Server,
  Layers,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { api, type Check, type LogEntry, type TelemetrySnapshot } from '../lib/api'
import { formatDateTime } from '../lib/i18n'
import { StatusBadge } from '../components/StatusBadge'
import { ProxmoxPanel } from '../components/ProxmoxPanel'

function pctColor(v: number) {
  if (v >= 90) return 'text-rose-600'
  if (v >= 75) return 'text-amber-600'
  return 'text-emerald-600'
}

function MetricCard({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: typeof Cpu
  label: string
  value: string
  sub?: string
}) {
  return (
    <div className="rounded-2xl border border-line bg-panel p-5 shadow-sm">
      <div className="flex items-center gap-2 text-muted">
        <Icon className="h-4 w-4" />
        <span className="text-xs font-semibold uppercase tracking-wide">{label}</span>
      </div>
      <p className="mt-3 text-2xl font-extrabold text-ink">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </div>
  )
}

export function ServerTelemetry() {
  const { host: hostParam } = useParams<{ host: string }>()
  const [params] = useSearchParams()
  const host = decodeURIComponent(hostParam || '')
  const tab = params.get('tab') || 'telemetry'
  const { org } = useAuth()
  const navigate = useNavigate()
  const [snap, setSnap] = useState<TelemetrySnapshot | null>(null)
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [logLoading, setLogLoading] = useState(false)
  const [error, setError] = useState('')
  const [logQ, setLogQ] = useState('')
  const [agentCheck, setAgentCheck] = useState<Check | null>(null)
  const [editGroup, setEditGroup] = useState('')
  const [editNotes, setEditNotes] = useState('')
  const [metaSaving, setMetaSaving] = useState(false)
  const [metaSaved, setMetaSaved] = useState(false)

  const loadCheck = useCallback(async () => {
    if (!org || !host) return
    const checks = await api.checks(org.id)
    const found =
      checks.find((c) => c.type === 'agent' && (c.host === host || c.name === host)) ?? null
    setAgentCheck(found)
    if (found) {
      setEditGroup(found.group || '')
      setEditNotes(found.notes || '')
    }
  }, [org, host])

  const loadTelemetry = useCallback(async () => {
    if (!org || !host) return
    setLoading(true)
    setError('')
    try {
      setSnap(await api.telemetry(org.id, host))
    } catch {
      setSnap(null)
      setError('Агент не отвечает или телеметрия устарела')
    } finally {
      setLoading(false)
    }
  }, [org, host])

  const loadLogs = useCallback(async () => {
    if (!org || !host) return
    setLogLoading(true)
    try {
      setLogs(await api.searchLogs(org.id, { host, q: logQ || undefined, limit: 200 }))
    } finally {
      setLogLoading(false)
    }
  }, [org, host, logQ])

  useEffect(() => {
    loadCheck()
  }, [loadCheck])

  useEffect(() => {
    loadTelemetry()
    const t = setInterval(loadTelemetry, 5000)
    return () => clearInterval(t)
  }, [loadTelemetry])

  useEffect(() => {
    if (tab === 'logs') loadLogs()
  }, [tab, loadLogs])

  const online = !error && snap != null
  const connected = online || agentCheck?.status === 'up'

  async function saveMeta() {
    if (!org || !agentCheck) return
    setMetaSaving(true)
    try {
      const updated = await api.updateCheck(org.id, agentCheck.id, {
        group: editGroup.trim() || null,
        notes: editNotes.trim() || null,
      })
      setAgentCheck(updated)
      setMetaSaved(true)
      window.setTimeout(() => setMetaSaved(false), 2500)
    } finally {
      setMetaSaving(false)
    }
  }
  const ramGb = snap ? (snap.ram_used_bytes / 1e9).toFixed(1) : '—'
  const ramTotal = snap ? (snap.ram_total_bytes / 1e9).toFixed(1) : '—'

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/dashboard"
            className="mb-3 inline-flex items-center gap-2 text-sm text-muted hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" />
            К мониторам
          </Link>
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ink text-[var(--cabinet-bg)]">
              <Server className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-ink">{host}</h1>
              <div className="mt-1 flex items-center gap-2">
                <StatusBadge status={online ? 'up' : 'down'} />
                {snap?.timestamp && (
                  <span className="text-xs text-muted">
                    Обновлено {formatDateTime(snap.timestamp)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
        <button type="button" onClick={loadTelemetry} className="btn-secondary gap-2">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Обновить
        </button>
      </div>

      <div className="flex gap-2 border-b border-line">
        {[
          { id: 'telemetry', label: 'Телеметрия', icon: Activity },
          ...(snap?.proxmox?.enabled
            ? [{ id: 'proxmox', label: 'Proxmox VE', icon: Layers }]
            : []),
          { id: 'logs', label: 'Логи', icon: FileText },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => navigate(`/servers/${encodeURIComponent(host)}?tab=${id}`, { replace: true })}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${
              tab === id
                ? 'border-accent-500 text-accent-700'
                : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'telemetry' && (
        <>
          {connected && agentCheck && (
            <div className="rounded-2xl border border-line bg-panel p-5 shadow-sm">
              <h2 className="text-sm font-bold text-ink">Группа и комментарии</h2>
              <p className="mt-1 text-xs text-muted">
                Доступно после подключения агента. Отображаются на дашборде.
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-ink">Группа</label>
                  <input
                    value={editGroup}
                    onChange={(e) => setEditGroup(e.target.value)}
                    className="input-field"
                    placeholder="prod, infra"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-sm font-medium text-ink">Комментарии</label>
                  <textarea
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="input-field min-h-[88px]"
                    placeholder="Описание сервера, роль, контакты…"
                  />
                </div>
              </div>
              <div className="mt-4 flex items-center gap-3">
                <button
                  type="button"
                  onClick={saveMeta}
                  disabled={metaSaving}
                  className="btn-primary gap-2"
                >
                  <Save className="h-4 w-4" />
                  {metaSaving ? 'Сохранение…' : 'Сохранить'}
                </button>
                {metaSaved && <span className="text-sm text-emerald-600">Сохранено</span>}
              </div>
            </div>
          )}
          {error && !snap && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
              {error}. Установите агент и дождитесь первой отправки (~10 с).
            </div>
          )}
          {snap && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard
                  icon={Cpu}
                  label="CPU"
                  value={`${snap.cpu_usage_percent.toFixed(1)}%`}
                  sub={snap.load_avg?.length ? `Load ${snap.load_avg.map((x) => x.toFixed(2)).join(' / ')}` : undefined}
                />
                <MetricCard
                  icon={MemoryStick}
                  label="RAM"
                  value={`${snap.ram_usage_percent.toFixed(1)}%`}
                  sub={`${ramGb} / ${ramTotal} GB`}
                />
                <MetricCard
                  icon={HardDrive}
                  label="Диск /"
                  value={`${snap.disk_usage_percent.toFixed(1)}%`}
                />
                <MetricCard
                  icon={Network}
                  label="IP-адреса"
                  value={String(snap.ips?.length || 0)}
                  sub={snap.ips?.slice(0, 2).map((i) => i.ip).join(', ')}
                />
              </div>

              {snap.ips?.length > 0 && (
                <section className="card p-6">
                  <h2 className="mb-4 text-sm font-bold text-ink">Сеть</h2>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {snap.ips.map((ip) => (
                      <div
                        key={`${ip.iface}-${ip.ip}`}
                        className="flex items-center justify-between rounded-xl bg-[var(--cabinet-hover)] px-4 py-3"
                      >
                        <span className="font-mono text-sm text-ink">{ip.ip}</span>
                        <span className="text-xs text-muted">{ip.iface}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <div className="grid gap-6 xl:grid-cols-2">
                <section className="card overflow-hidden">
                  <div className="border-b border-line px-6 py-4">
                    <h2 className="text-sm font-bold text-ink">Процессы (топ по CPU)</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[var(--cabinet-hover)] text-xs uppercase text-muted">
                        <tr>
                          <th className="px-6 py-3">PID</th>
                          <th className="px-4 py-3">Имя</th>
                          <th className="px-4 py-3">CPU</th>
                          <th className="px-4 py-3">RAM</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(snap.processes || []).map((p) => (
                          <tr key={p.pid} className="border-t border-line">
                            <td className="px-6 py-2.5 font-mono text-xs">{p.pid}</td>
                            <td className="px-4 py-2.5">{p.name}</td>
                            <td className={`px-4 py-2.5 font-semibold ${pctColor(p.cpu_percent)}`}>
                              {p.cpu_percent.toFixed(1)}%
                            </td>
                            <td className="px-4 py-2.5">{p.mem_percent.toFixed(1)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="card overflow-hidden">
                  <div className="flex items-center gap-2 border-b border-line px-6 py-4">
                    <Box className="h-4 w-4 text-muted" />
                    <h2 className="text-sm font-bold text-ink">Docker контейнеры</h2>
                  </div>
                  {(snap.docker || []).length === 0 ? (
                    <p className="px-6 py-8 text-sm text-muted">Docker не обнаружен или контейнеров нет</p>
                  ) : (
                    <ul className="divide-y divide-[var(--cabinet-line)]">
                      {snap.docker.map((c) => (
                        <li key={c.id} className="px-6 py-4">
                          <p className="font-semibold text-ink">{c.name}</p>
                          <p className="text-xs text-muted">{c.image}</p>
                          <p className="mt-1 text-xs font-medium text-emerald-700">{c.status}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              {(snap.vms || []).length > 0 && (
                <section className="card p-6">
                  <h2 className="mb-4 text-sm font-bold text-ink">Виртуальные машины</h2>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {snap.vms.map((vm) => (
                      <div key={vm.name} className="rounded-xl border border-line px-4 py-3">
                        <p className="font-semibold text-ink">{vm.name}</p>
                        <p className="text-xs text-muted">{vm.state}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </>
      )}

      {tab === 'proxmox' && snap?.proxmox && <ProxmoxPanel proxmox={snap.proxmox} />}


      {tab === 'logs' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <input
              value={logQ}
              onChange={(e) => setLogQ(e.target.value)}
              placeholder="Поиск в логах…"
              className="min-w-[200px] flex-1 rounded-xl border border-line px-3 py-2 text-sm"
            />
            <button type="button" onClick={loadLogs} disabled={logLoading} className="btn-primary">
              {logLoading ? '…' : 'Искать'}
            </button>
          </div>
          <div className="overflow-hidden rounded-2xl border border-line bg-panel">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-[var(--cabinet-hover)]">
                <tr>
                  <th className="table-th pl-6">Время</th>
                  <th className="table-th">Сервис</th>
                  <th className="table-th">Уровень</th>
                  <th className="table-th">Сообщение</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((r, i) => (
                  <tr key={`${r.timestamp}-${i}`} className="border-b border-line">
                    <td className="table-td pl-6 whitespace-nowrap text-xs text-muted">
                      {new Date(r.timestamp).toLocaleString()}
                    </td>
                    <td className="table-td">{r.service}</td>
                    <td className="table-td">{r.level}</td>
                    <td className="table-td font-mono text-xs">{r.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

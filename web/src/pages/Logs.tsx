import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronRight, FileSearch, Server } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { api, type LogEntry, type LogHost } from '../lib/api'
import { PageHeader } from '../components/PageHeader'
import { EmptyState } from '../components/EmptyState'
import { formatDateTime } from '../lib/i18n'

export function Logs() {
  const { org } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const selectedHost = params.get('host') || ''
  const [hosts, setHosts] = useState<LogHost[]>([])
  const [q, setQ] = useState(params.get('q') || '')
  const [level, setLevel] = useState(params.get('level') || '')
  const [rows, setRows] = useState<LogEntry[]>([])
  const [loadingHosts, setLoadingHosts] = useState(true)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!org) return
    setLoadingHosts(true)
    api
      .logHosts(org.id)
      .then(setHosts)
      .finally(() => setLoadingHosts(false))
  }, [org])

  const search = useCallback(async () => {
    if (!org || !selectedHost) return
    setLoading(true)
    try {
      setRows(
        await api.searchLogs(org.id, {
          host: selectedHost,
          q: q || undefined,
          level: level || undefined,
          limit: 200,
        }),
      )
      setParams((p) => {
        p.set('host', selectedHost)
        if (q) p.set('q', q)
        else p.delete('q')
        if (level) p.set('level', level)
        else p.delete('level')
        return p
      })
    } finally {
      setLoading(false)
    }
  }, [org, selectedHost, q, level, setParams])

  useEffect(() => {
    if (selectedHost) search()
  }, [selectedHost, org, search])

  if (!selectedHost) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Логи серверов"
          description="Выберите сервер с установленным агентом. В Community доступен поиск за 30 дней."
        />
        {loadingHosts ? (
          <p className="text-sm text-muted">Загрузка…</p>
        ) : hosts.length === 0 ? (
          <EmptyState
            icon={Server}
            title="Нет серверов с логами"
            description="Добавьте агент на /monitors/new и установите скрипт на сервер"
            action={
              <Link to="/monitors/new" className="btn-primary mt-4 inline-flex">
                Добавить агент
              </Link>
            }
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {hosts.map((h) => (
              <button
                key={h.host}
                type="button"
                onClick={() => navigate(`/logs?host=${encodeURIComponent(h.host)}`)}
                className="group flex items-center gap-4 rounded-2xl border border-line bg-panel p-5 text-left shadow-sm transition hover:border-accent-300 hover:shadow-md"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-ink text-[var(--cabinet-bg)]">
                  <Server className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-ink">{h.host}</p>
                  <p className="text-xs text-muted">
                    {h.log_count.toLocaleString()} записей
                    {h.last_log_at ? ` · ${formatDateTime(h.last_log_at)}` : ''}
                  </p>
                </div>
                <ChevronRight className="h-5 w-5 text-muted group-hover:text-accent-600" />
              </button>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Логи · ${selectedHost}`}
        description="Поиск по логам агента за последние 30 дней"
        actions={
          <Link to="/logs" className="btn-secondary text-sm">
            Все серверы
          </Link>
        }
      />
      <div className="flex flex-wrap gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Поиск по сообщению…"
          className="min-w-[240px] flex-1 rounded-xl border border-line px-3 py-2 text-sm"
        />
        <select
          value={level}
          onChange={(e) => setLevel(e.target.value)}
          className="rounded-xl border border-line px-3 py-2 text-sm"
        >
          <option value="">Все уровни</option>
          <option value="error">error</option>
          <option value="warn">warn</option>
          <option value="info">info</option>
          <option value="debug">debug</option>
        </select>
        <button
          type="button"
          onClick={search}
          disabled={loading}
          className="rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-white"
        >
          {loading ? '…' : 'Искать'}
        </button>
        <Link
          to={`/servers/${encodeURIComponent(selectedHost)}?tab=logs`}
          className="btn-secondary text-sm"
        >
          Телеметрия сервера
        </Link>
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={FileSearch} title="Нет записей" description="Измените фильтры или дождитесь логов от агента" />
      ) : (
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
              {rows.map((r, i) => (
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
      )}
    </div>
  )
}

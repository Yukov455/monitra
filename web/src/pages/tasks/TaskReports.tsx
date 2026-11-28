import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { api, type TaskStats } from '../../lib/api'
import { PageHeader } from '../../components/PageHeader'

export function TaskReports() {
  const { org } = useAuth()
  const [stats, setStats] = useState<TaskStats | null>(null)
  const [period, setPeriod] = useState<'week' | 'month'>('week')

  useEffect(() => {
    if (!org) return
    api.taskStats(org.id, period).then(setStats)
  }, [org, period])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Отчёты по задачам"
        description="SLA, приоритеты, экспорт"
        actions={
          <div className="flex gap-2">
            <Link to="/tasks" className="rounded-xl border border-line px-4 py-2 text-sm font-semibold">
              ← Дела
            </Link>
            {org && (
              <>
                <a
                  href={`/api/v1/orgs/${org.id}/tasks/export.csv`}
                  className="rounded-xl border border-line px-4 py-2 text-sm font-semibold"
                >
                  CSV
                </a>
                <a
                  href={`/api/v1/orgs/${org.id}/tasks/export.pdf`}
                  className="rounded-xl border border-line px-4 py-2 text-sm font-semibold"
                >
                  PDF
                </a>
              </>
            )}
          </div>
        }
      />
      <div className="flex gap-2">
        {(['week', 'month'] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ${
              period === p ? 'bg-ink text-[var(--cabinet-bg)]' : 'border border-line'
            }`}
          >
            {p === 'week' ? 'Неделя' : 'Месяц'}
          </button>
        ))}
      </div>
      {stats && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border bg-panel p-4">
            <p className="text-xs text-muted">Всего задач</p>
            <p className="text-2xl font-bold">{stats.total}</p>
          </div>
          <div className="rounded-2xl border bg-panel p-4">
            <p className="text-xs text-muted">Ср. реакция (мс)</p>
            <p className="text-2xl font-bold">{stats.avg_reaction_ms ?? '—'}</p>
          </div>
          <div className="rounded-2xl border bg-panel p-4">
            <p className="text-xs text-muted">Ср. решение (мс)</p>
            <p className="text-2xl font-bold">{stats.avg_resolution_ms ?? '—'}</p>
          </div>
          <div className="rounded-2xl border bg-panel p-4 sm:col-span-3">
            <p className="mb-2 text-sm font-bold">По приоритетам</p>
            <ul className="text-sm text-ink">
              {Object.entries(stats.by_priority).map(([k, v]) => (
                <li key={k}>
                  {k}: {v}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}

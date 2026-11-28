import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { api, type Incident } from '../lib/api'
import { formatDateTime, metricLabelRu, ru } from '../lib/i18n'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'

const filterLabels = {
  all: ru.incidents.filter.all,
  open: ru.incidents.filter.open,
  resolved: ru.incidents.filter.resolved,
}

function isOpenIncident(incident: Incident) {
  return incident.status === 'open' || incident.status === 'acknowledged'
}

function incidentStatusClass(incident: Incident): string {
  if (incident.status === 'resolved') {
    return 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/25'
  }
  if (incident.status === 'acknowledged') {
    return 'bg-sky-500/10 text-sky-700 ring-sky-500/25'
  }
  if (incident.kind === 'predictive') {
    return 'bg-amber-500/10 text-amber-800 ring-amber-500/25'
  }
  return 'bg-red-500/10 text-red-700 ring-red-500/25'
}

function incidentStatusLabel(incident: Incident): string {
  if (incident.status === 'resolved') return ru.incidents.status.resolved
  if (incident.status === 'acknowledged') return ru.incidents.status.acknowledged
  if (incident.kind === 'predictive') return ru.incidents.status.predictive
  return ru.incidents.status.down
}

export function Incidents() {
  const { org } = useAuth()
  const [incidents, setIncidents] = useState<Incident[]>([])
  const [filter, setFilter] = useState<'all' | 'open' | 'resolved'>('all')
  const [closingId, setClosingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!org) return
    setIncidents(await api.incidents(org.id))
  }, [org])

  useEffect(() => {
    load()
  }, [load])

  async function handleResolve(incident: Incident) {
    if (!org || !isOpenIncident(incident)) return
    setClosingId(incident.id)
    try {
      await api.resolveIncident(org.id, incident.id)
      await load()
    } finally {
      setClosingId(null)
    }
  }

  const filtered = incidents.filter((i) => {
    if (filter === 'open') return isOpenIncident(i)
    if (filter === 'resolved') return i.status === 'resolved'
    return true
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title={ru.incidents.title}
        description={ru.incidents.description}
        actions={
          <div className="flex rounded-xl border border-line bg-panel p-0.5">
            {(['all', 'open', 'resolved'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                  filter === f ? 'bg-ink text-[var(--cabinet-bg)]' : 'text-muted hover:bg-[var(--cabinet-hover)]'
                }`}
              >
                {filterLabels[f]}
              </button>
            ))}
          </div>
        }
      />

      {filtered.length === 0 ? (
        <EmptyState
          icon={AlertCircle}
          title={ru.incidents.emptyTitle}
          description={ru.incidents.emptyDesc}
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-panel shadow-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-[var(--cabinet-hover)]">
              <tr>
                <th className="table-th pl-6">{ru.incidents.table.monitor}</th>
                <th className="table-th">{ru.incidents.table.status}</th>
                <th className="table-th">{ru.incidents.table.started}</th>
                <th className="table-th">{ru.incidents.table.duration}</th>
                <th className="table-th">{ru.incidents.table.message}</th>
                <th className="table-th pr-6 text-right">{ru.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cabinet-line)]">
              {filtered.map((i) => (
                <tr key={i.id} className="hover:bg-[var(--cabinet-hover)]">
                  <td className="table-td pl-6">
                    <Link
                      to={`/monitors/${i.check_id}`}
                      className="font-bold text-ink hover:text-accent-600"
                    >
                      {i.check_name || i.check_id}
                    </Link>
                    {i.kind === 'predictive' && (
                      <span className="ml-2 inline-flex rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                        {ru.incidents.predictiveBadge}
                      </span>
                    )}
                  </td>
                  <td className="table-td">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${incidentStatusClass(i)}`}
                    >
                      {incidentStatusLabel(i)}
                    </span>
                  </td>
                  <td className="table-td text-muted">{formatDateTime(i.started_at)}</td>
                  <td className="table-td font-mono text-muted">
                    {i.duration_minutes != null
                      ? `${i.duration_minutes} ${ru.common.min}`
                      : ru.common.dash}
                  </td>
                  <td className="table-td text-muted">
                    {i.message}
                    {i.forecast_exhaust_at && (
                      <span className="mt-1 block text-xs text-amber-700">
                        {ru.incidents.exhaustBy}
                        {formatDateTime(i.forecast_exhaust_at)}
                        {i.metric && (
                          <span className="text-amber-600/80">
                            {' '}
                            ({metricLabelRu(i.metric)})
                          </span>
                        )}
                      </span>
                    )}
                  </td>
                  <td className="table-td pr-6 text-right">
                    <Link
                      to={`/incidents/${i.id}`}
                      className="mr-2 text-xs font-semibold text-accent-600 hover:underline"
                    >
                      {ru.incidents.rcaLink}
                    </Link>
                    {isOpenIncident(i) && (
                      <button
                        type="button"
                        onClick={() => handleResolve(i)}
                        disabled={closingId === i.id}
                        className="btn-secondary text-xs disabled:opacity-50"
                      >
                        {closingId === i.id ? ru.incidents.closing : ru.incidents.close}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

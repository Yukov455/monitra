import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { useAuth } from '../context/AuthContext'
import { api, type Incident } from '../lib/api'
import { formatDateTime, metricLabelRu, ru } from '../lib/i18n'

export function IncidentDetail() {
  const { id } = useParams<{ id: string }>()
  const { org } = useAuth()
  const [incident, setIncident] = useState<Incident | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!org || !id) return
    setError('')
    api
      .incident(org.id, id)
      .then(setIncident)
      .catch((e) => {
        setError(e instanceof Error ? e.message : ru.incidents.detail.loadError)
      })
  }, [org, id])

  if (!org || !id) return null

  const title = incident?.check_name ?? ru.incidents.detail.title

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={incident ? formatDateTime(incident.started_at) : `ID: ${id}`}
        actions={
          <Link to="/incidents" className="btn-secondary">
            ← {ru.nav.incidents}
          </Link>
        }
      />
      {error && <p className="text-sm text-down">{error}</p>}

      {incident && (
        <div className="card space-y-4 p-5 text-sm">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold uppercase text-muted">{ru.incidents.table.status}</dt>
              <dd className="mt-1 font-medium text-ink">
                {incident.status === 'resolved'
                  ? ru.incidents.status.resolved
                  : incident.kind === 'predictive'
                    ? ru.incidents.status.predictive
                    : ru.incidents.status.open}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase text-muted">{ru.incidents.detail.kind}</dt>
              <dd className="mt-1 font-medium text-ink">
                {incident.kind === 'predictive'
                  ? ru.incidents.detail.kindPredictive
                  : ru.incidents.detail.kindReactive}
              </dd>
            </div>
            {incident.host && (
              <div>
                <dt className="text-xs font-semibold uppercase text-muted">{ru.incidents.detail.host}</dt>
                <dd className="mt-1 font-mono text-ink">{incident.host}</dd>
              </div>
            )}
            {incident.metric && (
              <div>
                <dt className="text-xs font-semibold uppercase text-muted">{ru.incidents.detail.metric}</dt>
                <dd className="mt-1 text-ink">{metricLabelRu(incident.metric)}</dd>
              </div>
            )}
            <div className="sm:col-span-2">
              <dt className="text-xs font-semibold uppercase text-muted">{ru.incidents.table.message}</dt>
              <dd className="mt-1 text-ink">{incident.message ?? ru.common.dash}</dd>
            </div>
            {incident.forecast_exhaust_at && (
              <div>
                <dt className="text-xs font-semibold uppercase text-muted">{ru.incidents.detail.exhaustAt}</dt>
                <dd className="mt-1 text-amber-800">{formatDateTime(incident.forecast_exhaust_at)}</dd>
              </div>
            )}
          </dl>
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <Link to={`/monitors/${incident.check_id}`} className="btn-secondary text-xs">
              {ru.incidents.detail.openMonitor}
            </Link>
          </div>
        </div>
      )}

    </div>
  )
}

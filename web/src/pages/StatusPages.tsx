import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, Globe, Plus, Settings } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { api, type StatusPageConfig } from '../lib/api'
import { ru } from '../lib/i18n'
import { PageHeader } from '../components/PageHeader'

export function StatusPages() {
  const { org } = useAuth()
  const [pages, setPages] = useState<StatusPageConfig[]>([])
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!org) return
    try {
      setError(null)
      setPages(await api.statusPages(org.id))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить статус-страницы')
      setPages([])
    }
  }, [org])

  useEffect(() => {
    load()
  }, [load])

  async function togglePublished(page: StatusPageConfig) {
    if (!org) return
    await api.updateStatusPage(org.id, page.id, { published: !page.published })
    await load()
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={ru.statusPages.title}
        description={ru.statusPages.description}
        actions={
          <Link to="/status-pages/new" className="btn-primary">
            <Plus className="h-4 w-4" />
            {ru.statusPages.create}
          </Link>
        }
      />

      {error && (
        <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-down">{error}</p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {pages.map((p) => (
          <div key={p.id} className="card-interactive p-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-500/10">
                  <Globe className="h-5 w-5 text-accent-600" />
                </span>
                <div>
                  <h3 className="font-bold text-ink">{p.name}</h3>
                  <p className="text-sm text-muted">
                    /status/{p.slug} · {ru.statusPages.monitors(p.monitor_count)}
                  </p>
                </div>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                  p.published ? 'bg-emerald-500/10 text-up' : 'bg-[var(--cabinet-hover)] text-muted'
                }`}
              >
                {p.published ? ru.status.published : ru.status.draft}
              </span>
            </div>
            {p.custom_domain && (
              <p className="mt-3 text-xs text-muted">
                {ru.statusPages.customDomain(p.custom_domain)}
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                to={`/status/${p.slug}`}
                className="btn-secondary flex-1 text-center"
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink className="h-4 w-4" />
                {ru.statusPages.view}
              </Link>
              <Link
                to={`/status-pages/${p.id}/edit`}
                className="btn-secondary flex-1 text-center"
              >
                <Settings className="h-4 w-4" />
                {ru.statusPages.edit}
              </Link>
              <button
                type="button"
                className="btn-secondary flex-1"
                onClick={() => togglePublished(p)}
              >
                {p.published ? ru.status.draft : ru.status.published}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

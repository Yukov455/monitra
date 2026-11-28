import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Activity } from 'lucide-react'
import { api, demoOrg, type StatusComponentPublic, type StatusPagePublic } from '../lib/api'
import { ru } from '../lib/i18n'
import { StatusBadge } from '../components/StatusBadge'
import { ThemeToggle } from '../components/ThemeToggle'
import { UptimeBar } from '../components/UptimeBar'

const linkTypeLabel: Record<string, string> = {
  check: 'Проверка',
  rack_server: 'Сервер',
  manual: 'Вручную',
}

export function StatusPublic() {
  const { slug } = useParams<{ slug: string }>()
  const [page, setPage] = useState<StatusPagePublic | null>(null)
  const pageSlug = slug || 'demo'

  useEffect(() => {
    api
      .statusPagePublic(pageSlug, demoOrg.id)
      .then(setPage)
      .catch(() =>
        setPage({
          slug: pageSlug,
          title: ru.statusPublic.demoTitle,
          description: ru.statusPublic.demoDesc,
          components: [],
        }),
      )
  }, [pageSlug])

  if (!page) {
    return <div className="p-12 text-center text-muted">{ru.common.loading}</div>
  }

  const components = page.components
  const allUp = components.length > 0 && components.every((c) => c.status === 'up')
  const anyDown = components.some((c) => c.status === 'down')

  const byGroup = components.reduce<Record<string, StatusComponentPublic[]>>((acc, c) => {
    const g = c.group || 'Сервисы'
    if (!acc[g]) acc[g] = []
    acc[g].push(c)
    return acc
  }, {})

  return (
    <div className="min-h-screen aurora-bg">
      <header className="border-b border-line bg-panel/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-6 py-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-gradient shadow-glow">
              <Activity className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-ink">{page.title}</h1>
              {page.description && <p className="text-sm text-muted">{page.description}</p>}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link to="/" className="text-sm font-medium text-muted hover:text-accent-600">
              {ru.brand.poweredBy}
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-6 py-10">
        <div
          className={`mb-8 rounded-2xl border px-6 py-5 text-center ${
            components.length === 0
              ? 'border-line bg-[var(--cabinet-hover)]'
              : allUp
                ? 'border-emerald-200/80 bg-emerald-50/80'
                : anyDown
                  ? 'border-red-200/80 bg-red-50/80'
                  : 'border-amber-200/80 bg-amber-50/80'
          }`}
        >
          <p
            className={`text-lg font-extrabold ${
              components.length === 0
                ? 'text-muted'
                : allUp
                  ? 'text-up'
                  : anyDown
                    ? 'text-down'
                    : 'text-degraded'
            }`}
          >
            {components.length === 0
              ? ru.statusPages.noComponents
              : allUp
                ? ru.statusPublic.allOperational
                : anyDown
                  ? ru.statusPublic.someDown
                  : ru.statusPublic.partialDegradation}
          </p>
        </div>
        {Object.entries(byGroup).map(([group, items]) => (
          <section key={group} className="mb-8">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">
              {group}
            </h2>
            <ul className="space-y-4">
              {items.map((c) => (
                <li
                  key={c.id}
                  className={`card overflow-hidden ${
                    c.status === 'up'
                      ? 'border-l-4 border-l-up'
                      : c.status === 'down'
                        ? 'border-l-4 border-l-down'
                        : 'border-l-4 border-l-degraded'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4 px-5 py-4">
                    <div>
                      <span className="font-bold text-ink">{c.name}</span>
                      {c.description && (
                        <p className="mt-0.5 text-sm text-muted">{c.description}</p>
                      )}
                      <p className="mt-0.5 text-xs text-muted">
                        {ru.statusPublic.monitorType(linkTypeLabel[c.link_type] ?? c.link_type)}
                      </p>
                    </div>
                    <StatusBadge status={c.status} pulse={c.status === 'up'} />
                  </div>
                  {c.show_metrics && c.uptime_percent != null && (
                    <>
                      <div className="px-5 pb-4">
                        <UptimeBar segments={30} />
                      </div>
                      <p className="px-5 pb-4 text-right text-xs text-muted">
                        {ru.statusPublic.uptime30d(Number(c.uptime_percent.toFixed(2)))}
                        {c.last_response_ms != null &&
                          ` · ${c.last_response_ms} ms`}
                      </p>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
    </div>
  )
}

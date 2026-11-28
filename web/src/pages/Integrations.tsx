import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ExternalLink, Plug } from 'lucide-react'
import { api, type Integration } from '../lib/api'
import { ru } from '../lib/i18n'
import { PageHeader } from '../components/PageHeader'

export function Integrations() {
  const [items, setItems] = useState<Integration[]>([])
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setError(null)
      setItems(await api.integrations())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить интеграции')
      setItems([])
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const categories = [...new Set(items.map((i) => i.category))]

  return (
    <div className="space-y-6">
      <PageHeader title={ru.integrations.title} description={ru.integrations.description} />

      <p className="rounded-xl border border-line bg-[var(--cabinet-hover)] px-4 py-3 text-sm text-muted">
        {ru.integrations.honestNote}{' '}
        <Link to="/alert-contacts" className="font-semibold text-accent-700 hover:underline">
          {ru.nav.alertContacts}
        </Link>
        .
      </p>

      {error && (
        <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-down">{error}</p>
      )}

      {categories.map((cat) => (
        <section key={cat}>
          <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted">
            {ru.integrations.categories[cat] ?? cat}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items
              .filter((i) => i.category === cat)
              .map((item) => {
                const isReal = item.available === true
                return (
                  <div key={item.id} className="card-interactive flex flex-col p-5">
                    <div className="flex items-start justify-between">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--cabinet-hover)]">
                        <Plug className="h-5 w-5 text-muted" />
                      </div>
                      {isReal ? (
                        <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-bold text-up">
                          <Check className="h-3 w-3" />
                          {ru.integrations.available}
                        </span>
                      ) : (
                        <span className="rounded-full bg-[var(--cabinet-hover)] px-2 py-0.5 text-xs font-bold text-muted">
                          {ru.integrations.unavailable}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-4 font-bold text-ink">{item.name}</h3>
                    <p className="mt-1 flex-1 text-sm text-muted">{item.description}</p>
                    {isReal ? (
                      <Link
                        to={item.configure_path || '/alert-contacts'}
                        className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-gradient py-2 text-sm font-bold text-white hover:brightness-110"
                      >
                        {ru.integrations.configure}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="mt-4 w-full cursor-not-allowed rounded-xl border border-line py-2 text-sm font-bold text-muted"
                      >
                        {ru.integrations.notAvailable}
                      </button>
                    )}
                  </div>
                )
              })}
          </div>
        </section>
      ))}
    </div>
  )
}

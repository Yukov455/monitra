import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { api, type AgentInstallBundle } from '../lib/api'
import { AgentInstallPanel } from '../components/AgentInstallPanel'

export function AgentInstall() {
  const { installKey = '' } = useParams<{ installKey: string }>()
  const { org } = useAuth()
  const [bundle, setBundle] = useState<AgentInstallBundle | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!org || !installKey) return
    setLoading(true)
    api
      .agentInstallBundle(org.id, installKey)
      .then(setBundle)
      .catch((e: Error) => setError(e.message || 'Ссылка недоступна'))
      .finally(() => setLoading(false))
  }, [org, installKey])

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-muted">Загрузка…</div>
    )
  }

  if (error || !bundle) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Link to="/dashboard" className="inline-flex items-center gap-2 text-sm text-muted">
          <ArrowLeft className="h-4 w-4" />
          На дашборд
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-900">
          {error || 'Ссылка установки не найдена или истекла.'}
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link to="/dashboard" className="mb-3 inline-flex items-center gap-2 text-sm text-muted">
          <ArrowLeft className="h-4 w-4" />
          На дашборд
        </Link>
        <h1 className="text-xl font-extrabold text-ink">Установка агента</h1>
        <p className="mt-1 text-sm text-muted">
          Hostname сервера определится автоматически при установке.
        </p>
      </div>
      <AgentInstallPanel
        token={bundle.token}
        tokenId={bundle.token_id}
        orgId={org?.id}
        hostLabel={bundle.hostname}
        installUrl={bundle.install_url}
        installCommand={bundle.install_command}
        serverUrl={bundle.server_url}
      />
      {bundle.hostname && (
        <div className="flex justify-end">
          <Link to={`/servers/${encodeURIComponent(bundle.hostname)}`} className="btn-primary">
            Открыть телеметрию
          </Link>
        </div>
      )}
    </div>
  )
}

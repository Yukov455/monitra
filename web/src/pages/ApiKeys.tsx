import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, Copy, KeyRound, Plus, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { api, type ApiKey, type ApiKeyCreated } from '../lib/api'
import { ru } from '../lib/i18n'
import { PageHeader } from '../components/PageHeader'
import { ApiKeyModal, ApiKeySecretModal } from '../components/ApiKeyModal'

function formatDate(iso: string | null): string {
  if (!iso) return ru.common.dash
  return new Date(iso).toLocaleString('ru-RU', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function ApiKeys() {
  const { org } = useAuth()
  const [keys, setKeys] = useState<ApiKey[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [newSecret, setNewSecret] = useState<ApiKeyCreated | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [secretOpen, setSecretOpen] = useState(false)

  const load = useCallback(async () => {
    if (!org) return
    setLoading(true)
    setError(null)
    try {
      setKeys(await api.apiKeys(org.id))
    } catch (e) {
      setError(e instanceof Error ? e.message : ru.apiKeys.loadError)
    } finally {
      setLoading(false)
    }
  }, [org])

  useEffect(() => {
    load()
  }, [load])

  function handleCreated(created: ApiKeyCreated) {
    setNewSecret(created)
    setSecretOpen(true)
    void load()
  }

  async function handleRevoke(key: ApiKey) {
    if (!org) return
    if (key.revoked_at) return
    if (!window.confirm(ru.apiKeys.revokeConfirm(key.name))) return
    try {
      await api.revokeApiKey(org.id, key.id)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : ru.apiKeys.revokeError)
    }
  }

  async function copySecret(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      window.alert(ru.apiKeys.copied)
    } catch {
      window.alert(`${ru.apiKeys.copyManual}\n\n${text}`)
    }
  }

  const active = keys.filter((k) => !k.revoked_at)

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/account" className="btn-ghost rounded-xl p-2">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <PageHeader
          title={ru.apiKeys.title}
          description={ru.apiKeys.description}
          actions={
            <button
              type="button"
              className="btn-primary"
              onClick={() => setCreateOpen(true)}
              disabled={!org}
            >
              <Plus className="h-4 w-4" />
              {ru.apiKeys.create}
            </button>
          }
        />
      </div>

      {error && (
        <p className="rounded-xl bg-down/10 px-4 py-3 text-sm font-medium text-down">{error}</p>
      )}

      {newSecret && !secretOpen && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-amber-900">
            <KeyRound className="h-4 w-4" />
            {ru.apiKeys.secretOnce}
          </h3>
          <p className="mt-2 text-sm text-amber-800">{ru.apiKeys.secretWarning}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <code className="flex-1 break-all rounded-xl bg-panel px-4 py-3 font-mono text-sm text-ink ring-1 ring-amber-200">
              {newSecret.key}
            </code>
            <button
              type="button"
              className="btn-secondary shrink-0"
              onClick={() => copySecret(newSecret.key)}
            >
              <Copy className="h-4 w-4" />
              {ru.apiKeys.copy}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setNewSecret(null)}>
              {ru.common.cancel}
            </button>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-line bg-panel shadow-card">
        {loading ? (
          <p className="p-6 text-sm text-muted">{ru.common.loading}</p>
        ) : active.length === 0 && keys.length === 0 ? (
          <p className="p-6 text-sm text-muted">{ru.apiKeys.empty}</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-[var(--cabinet-hover)]">
              <tr>
                <th className="table-th pl-6">{ru.apiKeys.table.name}</th>
                <th className="table-th">{ru.apiKeys.table.prefix}</th>
                <th className="table-th">{ru.apiKeys.table.created}</th>
                <th className="table-th">{ru.apiKeys.table.lastUsed}</th>
                <th className="table-th pr-6 text-right">{ru.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cabinet-line)]">
              {keys.map((k) => (
                <tr
                  key={k.id}
                  className={k.revoked_at ? 'opacity-50' : 'hover:bg-[var(--cabinet-hover)]'}
                >
                  <td className="table-td pl-6 font-bold text-ink">{k.name}</td>
                  <td className="table-td font-mono text-xs text-muted">
                    {k.key_prefix}…
                  </td>
                  <td className="table-td text-muted">{formatDate(k.created_at)}</td>
                  <td className="table-td text-muted">{formatDate(k.last_used_at)}</td>
                  <td className="table-td pr-6 text-right">
                    {k.revoked_at ? (
                      <span className="text-xs font-bold text-muted">
                        {ru.apiKeys.revoked}
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="btn-ghost rounded-lg p-2 text-down hover:bg-down/10"
                        onClick={() => handleRevoke(k)}
                        title={ru.apiKeys.revoke}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {org && (
        <ApiKeyModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          orgId={org.id}
          onCreated={handleCreated}
        />
      )}
      <ApiKeySecretModal
        open={secretOpen}
        secret={newSecret}
        onClose={() => {
          setSecretOpen(false)
        }}
      />
    </div>
  )
}

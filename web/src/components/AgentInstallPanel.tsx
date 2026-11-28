import { Check, Copy, Download, Info, Lock, Server, Terminal } from 'lucide-react'
import { useState } from 'react'
import { api } from '../lib/api'
import { ru } from '../lib/i18n'

const APP_URL = import.meta.env.VITE_APP_URL || window.location.origin

interface Props {
  token?: string
  tokenId?: string
  orgId?: string
  hostLabel?: string | null
  installUrl?: string | null
  installCommand?: string | null
  serverUrl?: string
}

export function AgentInstallPanel({
  token,
  tokenId,
  orgId,
  hostLabel,
  installUrl,
  installCommand,
  serverUrl = APP_URL,
}: Props) {
  const [copied, setCopied] = useState<'token' | 'cmd' | 'link' | 'mtls' | null>(null)
  const [mtlsLoading, setMtlsLoading] = useState(false)
  const [mtlsError, setMtlsError] = useState('')
  const [mtlsBundle, setMtlsBundle] = useState<{
    cert_pem: string
    key_pem: string
    ca_cert_pem?: string | null
  } | null>(null)
  const baseUrl = serverUrl.replace(/\/$/, '')

  const oneLiner =
    installCommand ||
    (token
      ? `curl -fsSL "${baseUrl}/i/KEY" | sudo bash`
      : '')

  const fullScript = token
    ? installCommand || `curl -fsSL "${baseUrl}/i/KEY" | sudo bash`
    : oneLiner

  async function copy(text: string, kind: 'token' | 'cmd' | 'link' | 'mtls') {
    await navigator.clipboard.writeText(text)
    setCopied(kind)
    setTimeout(() => setCopied(null), 2000)
  }

  async function issueMtls() {
    if (!orgId || !tokenId) return
    setMtlsLoading(true)
    setMtlsError('')
    try {
      const bundle = await api.issueAgentMtls(orgId, tokenId)
      setMtlsBundle(bundle)
    } catch (e) {
      setMtlsError(e instanceof Error ? e.message : 'Не удалось выпустить сертификат')
    } finally {
      setMtlsLoading(false)
    }
  }

  function downloadMtls() {
    if (!mtlsBundle) return
    const blob = new Blob(
      [
        `# Сохраните как /etc/monitra/agent.crt, agent.key, ca.crt\n`,
        mtlsBundle.cert_pem,
        mtlsBundle.key_pem,
        mtlsBundle.ca_cert_pem || '',
      ],
      { type: 'text/plain' },
    )
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `monitra-mtls-${hostLabel || 'agent'}.pem`
    a.click()
    URL.revokeObjectURL(url)
  }

  const mtlsYaml = mtlsBundle
    ? `# Добавьте в /etc/monitra/agent.yml:
tls_cert: /etc/monitra/agent.crt
tls_key: /etc/monitra/agent.key
tls_ca: /etc/monitra/ca.crt`
    : ''

  return (
    <div className="space-y-4 rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 to-white p-6">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-lg shadow-emerald-600/20">
          <Server className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-base font-bold text-ink">Plug & Play — одна команда</h3>
          <p className="mt-1 text-sm text-muted">
            Скопируйте строку, вставьте в SSH на сервере и нажмите Enter. Скрипт сам установит
            агент, systemd-службу и опционально ipmitool для чтения сенсоров (только наблюдение,
            без управления BMC), проверит связь с Monitra и запустит мониторинг. Подходит для
            Ubuntu, Debian, Proxmox VE и RHEL-подобных систем.
          </p>
        </div>
      </div>

      <details className="rounded-xl border border-line bg-white/80 p-4">
        <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink">
          <Info className="h-4 w-4 text-muted" />
          {ru.agentInstall.capabilitiesTitle}
        </summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-muted">
              {ru.agentInstall.capabilitiesTitle}
            </p>
            <ul className="mt-2 space-y-1.5 text-sm text-ink">
              {ru.agentInstall.capabilities.map((item) => (
                <li key={item} className="flex gap-2">
                  <span className="text-emerald-600">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-muted">
              {ru.agentInstall.limitationsTitle}
            </p>
            <ul className="mt-2 space-y-1.5 text-sm text-muted">
              {ru.agentInstall.limitations.map((item) => (
                <li key={item} className="flex gap-2">
                  <span className="text-amber-600">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </details>

      <div>
        <label className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
          <Terminal className="h-3.5 w-3.5" />
          Команда для SSH (вставить на сервере)
        </label>
        <pre className="max-h-32 overflow-auto rounded-xl bg-ink p-4 text-xs leading-relaxed text-emerald-100">
          {oneLiner}
        </pre>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => copy(oneLiner, 'cmd')}
            className="btn-primary gap-2"
            disabled={!oneLiner}
          >
            {copied === 'cmd' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied === 'cmd' ? 'Скопировано' : 'Копировать команду'}
          </button>
          {installUrl && (
            <button type="button" onClick={() => copy(installUrl, 'link')} className="btn-secondary gap-2">
              {copied === 'link' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              Ссылка в кабинете
            </button>
          )}
        </div>
      </div>

      {token && orgId && tokenId && (
        <div className="rounded-xl border border-line bg-white/80 p-4">
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-5 w-5 text-ink" />
            <div className="min-w-0 flex-1">
              <h4 className="text-sm font-bold text-ink">mTLS для канала ingest</h4>
              <p className="mt-1 text-xs text-muted">
                Выпустите клиентский сертификат внутреннего CA Monitra для взаимной аутентификации агента.
              </p>
              {mtlsError && (
                <p className="mt-2 text-xs text-rose-600">{mtlsError}</p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={issueMtls}
                  disabled={mtlsLoading}
                  className="btn-secondary gap-2"
                >
                  <Lock className="h-4 w-4" />
                  {mtlsLoading ? 'Выпуск…' : mtlsBundle ? 'Перевыпустить сертификат' : 'Выпустить mTLS-сертификат'}
                </button>
                {mtlsBundle && (
                  <>
                    <button type="button" onClick={downloadMtls} className="btn-secondary gap-2">
                      <Download className="h-4 w-4" />
                      Скачать PEM
                    </button>
                    <button
                      type="button"
                      onClick={() => copy(mtlsYaml, 'mtls')}
                      className="btn-secondary gap-2"
                    >
                      {copied === 'mtls' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      Конфиг YAML
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {token && (
        <details className="rounded-xl border border-line bg-white/60 p-4">
          <summary className="cursor-pointer text-sm font-semibold text-ink">
            Расширенный скрипт и токен
          </summary>
          <div className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-muted">
                Токен (один раз)
              </label>
              <div className="flex gap-2">
                <input readOnly value={token} className="input-field flex-1 font-mono text-xs" />
                <button type="button" onClick={() => copy(token, 'token')} className="btn-secondary shrink-0">
                  {copied === 'token' ? 'OK' : 'Copy'}
                </button>
              </div>
            </div>
            <pre className="max-h-40 overflow-auto rounded-xl bg-ink p-3 text-xs text-emerald-100">
              {fullScript}
            </pre>
            <a
              href={`data:text/plain;charset=utf-8,${encodeURIComponent(fullScript)}`}
              download={`monitra-install${hostLabel ? `-${hostLabel}` : ''}.sh`}
              className="btn-secondary inline-flex items-center gap-2"
            >
              <Download className="h-4 w-4" />
              Скачать .sh
            </a>
          </div>
        </details>
      )}

      {hostLabel && (
        <p className="text-xs text-muted">
          Подключённый сервер: <strong>{hostLabel}</strong>
        </p>
      )}
    </div>
  )
}

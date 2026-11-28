import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Globe, Heart, KeyRound, Network, Radio, Server } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useRacks } from '../context/RacksContext'
import { api, type AlertContact, type AgentTokenCreated, type MonitorType } from '../lib/api'
import { trackFirstCheck } from '../lib/analytics'
import { ru } from '../lib/i18n'
import { buildCheckPayload } from '../lib/monitorPayload'
import { MonitorTargetFields } from '../components/MonitorTargetFields'
import { AgentInstallPanel } from '../components/AgentInstallPanel'

const TYPE_ICONS: Record<MonitorType, typeof Globe> = {
  http: Globe,
  tcp: Network,
  keyword: KeyRound,
  ping: Radio,
  port: Network,
  heartbeat: Heart,
  dns: Globe,
  ssl: Globe,
  agent: Server,
}

const TYPES = (['http', 'tcp', 'keyword', 'ping', 'port', 'heartbeat', 'agent'] as const).map((id) => ({
  id,
  ...ru.monitor.types[id],
  icon: TYPE_ICONS[id],
}))

export function AddMonitor() {
  const navigate = useNavigate()
  const location = useLocation()
  const wizardMode = Boolean((location.state as { wizard?: boolean } | null)?.wizard)
  const { org } = useAuth()
  const { racks } = useRacks()
  const [type, setType] = useState<MonitorType>('http')
  const [name, setName] = useState('')
  const [url, setUrl] = useState('https://')
  const [host, setHost] = useState('')
  const [port, setPort] = useState(443)
  const [keyword, setKeyword] = useState('')
  const [group, setGroup] = useState('')
  const [interval, setInterval] = useState(60)
  const [rackServerId, setRackServerId] = useState('')
  const [contacts, setContacts] = useState<string[]>([])
  const [alertContacts, setAlertContacts] = useState<AlertContact[]>([])
  const [saving, setSaving] = useState(false)
  const [createdAgent, setCreatedAgent] = useState<AgentTokenCreated | null>(null)

  const rackOptions = racks.flatMap((r) =>
    r.servers
      .filter((s) => !s.reserved)
      .map((s) => ({ id: s.id, label: `${r.name} · ${s.name} (U${s.u_position})` })),
  )

  useEffect(() => {
    if (!org) return
    api.alertContacts(org.id).then((list) => {
      setAlertContacts(list)
      setContacts(list.filter((c) => c.enabled).map((c) => c.id))
    })
  }, [org])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!org) return
    setSaving(true)
    try {
      if (type === 'agent') {
        const agent = await api.provisionAgent(org.id, {})
        setCreatedAgent(agent)
        return
      }
      await api.createCheck(
        org.id,
        buildCheckPayload({
          name,
          type,
          url,
          host,
          port,
          keyword,
          group,
          interval,
          rack_server_id: rackServerId || null,
        }),
      )
      trackFirstCheck(type)
      navigate('/dashboard')
    } finally {
      setSaving(false)
    }
  }

  if (createdAgent) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-xl font-extrabold text-ink">Команда установки готова</h1>
          <p className="mt-1 text-sm text-muted">
            Вставьте команду на сервер — Ubuntu или Proxmox VE, hostname подтянется сам.
            На PVE метрики виртуалок появятся во вкладке Proxmox VE.
          </p>
        </div>
        <AgentInstallPanel
          token={createdAgent.token}
          tokenId={createdAgent.id}
          orgId={org?.id}
          hostLabel={createdAgent.host_label}
          installUrl={createdAgent.install_url}
          installCommand={createdAgent.install_command}
        />
        <div className="flex justify-end gap-3">
          <Link to="/dashboard" className="btn-secondary">
            На дашборд
          </Link>
          {createdAgent.install_url && (
            <Link to={new URL(createdAgent.install_url).pathname} className="btn-secondary">
              Страница установки
            </Link>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" />
        {ru.monitor.back}
      </Link>

      <div>
        <h1 className="text-xl font-extrabold text-ink">
          {wizardMode ? ru.dashboard.wizard : ru.monitor.addTitle}
        </h1>
        <p className="mt-1 text-sm text-muted">{ru.monitor.addSubtitle}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        <section className="card space-y-4 p-6">
          <h2 className="text-sm font-bold text-ink">{ru.monitor.sections.type}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setType(t.id)}
                className={`flex items-start gap-3 rounded-xl border p-4 text-left transition ${
                  type === t.id
                    ? 'border-accent-500 bg-accent-500/5 ring-1 ring-accent-500/30'
                    : 'border-line hover:border-line'
                }`}
              >
                <t.icon className="mt-0.5 h-5 w-5 shrink-0 text-muted" />
                <div>
                  <p className="font-bold text-ink">{t.label}</p>
                  <p className="text-xs text-muted">{t.desc}</p>
                </div>
              </button>
            ))}
          </div>
        </section>

        <section className="card space-y-4 p-6">
          <h2 className="text-sm font-bold text-ink">{ru.monitor.sections.target}</h2>
          {type === 'agent' ? (
            <div className="space-y-4">
              <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                {ru.monitor.agentHint}
              </p>
              <p className="rounded-xl bg-[var(--cabinet-hover)] px-4 py-3 text-sm text-muted">
                {ru.monitor.agentHostHint}
              </p>
            </div>
          ) : (
            <MonitorTargetFields
              type={type}
              name={name}
              url={url}
              host={host}
              port={port}
              keyword={keyword}
              group={group}
              onNameChange={setName}
              onUrlChange={setUrl}
              onHostChange={setHost}
              onPortChange={setPort}
              onKeywordChange={setKeyword}
              onGroupChange={setGroup}
            />
          )}
        </section>

        {type !== 'agent' && (
          <section className="card space-y-4 p-6">
            <h2 className="text-sm font-bold text-ink">{ru.monitor.sections.interval}</h2>
            <select
              value={interval}
              onChange={(e) => setInterval(Number(e.target.value))}
              className="input-field max-w-xs"
            >
              {ru.monitor.intervals.map((i) => (
                <option key={i.value} value={i.value}>
                  {ru.monitor.fields.every(i.label)}
                </option>
              ))}
            </select>
            <label className="block max-w-lg">
              <span className="text-sm font-medium text-ink">{ru.monitor.linkRackServer}</span>
              <select
                className="input-field mt-1"
                value={rackServerId}
                onChange={(e) => setRackServerId(e.target.value)}
              >
                <option value="">{ru.monitor.linkRackNone}</option>
                {rackOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-xs text-muted">{ru.monitor.linkRackServerHint}</span>
            </label>
            <div className="space-y-2">
              {alertContacts.map((c) => (
                <label
                  key={c.id}
                  className="flex items-center gap-3 rounded-xl border border-line px-4 py-3"
                >
                  <input
                    type="checkbox"
                    checked={contacts.includes(c.id)}
                    onChange={() =>
                      setContacts((prev) =>
                        prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id],
                      )
                    }
                    className="h-4 w-4 rounded text-accent-600"
                  />
                  <span className="text-sm font-semibold">{c.name}</span>
                  <span className="text-xs text-muted">
                    {ru.alertContacts.types[c.type] ?? c.type}
                  </span>
                </label>
              ))}
            </div>
          </section>
        )}

        <div className="flex justify-end gap-3">
          <Link to="/dashboard" className="btn-secondary">
            {ru.common.cancel}
          </Link>
          <button
            type="submit"
            disabled={saving || (type !== 'agent' && !name)}
            className="btn-primary"
          >
            {saving
              ? ru.monitor.creating
              : type === 'agent'
                ? 'Получить команду установки'
                : ru.monitor.create}
          </button>
        </div>
      </form>
    </div>
  )
}

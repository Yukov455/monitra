import { useEffect, useState } from 'react'
import { Globe, Heart, KeyRound, Network, Radio, Search, Server, ShieldCheck, X } from 'lucide-react'
import type { AlertContact, Check, MonitorType } from '../lib/api'
import { api } from '../lib/api'
import { useRacks } from '../context/RacksContext'
import { trackFirstCheck } from '../lib/analytics'
import { ru } from '../lib/i18n'
import { buildCheckPayload } from '../lib/monitorPayload'
import { MonitorTargetFields } from './MonitorTargetFields'

const TYPE_ICONS: Record<MonitorType, typeof Globe> = {
  http: Globe,
  tcp: Network,
  keyword: KeyRound,
  ping: Radio,
  port: Network,
  heartbeat: Heart,
  dns: Search,
  ssl: ShieldCheck,
  agent: Server,
}

const TYPES = (['http', 'tcp', 'keyword', 'ping', 'port', 'heartbeat'] as const).map((id) => ({
  id,
  label: ru.monitor.types[id].label,
  icon: TYPE_ICONS[id],
}))

interface Props {
  open: boolean
  onClose: () => void
  onSave: (data: Partial<Check>) => Promise<void>
  initial?: Check | null
  orgId?: string
}

export function AddMonitorModal({ open, onClose, onSave, initial, orgId }: Props) {
  const { racks } = useRacks()
  const [step, setStep] = useState(1)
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

  const rackOptions = racks.flatMap((r) =>
    r.servers
      .filter((s) => !s.reserved)
      .map((s) => ({ id: s.id, label: `${r.name} · ${s.name} (U${s.u_position})` })),
  )

  useEffect(() => {
    if (!open || !orgId) return
    api.alertContacts(orgId).then((list) => {
      setAlertContacts(list)
      setContacts(list.filter((c) => c.enabled).map((c) => c.id))
    })
  }, [open, orgId])

  useEffect(() => {
    if (!open) return
    setStep(1)
    if (initial) {
      setType(initial.type)
      setName(initial.name)
      setUrl(initial.url || 'https://')
      setHost(initial.host || '')
      setPort(initial.port || 443)
      setKeyword(initial.keyword || '')
      setGroup(initial.group || '')
      setInterval(initial.interval_seconds)
      setRackServerId(initial.rack_server_id || '')
    } else {
      setType('http')
      setName('')
      setUrl('https://')
      setHost('')
      setPort(443)
      setKeyword('')
      setGroup('')
      setInterval(60)
      setRackServerId('')
    }
  }, [initial, open])

  if (!open) return null

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await onSave(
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
      if (!initial) trackFirstCheck(type)
      onClose()
    } finally {
      setSaving(false)
    }
  }

  function toggleContact(id: string) {
    setContacts((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-panel shadow-2xl ring-1 ring-line">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <div>
            <h2 className="text-lg font-extrabold text-ink">
              {initial ? ru.monitor.editTitle : ru.monitor.modalTitle}
            </h2>
            <p className="text-sm text-muted">{ru.monitor.modalStep(step, 2)}</p>
          </div>
          <button type="button" onClick={onClose} className="btn-ghost rounded-xl p-2">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-6">
            {step === 1 && (
              <div className="space-y-6">
                <div>
                  <p className="mb-3 text-sm font-semibold text-ink">
                    {ru.monitor.sections.type.replace('1. ', '')}
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {TYPES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setType(t.id)}
                        className={`flex flex-col items-center gap-2 rounded-xl border px-3 py-4 text-sm font-semibold transition ${
                          type === t.id
                            ? 'border-accent-500 bg-accent-500/5 text-accent-700'
                            : 'border-line text-muted hover:border-line'
                        }`}
                      >
                        <t.icon className="h-5 w-5" />
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <MonitorTargetFields
                  type={type}
                  name={name}
                  url={url}
                  host={host}
                  port={port}
                  keyword={keyword}
                  group={group}
                  heartbeatToken={initial?.heartbeat_token}
                  onNameChange={setName}
                  onUrlChange={setUrl}
                  onHostChange={setHost}
                  onPortChange={setPort}
                  onKeywordChange={setKeyword}
                  onGroupChange={setGroup}
                />
              </div>
            )}

            {step === 2 && (
              <div className="space-y-6">
                <div>
                  <label className="mb-1 block text-sm font-medium text-ink">
                    {ru.monitor.fields.interval}
                  </label>
                  <select
                    value={interval}
                    onChange={(e) => setInterval(Number(e.target.value))}
                    className="input-field"
                  >
                    {ru.monitor.intervals.map((i) => (
                      <option key={i.value} value={i.value}>
                        {i.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-ink">
                    {ru.monitor.linkRackServer}
                  </label>
                  <select
                    className="input-field"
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
                  <p className="mt-1 text-xs text-muted">{ru.monitor.linkRackServerHint}</p>
                </div>

                <div>
                  <p className="mb-3 text-sm font-semibold text-ink">
                    {ru.monitor.fields.alertContacts}
                  </p>
                  <div className="space-y-2">
                    {alertContacts.map((c) => (
                      <label
                        key={c.id}
                        className="flex cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-3 hover:bg-[var(--cabinet-hover)]"
                      >
                        <input
                          type="checkbox"
                          checked={contacts.includes(c.id)}
                          onChange={() => toggleContact(c.id)}
                          className="h-4 w-4 rounded border-line text-accent-600"
                        />
                        <div className="flex-1">
                          <p className="text-sm font-semibold text-ink">{c.name}</p>
                          <p className="text-xs text-muted">
                            {ru.alertContacts.types[c.type] ?? c.type}
                          </p>
                        </div>
                        {!c.verified && (
                          <span className="text-xs font-semibold text-amber-600">
                            {ru.status.unverified}
                          </span>
                        )}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-between border-t border-line px-6 py-4">
            {step > 1 ? (
              <button type="button" onClick={() => setStep(1)} className="btn-secondary">
                {ru.common.back}
              </button>
            ) : (
              <button type="button" onClick={onClose} className="btn-secondary">
                {ru.common.cancel}
              </button>
            )}
            {step < 2 ? (
              <button
                type="button"
                className="btn-primary"
                onClick={() => setStep(2)}
                disabled={!name}
              >
                {ru.common.continue}
              </button>
            ) : (
              <button type="submit" disabled={saving} className="btn-primary">
                {saving
                  ? ru.monitor.saving
                  : initial
                    ? ru.monitor.saveChanges
                    : ru.monitor.create}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}

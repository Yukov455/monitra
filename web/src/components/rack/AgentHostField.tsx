import { useEffect, useState } from 'react'
import { Activity } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { api, type TelemetryHost } from '../../lib/api'
import { ru } from '../../lib/i18n'

interface Props {
  value: string
  onChange: (host: string) => void
  onPick?: (host: TelemetryHost) => void
}

export function AgentHostField({ value, onChange, onPick }: Props) {
  const { org } = useAuth()
  const [hosts, setHosts] = useState<TelemetryHost[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!org) return
    setLoading(true)
    api
      .telemetryHosts(org.id)
      .then(setHosts)
      .catch(() => setHosts([]))
      .finally(() => setLoading(false))
  }, [org])

  function handleSelect(next: string) {
    onChange(next)
    const picked = hosts.find((h) => h.host === next)
    if (picked && onPick) onPick(picked)
  }

  return (
    <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
        <Activity className="h-4 w-4 text-emerald-600" />
        {ru.racks.agentLink}
      </div>
      <p className="mb-3 text-xs text-muted">{ru.racks.agentHostHint}</p>
      <select
        className="input-field"
        value={value}
        onChange={(e) => handleSelect(e.target.value)}
        disabled={loading}
      >
        <option value="">{ru.racks.agentNone}</option>
        {hosts.map((h) => (
          <option key={h.host} value={h.host}>
            {h.host}
            {h.online ? ' · online' : h.last_seen_at ? ' · offline' : ' · ожидание'}
          </option>
        ))}
      </select>
      <label className="mt-3 block">
        <span className="text-xs text-muted">{ru.racks.agentHostManual}</span>
        <input
          className="input-field mt-1 font-mono text-sm"
          value={value}
          onChange={(e) => onChange(e.target.value.trim())}
          placeholder="VIRT1"
        />
      </label>
    </div>
  )
}

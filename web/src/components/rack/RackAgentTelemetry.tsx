import { Link } from 'react-router-dom'
import { Activity, Cpu, HardDrive, MemoryStick } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { api, type TelemetrySnapshot } from '../../lib/api'
import { formatDateTime, ru } from '../../lib/i18n'

function formatBytes(bytes: number) {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let v = bytes
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toFixed(i > 0 ? 1 : 0)} ${units[i]}`
}

interface Props {
  agentHost: string
}

export function RackAgentTelemetry({ agentHost }: Props) {
  const { org } = useAuth()
  const [snap, setSnap] = useState<TelemetrySnapshot | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!org || !agentHost) return
    let cancelled = false
    async function load() {
      if (!org) return
      try {
        const data = await api.telemetry(org.id, agentHost)
        if (!cancelled) {
          setSnap(data)
          setError('')
        }
      } catch {
        if (!cancelled) {
          setSnap(null)
          setError(ru.racks.agentOffline)
        }
      }
    }
    void load()
    const t = window.setInterval(load, 15000)
    return () => {
      cancelled = true
      window.clearInterval(t)
    }
  }, [org, agentHost])

  if (error && !snap) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        {error}
      </div>
    )
  }

  if (!snap) {
    return <p className="text-sm text-muted">{ru.common.loading}</p>
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">
          {ru.monitor.lastCheck}{' '}
          {snap.timestamp ? formatDateTime(snap.timestamp) : ru.common.dash}
        </p>
        <Link
          to={`/servers/${encodeURIComponent(agentHost)}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-accent-600 hover:text-accent-700"
        >
          <Activity className="h-3.5 w-3.5" />
          {ru.racks.openTelemetry}
        </Link>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-line bg-[var(--cabinet-hover)] p-3">
          <div className="flex items-center gap-1 text-xs text-muted">
            <Cpu className="h-3.5 w-3.5" />
            CPU
          </div>
          <p className="mt-1 text-lg font-extrabold text-ink">
            {snap.cpu_usage_percent.toFixed(1)}%
          </p>
        </div>
        <div className="rounded-xl border border-line bg-[var(--cabinet-hover)] p-3">
          <div className="flex items-center gap-1 text-xs text-muted">
            <MemoryStick className="h-3.5 w-3.5" />
            RAM
          </div>
          <p className="mt-1 text-lg font-extrabold text-ink">
            {snap.ram_usage_percent.toFixed(1)}%
          </p>
          <p className="text-[10px] text-muted">
            {formatBytes(snap.ram_used_bytes)} / {formatBytes(snap.ram_total_bytes)}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-[var(--cabinet-hover)] p-3">
          <div className="flex items-center gap-1 text-xs text-muted">
            <HardDrive className="h-3.5 w-3.5" />
            Disk
          </div>
          <p className="mt-1 text-lg font-extrabold text-ink">
            {snap.disk_usage_percent.toFixed(1)}%
          </p>
        </div>
      </div>
      {snap.proxmox?.enabled && snap.proxmox.connected && (
        <Link
          to={`/servers/${encodeURIComponent(agentHost)}?tab=proxmox`}
          className="inline-flex rounded-lg bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-100"
        >
          Proxmox VE · {snap.proxmox.cluster.running_vms} VM running
        </Link>
      )}
    </div>
  )
}

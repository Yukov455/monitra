import { Activity, Globe, Heart, KeyRound, Network, Radio, Search, Server, ShieldCheck } from 'lucide-react'
import type { MonitorType } from '../lib/api'

const icons: Record<MonitorType, typeof Globe> = {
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

export function MonitorTypeIcon({ type }: { type: MonitorType }) {
  const Icon = icons[type] ?? Activity
  return (
    <span
      className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-[var(--cabinet-hover)] text-muted"
      title={type}
    >
      <Icon className="h-4 w-4" />
    </span>
  )
}

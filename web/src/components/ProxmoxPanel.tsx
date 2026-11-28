import {
  Cpu,
  HardDrive,
  Lock,
  MemoryStick,
  Server,
  ShieldCheck,
  Timer,
} from 'lucide-react'
import type { TelemetryProxmox } from '../lib/api'

function pctBarColor(v: number) {
  if (v >= 90) return 'bg-rose-500'
  if (v >= 75) return 'bg-amber-500'
  return 'bg-emerald-500'
}

function pctTextColor(v: number) {
  if (v >= 90) return 'text-rose-600'
  if (v >= 75) return 'text-amber-600'
  return 'text-emerald-600'
}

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

function formatUptime(seconds: number) {
  if (!seconds) return '—'
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (d > 0) return `${d}д ${h}ч`
  if (h > 0) return `${h}ч ${m}м`
  return `${m}м`
}

function UsageBar({ label, percent, used, total }: { label: string; percent: number; used?: number; total?: number }) {
  const pct = Math.min(100, Math.max(0, percent))
  return (
    <div>
      {label ? (
        <div className="mb-1 flex items-center justify-between text-xs">
          <span className="font-medium text-muted">{label}</span>
          <span className={`font-bold tabular-nums ${pctTextColor(pct)}`}>{pct.toFixed(1)}%</span>
        </div>
      ) : (
        <div className="mb-1 text-right text-[10px]">
          <span className={`font-bold tabular-nums ${pctTextColor(pct)}`}>{pct.toFixed(1)}%</span>
        </div>
      )}
      <div className="h-2 overflow-hidden rounded-full bg-[var(--cabinet-hover)]">
        <div className={`h-full rounded-full transition-all ${pctBarColor(pct)}`} style={{ width: `${pct}%` }} />
      </div>
      {used != null && total != null && total > 0 && (
        <p className="mt-0.5 text-[10px] text-muted">
          {formatBytes(used)} / {formatBytes(total)}
        </p>
      )}
    </div>
  )
}

function StatusPill({ status }: { status: string }) {
  const s = status.toLowerCase()
  const cls =
    s === 'running' || s === 'online'
      ? 'bg-emerald-100 text-emerald-800'
      : s === 'stopped' || s === 'offline'
        ? 'bg-[var(--cabinet-hover)] text-muted'
        : 'bg-amber-100 text-amber-800'
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${cls}`}>
      {status || 'unknown'}
    </span>
  )
}

interface Props {
  proxmox: TelemetryProxmox
}

export function ProxmoxPanel({ proxmox }: Props) {
  if (!proxmox.enabled) {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-[var(--cabinet-hover)] p-8 text-center">
        <Server className="mx-auto h-10 w-10 text-muted" />
        <p className="mt-3 text-sm text-muted">Proxmox VE не обнаружен на этом сервере.</p>
        <p className="mt-2 text-xs text-muted">
          На узле PVE метрики включаются автоматически. Для удалённого PVE добавьте API-токен в{' '}
          <code className="rounded bg-panel px-1">/etc/monitra/agent.yaml</code>
        </p>
      </div>
    )
  }

  if (!proxmox.connected) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-5">
        <p className="font-semibold text-rose-900">Proxmox недоступен</p>
        <p className="mt-1 text-sm text-rose-700">{proxmox.error || 'Проверьте API-токен и доступ к PVE'}</p>
      </div>
    )
  }

  const { cluster, nodes, vms } = proxmox

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-orange-200/60 bg-gradient-to-br from-orange-50/90 via-white to-white p-6 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E57000] text-white shadow-lg shadow-orange-500/25">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-ink">Proxmox VE</h2>
              <p className="text-xs text-muted">{cluster.version || 'PVE cluster'}</p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-white/80 px-3 py-2 text-xs text-muted ring-1 ring-line">
          <Lock className="h-3.5 w-3.5 text-emerald-600" />
          TLS к PVE · телеметрия шифруется AES-GCM на агенте
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Ноды', value: cluster.node_count },
          { label: 'ВМ (QEMU)', value: cluster.vm_count },
          { label: 'Контейнеры LXC', value: cluster.lxc_count },
          { label: 'Запущено', value: cluster.running_vms },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl border border-line bg-panel p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{item.label}</p>
            <p className="mt-2 text-3xl font-extrabold text-ink">{item.value}</p>
          </div>
        ))}
      </div>

      {nodes.length > 0 && (
        <section>
          <h3 className="mb-3 text-sm font-bold text-ink">Физические ноды</h3>
          <div className="grid gap-4 lg:grid-cols-2">
            {nodes.map((node) => (
              <div
                key={node.name}
                className="rounded-2xl border border-line bg-panel p-5 shadow-sm"
              >
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Server className="h-4 w-4 text-[#E57000]" />
                    <span className="font-bold text-ink">{node.name}</span>
                  </div>
                  <StatusPill status={node.status} />
                </div>
                <div className="grid gap-3">
                  <UsageBar
                    label="CPU"
                    percent={node.cpu_usage_percent}
                    used={undefined}
                    total={undefined}
                  />
                  <p className="-mt-1 text-[10px] text-muted">{node.cpu_cores} vCPU</p>
                  <UsageBar
                    label="RAM"
                    percent={node.ram_usage_percent}
                    used={node.ram_used_bytes}
                    total={node.ram_total_bytes}
                  />
                  <UsageBar
                    label="Диск"
                    percent={node.disk_usage_percent}
                    used={node.disk_used_bytes}
                    total={node.disk_total_bytes}
                  />
                  <div className="flex items-center gap-2 text-xs text-muted">
                    <Timer className="h-3.5 w-3.5" />
                    Uptime {formatUptime(node.uptime_seconds)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {vms.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-line bg-panel shadow-sm">
          <div className="border-b border-line bg-[var(--cabinet-hover)] px-6 py-4">
            <h3 className="text-sm font-bold text-ink">Виртуальные машины и контейнеры</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b border-line text-xs uppercase text-muted">
                <tr>
                  <th className="px-6 py-3">Имя</th>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Нода</th>
                  <th className="px-4 py-3">Статус</th>
                  <th className="px-4 py-3">Uptime</th>
                  <th className="px-4 py-3 min-w-[120px]">CPU</th>
                  <th className="px-4 py-3 min-w-[140px]">RAM</th>
                  <th className="px-4 py-3 min-w-[140px]">Диск</th>
                </tr>
              </thead>
              <tbody>
                {vms.map((vm) => (
                  <tr key={`${vm.node}-${vm.vmid}`} className="border-b border-line hover:bg-[var(--cabinet-hover)]/50">
                    <td className="px-6 py-4">
                      <p className="font-semibold text-ink">{vm.name}</p>
                      <p className="text-[10px] uppercase text-muted">{vm.type}</p>
                    </td>
                    <td className="px-4 py-4 font-mono text-xs">{vm.vmid}</td>
                    <td className="px-4 py-4 text-muted">{vm.node}</td>
                    <td className="px-4 py-4">
                      <StatusPill status={vm.status} />
                    </td>
                    <td className="px-4 py-4 text-xs text-muted">{formatUptime(vm.uptime_seconds)}</td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-2">
                        <Cpu className="h-3.5 w-3.5 shrink-0 text-muted" />
                        <div className="min-w-[80px] flex-1">
                          <UsageBar label="" percent={vm.cpu_usage_percent} />
                        </div>
                        <span className="text-[10px] text-muted">{vm.cpu_cores}c</span>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-2">
                        <MemoryStick className="h-3.5 w-3.5 shrink-0 text-muted" />
                        <div className="min-w-[90px] flex-1">
                          <UsageBar
                            label=""
                            percent={vm.ram_usage_percent}
                            used={vm.ram_used_bytes}
                            total={vm.ram_total_bytes}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-2">
                        <HardDrive className="h-3.5 w-3.5 shrink-0 text-muted" />
                        <div className="min-w-[90px] flex-1">
                          <UsageBar
                            label=""
                            percent={vm.disk_usage_percent}
                            used={vm.disk_used_bytes}
                            total={vm.disk_total_bytes}
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}

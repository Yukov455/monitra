import type { Check, MonitorType } from './api'

export interface MonitorFormValues {
  name: string
  type: MonitorType
  url: string
  host: string
  port: number
  keyword: string
  group: string
  interval: number
  rack_server_id?: string | null
}

export function buildCheckPayload(values: MonitorFormValues): Partial<Check> {
  const group = values.group.trim() || null
  const base: Partial<Check> = {
    name: values.name.trim(),
    type: values.type,
    interval_seconds: values.interval,
    timeout_seconds: 30,
    group,
    rack_server_id: values.rack_server_id || null,
  }

  switch (values.type) {
    case 'http':
      return { ...base, url: values.url, host: null, port: null, method: 'GET' }
    case 'keyword':
      return {
        ...base,
        url: values.url,
        keyword: values.keyword.trim() || undefined,
        host: null,
        port: null,
        method: 'GET',
      }
    case 'tcp':
    case 'port':
      return {
        ...base,
        host: values.host.trim(),
        port: values.port,
        url: null,
        method: 'GET',
      }
    case 'ping':
      return {
        ...base,
        host: values.host.trim(),
        port: 80,
        url: null,
        method: 'GET',
      }
    case 'heartbeat':
      return { ...base, url: null, host: null, port: null, method: 'POST' }
    case 'agent':
      return {
        ...base,
        host: values.host.trim() || values.name.trim(),
        url: null,
        port: null,
        method: 'GET',
        interval_seconds: 60,
      }
    default:
      return base
  }
}

export function heartbeatPingUrl(token: string): string {
  const base = import.meta.env.VITE_API_URL || '/api/v1'
  const root = base.replace(/\/$/, '')
  return `${window.location.origin}${root.startsWith('http') ? root : root}/heartbeat/${token}`
}

import type { MonitorType } from '../lib/api'
import { heartbeatPingUrl } from '../lib/monitorPayload'
import { ru } from '../lib/i18n'

const needsUrl = (t: MonitorType) => t === 'http' || t === 'keyword'
const needsHost = (t: MonitorType) => t === 'tcp' || t === 'ping' || t === 'port' || t === 'agent'
const needsPort = (t: MonitorType) => t === 'tcp' || t === 'port'

interface Props {
  type: MonitorType
  name: string
  url: string
  host: string
  port: number
  keyword: string
  group: string
  heartbeatToken?: string | null
  onNameChange: (v: string) => void
  onUrlChange: (v: string) => void
  onHostChange: (v: string) => void
  onPortChange: (v: number) => void
  onKeywordChange: (v: string) => void
  onGroupChange: (v: string) => void
}

export function MonitorTargetFields({
  type,
  name,
  url,
  host,
  port,
  keyword,
  group,
  heartbeatToken,
  onNameChange,
  onUrlChange,
  onHostChange,
  onPortChange,
  onKeywordChange,
  onGroupChange,
}: Props) {
  return (
    <div className="space-y-4">
      <div>
        <label className="mb-1 block text-sm font-medium text-ink">
          {ru.monitor.fields.name}
        </label>
        <input
          required
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          className="input-field"
          placeholder="api.example.ru"
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-ink">
          {ru.monitor.fields.tags}
        </label>
        <input
          value={group}
          onChange={(e) => onGroupChange(e.target.value)}
          className="input-field"
          placeholder="prod, api"
        />
        <p className="mt-1 text-xs text-muted">{ru.monitor.fields.tagsHint}</p>
      </div>

      {needsUrl(type) && (
        <div>
          <label className="mb-1 block text-sm font-medium text-ink">
            {ru.monitor.fields.url}
          </label>
          <input
            required
            type="url"
            value={url}
            onChange={(e) => onUrlChange(e.target.value)}
            className="input-field font-mono text-sm"
          />
        </div>
      )}

      {type === 'keyword' && (
        <div>
          <label className="mb-1 block text-sm font-medium text-ink">
            {ru.monitor.fields.keyword}
          </label>
          <input
            required
            value={keyword}
            onChange={(e) => onKeywordChange(e.target.value)}
            className="input-field font-mono text-sm"
            placeholder="OK"
          />
        </div>
      )}

      {needsHost(type) && (
        <div className={needsPort(type) ? 'grid gap-4 sm:grid-cols-2' : undefined}>
          <div>
            <label className="mb-1 block text-sm font-medium text-ink">
              {ru.monitor.fields.host}
            </label>
            <input
              required
              value={host}
              onChange={(e) => onHostChange(e.target.value)}
              className="input-field font-mono"
              placeholder="10.0.0.1"
            />
          </div>
          {needsPort(type) && (
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                {ru.monitor.fields.port}
              </label>
              <input
                required
                type="number"
                min={1}
                max={65535}
                value={port}
                onChange={(e) => onPortChange(Number(e.target.value))}
                className="input-field"
              />
            </div>
          )}
        </div>
      )}

      {type === 'agent' && (
        <p className="rounded-xl bg-[var(--cabinet-hover)] px-4 py-3 text-sm text-muted">{ru.monitor.agentHostHint}</p>
      )}

      {type === 'ping' && (
        <p className="rounded-xl bg-[var(--cabinet-hover)] px-4 py-3 text-sm text-muted">{ru.monitor.pingHint}</p>
      )}

      {type === 'heartbeat' && (
        <div className="space-y-3">
          <p className="rounded-xl bg-[var(--cabinet-hover)] px-4 py-3 text-sm text-muted">
            {ru.monitor.heartbeatHint}
          </p>
          {heartbeatToken && (
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                {ru.monitor.heartbeatUrl}
              </label>
              <input
                readOnly
                value={heartbeatPingUrl(heartbeatToken)}
                className="input-field font-mono text-xs"
                onFocus={(e) => e.target.select()}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

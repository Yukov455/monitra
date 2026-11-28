import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import {
  canPlaceServer,
  getAvailableStartPositions,
} from '../../lib/racks'
import { ru } from '../../lib/i18n'
import type { Rack, RackServer, RackServerInput } from '../../types/rack'
import { RackSlotPicker } from './RackSlotPicker'
import { AgentHostField } from './AgentHostField'

const U_HEIGHTS = [1, 2, 4] as const

interface ServerModalProps {
  open: boolean
  onClose: () => void
  rack: Rack
  initial?: RackServer | null
  defaultPosition?: number
  onSave: (input: RackServerInput) => void
  onDelete?: () => void
  onPlacementPreview?: (uPosition: number, uHeight: number) => void
}

export function ServerModal({
  open,
  onClose,
  rack,
  initial,
  defaultPosition = 1,
  onSave,
  onDelete,
  onPlacementPreview,
}: ServerModalProps) {
  const [name, setName] = useState('')
  const [hostname, setHostname] = useState('')
  const [uPosition, setUPosition] = useState(1)
  const [uHeight, setUHeight] = useState<1 | 2 | 4>(1)
  const [pingEnabled, setPingEnabled] = useState(true)
  const [pingTarget, setPingTarget] = useState('')
  const [agentHost, setAgentHost] = useState('')
  const [ports, setPorts] = useState<number[]>([22])
  const [deviceType, setDeviceType] = useState<'server' | 'switch' | 'pdu' | 'other'>('server')
  const [reserved, setReserved] = useState(false)
  const [error, setError] = useState('')

  const excludeId = initial?.id
  const isValidPlacement = useMemo(
    () => canPlaceServer(rack, uPosition, uHeight, excludeId),
    [rack, uPosition, uHeight, excludeId],
  )

  useEffect(() => {
    if (!open) return
    setError('')
    if (initial) {
      setName(initial.name)
      setHostname(initial.hostname)
      setUPosition(initial.u_position)
      setUHeight(initial.u_height)
      setPingEnabled(initial.ping_enabled)
      setPingTarget(initial.ping_target)
      setAgentHost(initial.agent_host || '')
      setPorts(initial.ports.map((p) => p.port))
      setDeviceType(initial.device_type || 'server')
      setReserved(Boolean(initial.reserved))
    } else {
      setName('')
      setHostname('')
      setAgentHost('')
      const starts = getAvailableStartPositions(rack, 1)
      const pos = starts.includes(defaultPosition)
        ? defaultPosition
        : (starts[0] ?? defaultPosition)
      setUPosition(pos)
      setUHeight(1)
      setPingEnabled(true)
      setPingTarget('')
      setPorts([22])
      setDeviceType('server')
      setReserved(false)
    }
  }, [open, initial, defaultPosition, rack])

  useEffect(() => {
    if (!open) return
    if (canPlaceServer(rack, uPosition, uHeight, excludeId)) return
    const starts = getAvailableStartPositions(rack, uHeight, excludeId)
    if (starts.length > 0) setUPosition(starts[0])
  }, [open, uPosition, uHeight, rack, excludeId])

  useEffect(() => {
    if (!open || !onPlacementPreview) return
    onPlacementPreview(uPosition, uHeight)
  }, [open, uPosition, uHeight, onPlacementPreview])

  if (!open) return null

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!canPlaceServer(rack, uPosition, uHeight, excludeId)) {
      setError(
        getAvailableStartPositions(rack, uHeight, excludeId).length === 0
          ? ru.racks.selectFreePosition
          : ru.racks.placementOverlap,
      )
      return
    }
    onSave({
      name: name.trim(),
      hostname: hostname.trim(),
      u_position: uPosition,
      u_height: uHeight,
      ping_enabled: reserved ? false : pingEnabled,
      ping_target: reserved ? '' : pingEnabled ? pingTarget.trim() || hostname.trim() : '',
      agent_host: reserved ? null : agentHost.trim() || null,
      ports: reserved ? [] : ports.filter((p) => p > 0 && p <= 65535).map((port) => ({ port })),
      device_type: deviceType,
      reserved,
    })
    onClose()
  }

  function handlePositionInput(value: number) {
    setUPosition(value)
    setError('')
  }

  function handleHeightChange(height: 1 | 2 | 4) {
    setUHeight(height)
    setError('')
  }

  function addPort() {
    setPorts((prev) => [...prev, 443])
  }

  function updatePort(index: number, value: number) {
    setPorts((prev) => prev.map((p, i) => (i === index ? value : p)))
  }

  function removePort(index: number) {
    setPorts((prev) => prev.filter((_, i) => i !== index))
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-sm animate-modal-fade">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-panel shadow-2xl ring-1 ring-line animate-modal-slide">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="text-lg font-extrabold text-ink">
            {initial ? ru.racks.editServer : ru.racks.addServer}
          </h2>
          <button type="button" onClick={onClose} className="btn-ghost rounded-xl p-2">
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-6">
          {error && (
            <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-down">{error}</p>
          )}
          <label className="block">
            <span className="text-sm font-medium text-ink">{ru.racks.name}</span>
            <input
              className="input-field mt-1"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-ink">{ru.racks.hostname}</span>
            <input
              className="input-field mt-1 font-mono"
              value={hostname}
              onChange={(e) => {
                setHostname(e.target.value)
                if (pingEnabled && !pingTarget) setPingTarget(e.target.value)
              }}
              placeholder="10.0.0.1"
              required
            />
          </label>

          <div className="grid grid-cols-2 gap-4">
            <label className="block">
              <span className="text-sm font-medium text-ink">{ru.racks.deviceType}</span>
              <select
                className="input-field mt-1"
                value={deviceType}
                onChange={(e) =>
                  setDeviceType(e.target.value as 'server' | 'switch' | 'pdu' | 'other')
                }
              >
                {(['server', 'switch', 'pdu', 'other'] as const).map((t) => (
                  <option key={t} value={t}>
                    {ru.racks.deviceTypes[t]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex cursor-pointer items-end gap-2 pb-2">
              <input
                type="checkbox"
                checked={reserved}
                onChange={(e) => setReserved(e.target.checked)}
                className="h-4 w-4 rounded border-line text-accent-600 focus:ring-accent-500"
              />
              <span className="text-sm font-medium text-ink">{ru.racks.reserved}</span>
            </label>
          </div>
          {reserved && (
            <p className="text-xs text-muted">{ru.racks.reservedHint}</p>
          )}

          {!reserved && (
          <AgentHostField
            value={agentHost}
            onChange={setAgentHost}
            onPick={(h) => {
              if (!name.trim()) setName(h.host)
              if (!hostname.trim()) setHostname(h.host)
            }}
          />
          )}
          <div className="grid grid-cols-2 gap-4">
            <label className="block">
              <span className="text-sm font-medium text-ink">{ru.racks.uPosition}</span>
              <input
                type="number"
                min={1}
                max={rack.height_u}
                className={`input-field mt-1 font-mono ${!isValidPlacement ? 'ring-2 ring-red-400/60' : ''}`}
                value={uPosition}
                onChange={(e) => handlePositionInput(Number(e.target.value))}
                required
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-ink">{ru.racks.uHeight}</span>
              <select
                className="input-field mt-1"
                value={uHeight}
                onChange={(e) => handleHeightChange(Number(e.target.value) as 1 | 2 | 4)}
              >
                {U_HEIGHTS.map((h) => (
                  <option key={h} value={h}>
                    {ru.racks.uHeights[String(h) as '1' | '2' | '4']}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <RackSlotPicker
            rack={rack}
            uPosition={uPosition}
            uHeight={uHeight}
            excludeServerId={excludeId}
            onPositionChange={handlePositionInput}
          />

          {!reserved && (
          <div className="rounded-xl border border-line bg-[var(--cabinet-hover)] p-4">
            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={pingEnabled}
                onChange={(e) => setPingEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-line text-accent-600 focus:ring-accent-500"
              />
              <span className="text-sm font-semibold text-ink">{ru.racks.pingCheck}</span>
            </label>
            {pingEnabled && (
              <label className="mt-3 block">
                <span className="text-sm text-muted">{ru.racks.pingTarget}</span>
                <input
                  className="input-field mt-1 font-mono"
                  value={pingTarget}
                  onChange={(e) => setPingTarget(e.target.value)}
                  placeholder={hostname || '10.0.0.1'}
                />
              </label>
            )}
          </div>
          )}

          {!reserved && (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-semibold text-ink">{ru.racks.portChecks}</span>
              <button type="button" onClick={addPort} className="btn-ghost text-accent-600">
                <Plus className="h-4 w-4" />
                {ru.racks.addPort}
              </button>
            </div>
            <div className="space-y-2">
              {ports.map((port, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="w-16 text-sm text-muted">{ru.racks.port}</span>
                  <input
                    type="number"
                    min={1}
                    max={65535}
                    className="input-field flex-1 font-mono"
                    value={port}
                    onChange={(e) => updatePort(i, Number(e.target.value))}
                  />
                  <button
                    type="button"
                    onClick={() => removePort(i)}
                    className="rounded-lg p-2 text-muted hover:bg-red-50 hover:text-down"
                    aria-label={ru.common.delete}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
          )}
          <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-4">
            {initial && onDelete && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(ru.racks.deleteServerConfirm)) onDelete()
                }}
                className="rounded-xl px-4 py-2 text-sm font-semibold text-down hover:bg-red-50"
              >
                {ru.racks.deleteServer}
              </button>
            )}
            <div className="ml-auto flex gap-2">
              <button type="button" onClick={onClose} className="btn-secondary">
                {ru.common.cancel}
              </button>
              <button type="submit" className="btn-primary" disabled={!isValidPlacement}>
                {ru.common.save}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

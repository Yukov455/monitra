import { useMemo } from 'react'
import {
  canPlaceServer,
  getAvailableStartPositions,
  getOccupiedSlots,
  getSlotsForPlacement,
} from '../../lib/racks'
import { ru } from '../../lib/i18n'
import type { Rack } from '../../types/rack'

const ROW_PX = 14

interface RackSlotPickerProps {
  rack: Rack
  uPosition: number
  uHeight: number
  excludeServerId?: string
  onPositionChange: (u: number) => void
}

export function RackSlotPicker({
  rack,
  uPosition,
  uHeight,
  excludeServerId,
  onPositionChange,
}: RackSlotPickerProps) {
  const occupied = useMemo(
    () => getOccupiedSlots(rack.servers, excludeServerId),
    [rack.servers, excludeServerId],
  )
  const availableStarts = useMemo(
    () => getAvailableStartPositions(rack, uHeight, excludeServerId),
    [rack, uHeight, excludeServerId],
  )
  const isValid = canPlaceServer(rack, uPosition, uHeight, excludeServerId)

  const slots = useMemo(() => {
    const rows: number[] = []
    for (let u = rack.height_u; u >= 1; u--) rows.push(u)
    return rows
  }, [rack.height_u])

  const selectedRange = useMemo(
    () => new Set(getSlotsForPlacement(uPosition, uHeight)),
    [uPosition, uHeight],
  )

  const availableStartsSet = useMemo(() => new Set(availableStarts), [availableStarts])

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-ink">{ru.racks.placementPreview}</span>
        <span
          className={`text-xs font-medium ${isValid ? 'text-accent-600' : 'text-down'}`}
        >
          {isValid ? ru.racks.slotFree : ru.racks.positionOccupied}
        </span>
      </div>
      <div
        className="max-h-52 overflow-y-auto rounded-xl border border-line bg-ink/95 p-2 shadow-[inset_0_0_20px_rgba(0,0,0,0.35)] ring-1 ring-line/60"
        role="listbox"
        aria-label={ru.racks.placementPreview}
      >
        <div className="flex gap-2">
          <div
            className="flex w-7 shrink-0 flex-col font-mono text-[9px] text-muted"
            style={{ gap: 1 }}
          >
            {slots.map((u) => (
              <span
                key={`label-${u}`}
                className="flex items-center justify-end pr-0.5"
                style={{ height: ROW_PX }}
              >
                {u}
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1 flex flex-col" style={{ gap: 1 }}>
            {slots.map((u) => {
              const isOccupied = occupied.has(u)
              const inSelection = selectedRange.has(u)
              const isStart = u === uPosition
              const canStartHere = availableStartsSet.has(u)
              let slotClass =
                'rack-picker-slot w-full rounded-sm border border-transparent transition-colors '
              if (inSelection) {
                slotClass += isValid
                  ? 'bg-accent-500/35 ring-1 ring-accent-400/60'
                  : 'bg-red-500/35 ring-1 ring-red-400/70'
              } else if (isOccupied) {
                slotClass += 'bg-slate-600/50 cursor-not-allowed opacity-70'
              } else if (canStartHere) {
                slotClass += 'bg-accent-500/15 hover:bg-accent-500/25 cursor-pointer'
              } else {
                slotClass += 'bg-slate-700/40 cursor-not-allowed opacity-50'
              }

              return (
                <button
                  key={`slot-${u}`}
                  type="button"
                  disabled={!canStartHere}
                  className={slotClass}
                  style={{ height: ROW_PX }}
                  title={
                    isOccupied
                      ? ru.racks.slotOccupied
                      : canStartHere
                        ? `${ru.racks.uPosition}: ${u}`
                        : ru.racks.selectFreePosition
                  }
                  aria-selected={isStart && isValid}
                  onClick={() => {
                    if (canStartHere) onPositionChange(u)
                  }}
                />
              )
            })}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-3 text-[10px] text-muted">
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-4 rounded-sm bg-accent-500/25 ring-1 ring-accent-400/40" />
          {ru.racks.placementLegendFree}
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-4 rounded-sm bg-slate-600/50" />
          {ru.racks.placementLegendOccupied}
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-4 rounded-sm bg-accent-500/35 ring-1 ring-accent-400/60" />
          {ru.racks.placementLegendSelected}
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-4 rounded-sm bg-red-500/35 ring-1 ring-red-400/70" />
          {ru.racks.placementLegendInvalid}
        </span>
      </div>
      {!isValid && (
        <p className="text-sm text-down" role="alert">
          {occupied.has(uPosition) || [...selectedRange].some((u) => occupied.has(u))
            ? ru.racks.placementOverlap
            : ru.racks.placementInvalid}
        </p>
      )}
      {availableStarts.length === 0 && (
        <p className="text-sm text-down" role="alert">
          {ru.racks.selectFreePosition}
        </p>
      )}
    </div>
  )
}

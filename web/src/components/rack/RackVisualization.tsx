import { useMemo } from 'react'
import { canPlaceServer, getOccupiedSlots, getSlotsForPlacement } from '../../lib/racks'
import { ru } from '../../lib/i18n'
import type { CheckStatus } from '../../lib/api'
import type { Rack, RackServer } from '../../types/rack'
import { ServerBlock } from './ServerBlock'

export const SLOT_PX = 26

interface RackVisualizationProps {
  rack: Rack
  onSlotClick: (u: number) => void
  onServerClick: (server: RackServer) => void
  placingHeight?: number
  excludeServerId?: string
  previewPosition?: number
  previewHeight?: number
  linkedCheckStatusByServer?: Record<string, CheckStatus | null | undefined>
}

function gridRowForU(rackHeight: number, u: number) {
  return rackHeight - u + 1
}

/** u_position is top U of block; grid row at top, span downward in the rack. */
function serverStartRow(rackHeight: number, server: RackServer) {
  return gridRowForU(rackHeight, server.u_position)
}

export function RackVisualization({
  rack,
  onSlotClick,
  onServerClick,
  placingHeight = 1,
  excludeServerId,
  previewPosition,
  previewHeight = 1,
  linkedCheckStatusByServer,
}: RackVisualizationProps) {
  const occupied = useMemo(
    () => getOccupiedSlots(rack.servers, excludeServerId),
    [rack.servers, excludeServerId],
  )

  const previewRange = useMemo(() => {
    if (previewPosition == null) return null
    return new Set(getSlotsForPlacement(previewPosition, previewHeight))
  }, [previewPosition, previewHeight])

  const slots = useMemo(() => {
    const rows: number[] = []
    for (let u = rack.height_u; u >= 1; u--) rows.push(u)
    return rows
  }, [rack.height_u])

  const rowTemplate = `repeat(${rack.height_u}, var(--rack-slot-h, ${SLOT_PX}px))`
  const rackStyle = {
    ['--rack-slot-h' as string]: `${SLOT_PX}px`,
    ['--rack-rows' as string]: String(rack.height_u),
    gridTemplateColumns: '2.25rem minmax(0, 1fr)',
    gridTemplateRows: rowTemplate,
  } as const

  return (
    <div className="rack-viz-scroll overflow-x-auto px-1 pb-3 pt-1 sm:px-2">
      <div className="rack-viz-inner mx-auto w-full max-w-md">
        <div className="rack-layout grid gap-x-2" style={rackStyle}>
          {slots.map((u) => (
            <span
              key={`label-${u}`}
              className="rack-u-label"
              style={{ gridColumn: 1, gridRow: gridRowForU(rack.height_u, u) }}
            >
              {u}
            </span>
          ))}

          <div
            className="rack-frame"
            style={{
              gridColumn: 2,
              gridRow: `1 / span ${rack.height_u}`,
            }}
          >
            <div className="rack-frame-inner">
              <span className="rack-rail rack-rail--left" aria-hidden />
              <span className="rack-rail rack-rail--right" aria-hidden />
              <div
                className="rack-grid grid h-full w-full min-h-0"
                style={{ gridTemplateRows: rowTemplate }}
              >
                {slots.map((u) => {
                  const isOccupied = occupied.has(u)
                  const inPreview = previewRange?.has(u) ?? false
                  const canPlace =
                    !isOccupied &&
                    u >= placingHeight &&
                    canPlaceServer(rack, u, placingHeight, excludeServerId)
                  const slotClass = inPreview
                    ? 'rack-slot--preview'
                    : isOccupied
                      ? 'rack-slot--occupied'
                      : canPlace
                        ? 'rack-slot--free cursor-pointer'
                        : 'rack-slot--blocked'
                  return (
                    <div
                      key={`slot-${u}`}
                      className={`rack-slot ${slotClass}`}
                      style={{ gridRow: gridRowForU(rack.height_u, u) }}
                      onClick={() => {
                        if (canPlace) onSlotClick(u)
                      }}
                      onKeyDown={(e) => {
                        if (canPlace && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault()
                          onSlotClick(u)
                        }
                      }}
                      role={canPlace ? 'button' : undefined}
                      tabIndex={canPlace ? 0 : undefined}
                      title={
                        canPlace
                          ? `${ru.racks.uUnit} ${u}`
                          : isOccupied
                            ? ru.racks.slotOccupied
                            : undefined
                      }
                    />
                  )
                })}

                {rack.servers.map((server) => (
                  <div
                    key={server.id}
                    className="rack-server-cell animate-rack-place"
                    style={{
                      gridRow: `${serverStartRow(rack.height_u, server)} / span ${server.u_height}`,
                    }}
                  >
                    <ServerBlock
                      server={server}
                      compact={server.u_height === 1}
                      linkedCheckStatus={linkedCheckStatusByServer?.[server.id]}
                      onClick={() => onServerClick(server)}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        <p className="rack-viz-hint mt-3 text-center text-xs leading-relaxed text-muted">
          {ru.racks.emptySlots}
        </p>
      </div>
    </div>
  )
}

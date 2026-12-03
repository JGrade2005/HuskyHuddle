import { type CSSProperties, type ReactNode, useContext, useId } from 'react'
import { type FloorLevel, planTables, type Rect } from '../../services/floorPlans'
import type { GroupView } from '../../types/groupDiscovery'
import { MARKER_DESIGNS, type MarkerType } from '../../types/markerTypes'
import { minuteLabel, uconnMinute } from '../groups/MapTimeBar'
import { labelStyle, PlanSizeContext } from './fitLabel'

// Floor plan drawing and pins, shared by the floor plan page and the Create Group spot picker.

function box(rect: Rect): CSSProperties {
  return {
    left: `${rect.x1}%`,
    top: `${rect.y1}%`,
    width: `${rect.x2 - rect.x1}%`,
    height: `${rect.y2 - rect.y1}%`,
  }
}

// The normal size of room names, in pixels, as in floorplans.css. They shrink to fit their room.
const LARGEST = { small: 9, medium: 10.5, large: 12 }
// A Library area's border and padding on both sides.
const AREA_EDGE = 6

function LibraryAreas({ level }: { level: FloorLevel }) {
  const plan = useContext(PlanSizeContext)
  return (
    <>
      {level.floors.map((floor) => (
        <span
          key={`edge-${floor.x1}-${floor.y1}`}
          className="hh-area hh-area-floor hh-area-edge"
          style={box(floor)}
        />
      ))}
      {level.floors.map((floor) => (
        <span
          key={`fill-${floor.x1}-${floor.y1}`}
          className="hh-area hh-area-floor"
          style={box(floor)}
        />
      ))}
      {level.areas.map((area) => {
        const width = area.x2 - area.x1
        const height = area.y2 - area.y1
        const size = width * height > 300 ? 'large' : width * height > 90 ? 'medium' : 'small'
        return (
          <span
            key={`${area.kind}-${area.x1}-${area.y1}-${area.x2}-${area.y2}`}
            className={`hh-area hh-area-${area.kind} is-${size}`}
            style={box(area)}
          >
            {area.label && (
              <span
                style={labelStyle(plan, area.label, { width, height }, LARGEST[size], AREA_EDGE)}
              >
                {area.label}
              </span>
            )}
          </span>
        )
      })}
    </>
  )
}

function UnionAreas({ level }: { level: FloorLevel }) {
  const hatch = `hh-plan-hatch-${useId().replace(/:/g, '')}`
  const plan = useContext(PlanSizeContext)
  if (!level.svg) return null
  return (
    <>
      <svg
        className="hh-plan-svg"
        viewBox="0 0 1650 556"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <pattern
            id={hatch}
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect className="hh-hatch-back" width="8" height="8" />
            <rect className="hh-hatch-line" width="2" height="8" />
          </pattern>
        </defs>
        <path className="hh-svg-floor" d={level.svg.floor.fill} />
        <path className="hh-svg-floor-edge" d={level.svg.floor.edge} />
        {level.svg.shapes.map((shape) => (
          <g key={shape.fill} className={`hh-svg-${shape.kind}`}>
            <path
              className="hh-svg-fill"
              d={shape.fill}
              style={shape.kind === 'void' ? { fill: `url(#${hatch})` } : undefined}
            />
            <path className="hh-svg-edge" d={shape.edge} />
          </g>
        ))}
      </svg>
      {level.svg.labels.map((label) => (
        <span
          key={`${label.text}-${label.left}-${label.top}`}
          aria-hidden="true"
          className={`hh-plan-label hh-label-${label.kind} is-${label.size} ${label.vertical ? 'is-vertical' : ''}`}
          style={{
            left: `${label.left}%`,
            top: `${label.top}%`,
            maxWidth: `${label.width}%`,
            maxHeight: `${label.height}%`,
            ...labelStyle(plan, label.text, label, LARGEST[label.size], 2),
          }}
        >
          {label.text}
        </span>
      ))}
    </>
  )
}

export function PlanAreas({
  location,
  level,
  taken,
}: {
  location: string
  level: FloorLevel
  taken?: Set<string>
}) {
  return (
    <>
      {level.svg ? <UnionAreas level={level} /> : <LibraryAreas level={level} />}
      {planTables(location, level.code).map((table) => (
        <span
          key={table.code}
          className={`hh-plan-table ${table.isRoom ? 'is-room' : ''} ${taken?.has(table.code) ? 'is-taken' : ''}`}
          style={box(table)}
          aria-hidden="true"
        />
      ))}
    </>
  )
}

// The pixel marker on a plan, matching the campus map markers.
export function PlanMarker({
  type,
  tag,
  state = '',
  own = false,
  last = false,
}: {
  type: MarkerType
  tag: ReactNode
  state?: string
  own?: boolean
  last?: boolean
}) {
  const design = MARKER_DESIGNS[type]
  return (
    <span className={`hh-map-marker ${state}`}>
      {own && <span className="hh-marker-own">YOU</span>}
      <span
        className={`hh-pixel-marker hh-marker-${type}`}
        style={
          {
            '--hh-marker-color': design.color,
            '--hh-marker-glyph': design.glyphColor,
            '--hh-marker-tint': design.tint,
          } as CSSProperties
        }
      >
        <svg width="16" height="16" viewBox="0 0 8 8" aria-hidden="true">
          <path d={design.glyph} fill="currentColor" />
        </svg>
      </span>
      <span className={`hh-marker-tag ${last ? 'is-last' : ''}`}>{tag}</span>
    </span>
  )
}

// A group's pin. Groups that have not started at the chosen time get the dashed "soon" look and
// show their start time.
export function PlanPin({
  group,
  at,
  selected,
  onPick,
}: {
  group: GroupView
  at: number
  selected: boolean
  onPick: () => void
}) {
  const later = Date.parse(group.startsAt) > at
  const full = group.availableSpots === 0
  const start = minuteLabel(uconnMinute(Date.parse(group.startsAt)))
  return (
    <button
      type="button"
      className="hh-plan-pin"
      style={{ left: `${group.pinX}%`, top: `${group.pinY}%`, zIndex: selected ? 30 : 10 }}
      aria-pressed={selected}
      aria-label={`${MARKER_DESIGNS[group.markerType].label}: ${group.title}, ${full ? 'full' : `${group.availableSpots} open spots`}${later ? `, starts ${start}` : ', meeting now'}`}
      onClick={onPick}
    >
      <PlanMarker
        type={group.markerType}
        state={`${full ? 'is-full' : later ? 'is-soon' : ''} ${selected ? 'is-selected' : ''}`}
        own={group.viewer.isOrganizer}
        last={group.availableSpots === 1}
        tag={later && !full ? start.replace(/ [AP]M$/, '') : group.availableSpots}
      />
    </button>
  )
}

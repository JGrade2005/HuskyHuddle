import type { CSSProperties } from 'react'
import {
  MARKER_DESIGNS,
  MARKER_TYPES,
  type MarkerType,
  markerTypeOrDefault,
} from '../../types/markerTypes'

export function markerStyle(type?: MarkerType): CSSProperties {
  const design = MARKER_DESIGNS[markerTypeOrDefault(type)]
  return {
    '--hh-marker-color': design.color,
    '--hh-marker-glyph': design.glyphColor,
    '--hh-marker-tint': design.tint,
  } as CSSProperties
}

export function MarkerGlyph({ type }: { type?: MarkerType }) {
  const value = markerTypeOrDefault(type)
  return (
    <span
      className={`hh-pixel-marker hh-marker-${value}`}
      style={markerStyle(value)}
      aria-hidden="true"
    >
      <svg width="16" height="16" viewBox="0 0 8 8" aria-hidden="true">
        <path d={MARKER_DESIGNS[value].glyph} fill="currentColor" />
      </svg>
    </span>
  )
}

export function MarkerBadge({ type }: { type?: MarkerType }) {
  const value = markerTypeOrDefault(type)
  return (
    <span className="hh-marker-badge" style={markerStyle(value)}>
      {MARKER_DESIGNS[value].label}
    </span>
  )
}

export default function MarkerGuide({
  compact = false,
  heading = 'Read the map at a glance',
}: {
  compact?: boolean
  heading?: string
}) {
  return (
    <section
      className={compact ? 'hh-marker-legend' : 'hh-marker-guide'}
      aria-label="Marker design guide"
    >
      <h2>{compact ? 'Legend' : heading}</h2>
      {!compact && (
        <p className="hh-hint">
          Every group picks a marker type, so you know the vibe before you walk over.
        </p>
      )}
      <div className="hh-marker-types">
        {MARKER_TYPES.map((key) => (
          <div key={key}>
            <MarkerGlyph type={key} />
            <div>
              <strong>{MARKER_DESIGNS[key].label}</strong>
              {!compact && <p>{MARKER_DESIGNS[key].description}</p>}
            </div>
          </div>
        ))}
      </div>
      {compact && (
        <p className="hh-hint">
          Marker types identify study style. Type filtering is not available yet.
        </p>
      )}
      {compact && (
        <div className="hh-marker-state-key">
          <span>Open-spots tag</span>
          <span>Dashed: starts within 2 hours</span>
          <span>Grey: full, still viewable</span>
          <span>Double ring: selected</span>
          <span>YOU: your own group</span>
          <span>Stack: several groups in a building</span>
        </div>
      )}
    </section>
  )
}

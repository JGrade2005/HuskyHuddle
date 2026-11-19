import { DEFAULT_MARKER_TYPE, MARKER_DESIGNS, type MarkerType } from '../types/markerTypes.ts'

// Only static glyphs and numeric/Intl-generated tags enter Leaflet's HTML icon.
export function markerMarkup({
  seats,
  count,
  selected,
  own,
  soon,
  type = DEFAULT_MARKER_TYPE,
}: {
  seats: number
  count: number
  selected: boolean
  own: boolean
  soon: string
  type?: MarkerType
}) {
  const design = MARKER_DESIGNS[type]
  return `<span class="hh-map-marker ${seats === 0 ? 'is-full' : soon ? 'is-soon' : ''} ${selected ? 'is-selected' : ''} ${count > 1 ? 'is-stacked' : ''}">${own ? '<span class="hh-marker-own">YOU</span>' : ''}<span class="hh-pixel-marker hh-marker-${type}" style="--hh-marker-color:${design.color};--hh-marker-glyph:${design.glyphColor};--hh-marker-tint:${design.tint}"><svg width="16" height="16" viewBox="0 0 8 8" aria-hidden="true"><path d="${design.glyph}" fill="currentColor"/></svg></span><span class="hh-marker-tag ${seats === 1 ? 'is-last' : ''}">${count > 1 ? `${count} groups` : soon && seats > 0 ? soon : seats}</span></span>`
}

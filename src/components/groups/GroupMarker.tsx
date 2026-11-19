export const MARKER_DESIGNS = {
  quiet: {
    label: 'Quiet study',
    color: '#2f4fb5',
    glyphColor: '#fff',
    glyph: 'M0 1h3v5H0z M5 1h3v5H5z M3 2h2v5H3z',
    description: 'Heads down, headphones on. Company without the talking.',
  },
  talk: {
    label: 'Group discussion',
    color: '#f59a23',
    glyphColor: '#18223c',
    glyph: 'M0 0h8v5H0z M1 5h2v1H1z M1 6h1v1H1z',
    description: 'Talk through problem sets and compare answers out loud.',
  },
  exam: {
    label: 'Exam review',
    color: '#d6336c',
    glyphColor: '#fff',
    glyph: 'M4 0h2v1H4z M3 1h2v1H3z M2 2h2v1H2z M1 3h6v1H1z M4 4h2v1H4z M3 5h2v1H3z M2 6h2v1H2z',
    description: 'Focused prep for one exam, usually in the days before it.',
  },
  help: {
    label: 'Homework help',
    color: '#0e8a7b',
    glyphColor: '#fff',
    glyph: 'M2 0h4v1H2z M1 1h2v1H1z M5 1h2v1H5z M5 2h2v1H5z M4 3h2v1H4z M3 4h2v1H3z M3 6h2v1H3z',
    description: 'Stuck on something? Ask, or sit down and help someone else.',
  },
} as const

export function MarkerGlyph({ type = 'quiet' }: { type?: keyof typeof MARKER_DESIGNS }) {
  const design = MARKER_DESIGNS[type]
  return (
    <span className={`hh-pixel-marker hh-marker-${type}`} aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 8 8" aria-hidden="true">
        <path d={design.glyph} fill={design.glyphColor} />
      </svg>
    </span>
  )
}

// Only static glyphs and numeric/Intl-generated tags enter Leaflet's HTML icon.
export function markerMarkup({
  seats,
  count,
  selected,
  own,
  soon,
}: {
  seats: number
  count: number
  selected: boolean
  own: boolean
  soon: string
}) {
  return `<span class="hh-map-marker ${seats === 0 ? 'is-full' : soon ? 'is-soon' : ''} ${selected ? 'is-selected' : ''} ${count > 1 ? 'is-stacked' : ''}">${own ? '<span class="hh-marker-own">YOU</span>' : ''}<span class="hh-pixel-marker"><svg width="16" height="16" viewBox="0 0 8 8" aria-hidden="true"><path d="${MARKER_DESIGNS.quiet.glyph}" fill="currentColor"/></svg></span><span class="hh-marker-tag ${seats === 1 ? 'is-last' : ''}">${count > 1 ? `${count} groups` : soon && seats > 0 ? soon : seats}</span></span>`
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
          The original marker designs. Type selection is planned; current groups use the blue study
          marker.
        </p>
      )}
      <div className="hh-marker-types">
        {Object.entries(MARKER_DESIGNS).map(([key, design]) => (
          <div key={key}>
            <MarkerGlyph type={key as keyof typeof MARKER_DESIGNS} />
            <div>
              <strong>{design.label}</strong>
              {!compact && <p>{design.description}</p>}
            </div>
          </div>
        ))}
      </div>
      {compact && (
        <p className="hh-hint">
          Type colors are a design reference; type filtering is not available yet.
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

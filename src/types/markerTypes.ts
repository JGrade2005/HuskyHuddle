export const MARKER_DESIGNS = {
  quiet: {
    label: 'Quiet study',
    color: '#2f4fb5',
    tint: '#e3e9fa',
    glyphColor: '#fff',
    glyph: 'M0 1h3v5H0z M5 1h3v5H5z M3 2h2v5H3z',
    description: 'Heads down, headphones on. Company without the talking.',
  },
  talk: {
    label: 'Group discussion',
    color: '#f59a23',
    tint: '#fdebd2',
    glyphColor: '#18223c',
    glyph: 'M0 0h8v5H0z M1 5h2v1H1z M1 6h1v1H1z',
    description: 'Talk through problem sets and compare answers out loud.',
  },
  exam: {
    label: 'Exam review',
    color: '#d6336c',
    tint: '#fbe1ea',
    glyphColor: '#fff',
    glyph: 'M4 0h2v1H4z M3 1h2v1H3z M2 2h2v1H2z M1 3h6v1H1z M4 4h2v1H4z M3 5h2v1H3z M2 6h2v1H2z',
    description: 'Focused prep for one exam, usually in the days before it.',
  },
  help: {
    label: 'Homework help',
    color: '#0e8a7b',
    tint: '#d8f0ec',
    glyphColor: '#fff',
    glyph: 'M2 0h4v1H2z M1 1h2v1H1z M5 1h2v1H5z M5 2h2v1H5z M4 3h2v1H4z M3 4h2v1H3z M3 6h2v1H3z',
    description: 'Stuck on something? Ask, or sit down and help someone else.',
  },
} as const

export type MarkerType = keyof typeof MARKER_DESIGNS
export const DEFAULT_MARKER_TYPE: MarkerType = 'quiet'
export const MARKER_TYPES = Object.keys(MARKER_DESIGNS) as MarkerType[]

export function isMarkerType(value: unknown): value is MarkerType {
  return typeof value === 'string' && Object.hasOwn(MARKER_DESIGNS, value)
}

export function markerTypeOrDefault(value: unknown): MarkerType {
  return isMarkerType(value) ? value : DEFAULT_MARKER_TYPE
}

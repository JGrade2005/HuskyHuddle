import { MARKER_DESIGNS, MARKER_TYPES, type MarkerType } from '../../types/markerTypes'
import { MarkerGlyph, markerStyle } from './GroupMarker'

export default function MarkerTypeSelector({
  value,
  onChange,
  disabled = false,
  error,
}: {
  value: MarkerType
  onChange: (type: MarkerType) => void
  disabled?: boolean
  error?: string
}) {
  return (
    <fieldset
      className="hh-editor-section hh-marker-selector"
      disabled={disabled}
      aria-describedby={error ? 'marker-type-error' : undefined}
    >
      <legend>Marker type</legend>
      <div className="hh-marker-types">
        {MARKER_TYPES.map((type) => (
          <label key={type} className="hh-marker-choice" style={markerStyle(type)}>
            <input
              type="radio"
              className="hh-marker-radio"
              name="markerType"
              value={type}
              checked={value === type}
              onChange={() => onChange(type)}
              required
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'marker-type-error' : undefined}
            />
            <MarkerGlyph type={type} />
            <span>
              <strong>{MARKER_DESIGNS[type].label}</strong>
              <span className="hh-marker-choice-description">
                {MARKER_DESIGNS[type].description}
              </span>
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p className="hh-field-error" id="marker-type-error">
          {error}
        </p>
      )}
    </fieldset>
  )
}

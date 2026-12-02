import ThemePicker from '../components/ui/ThemePicker'
import { MAP_STYLES, type MapStyle, setMapStyle, useMapStyle } from '../settings/preferences'

// Small static pictures of each map style. They use the same theme colours as the real maps.
function MapPreview({ style }: { style: MapStyle }) {
  if (style === 'pixel')
    return (
      <svg className="hh-pixel-map" viewBox="0 0 120 72" aria-hidden="true">
        <path className="hh-px-ground" d="M0 0H120V72H0Z" />
        <path className="hh-px-green" d="M0 44h40v28H0zM76 0h44v20H76z" />
        <path className="hh-px-water" d="M88 36h24v16H88zM92 32h16v4H92zM92 52h12v4H92z" />
        <path className="hh-px-road hh-px-major" d="M0 30L120 22" />
        <path className="hh-px-road hh-px-path" d="M20 72L60 30M60 30L110 72" />
        <path
          className="hh-px-shadow"
          d="M14 6h28v16H14zM50 40h20v20H50zM70 48h8v12h-8z"
          transform="translate(2 2)"
        />
        <path className="hh-px-building" d="M14 6h28v16H14zM50 40h20v20H50zM70 48h8v12h-8z" />
      </svg>
    )
  return (
    <svg className="hh-osm-preview" viewBox="0 0 120 72" aria-hidden="true">
      <path className="hh-osm-ground" d="M0 0H120V72H0Z" />
      <path className="hh-osm-green" d="M0 46C12 42 30 44 40 52V72H0Z" />
      <path className="hh-osm-water" d="M90 34c10-4 22 2 20 12s-16 12-24 6-6-14 4-18z" />
      <path className="hh-osm-road is-major" d="M0 31C40 26 80 24 120 20" />
      <path className="hh-osm-road" d="M20 72C30 52 46 38 60 29M60 29c18 12 36 26 50 43" />
      <path className="hh-osm-building" d="M15 7l26 2-1 13-26-2zM50 40l20 1-1 20-20-1z" />
    </svg>
  )
}

export default function SettingsPage() {
  const mapStyle = useMapStyle()
  return (
    <>
      <div className="hh-page-intro">
        <h1>Settings</h1>
        <p>These settings are saved in this browser only, so other devices keep their own.</p>
      </div>
      <div className="hh-settings">
        <section className="hh-card hh-settings-section" aria-labelledby="settings-theme-heading">
          <h2 id="settings-theme-heading">Theme</h2>
          <p className="hh-hint">
            Colours for every page and both maps. Every theme keeps text readable.
          </p>
          <ThemePicker legend="Theme" hideLegend />
        </section>
        <section className="hh-card hh-settings-section" aria-labelledby="settings-map-heading">
          <h2 id="settings-map-heading">Campus map</h2>
          <p className="hh-hint">Used on the Map page and the map on Home.</p>
          <fieldset className="hh-map-style-picker">
            <legend className="hh-visually-hidden">Map style</legend>
            {MAP_STYLES.map((option) => (
              <label key={option.id} className="hh-map-style-option">
                <input
                  type="radio"
                  name="map-style"
                  value={option.id}
                  checked={mapStyle === option.id}
                  onChange={() => setMapStyle(option.id)}
                />
                <MapPreview style={option.id} />
                <strong>{option.label}</strong>
                <span>{option.description}</span>
              </label>
            ))}
          </fieldset>
          <a className="hh-button hh-button-secondary" href="#/map">
            Open the map
          </a>
        </section>
      </div>
    </>
  )
}

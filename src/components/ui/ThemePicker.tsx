import { setTheme, THEMES, useTheme } from '../../settings/preferences'

export default function ThemePicker({
  legend = 'Theme',
  hideLegend = false,
}: {
  legend?: string
  hideLegend?: boolean
}) {
  const theme = useTheme()
  return (
    <fieldset className="hh-theme-picker">
      <legend className={hideLegend ? 'hh-visually-hidden' : undefined}>{legend}</legend>
      {THEMES.map((option) => (
        <button
          type="button"
          key={option.id}
          aria-pressed={theme === option.id}
          onClick={() => setTheme(option.id)}
        >
          <span className="hh-theme-swatch" aria-hidden="true">
            {option.swatch.map((color) => (
              <span key={color} style={{ background: color }} />
            ))}
          </span>
          {option.label}
        </button>
      ))}
    </fieldset>
  )
}

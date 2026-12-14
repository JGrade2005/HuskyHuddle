import { useSyncExternalStore } from 'react'

// Settings page preferences. They belong to this browser, not to an account, so they live in
// localStorage and never in a profile. Other tabs pick up changes through the storage event.

export const THEMES = [
  { id: 'classic', label: 'Classic', swatch: ['#f4f6fb', '#2f4fb5', '#18223c'] },
  { id: 'warm', label: 'Warm', swatch: ['#faf6ef', '#2f4fb5', '#f08c2e'] },
  { id: 'dark', label: 'Dark', swatch: ['#0e1424', '#8ea8ff', '#e6ecf8'] },
  { id: 'ultralight', label: 'Ultralight', swatch: ['#ffffff', '#2f4fb5', '#c3cbda'] },
  { id: 'pastel', label: 'Pastel', swatch: ['#fbf7ff', '#5651c9', '#f6b26b'] },
] as const

export const MAP_STYLES = [
  {
    id: 'pixel',
    label: 'Pixel campus map',
    description:
      'Drawn in the Husky Huddle pixel style from OpenStreetMap data. Colours follow your theme.',
  },
  {
    id: 'osm',
    label: 'OpenStreetMap',
    description:
      'Street map tiles with every road and building name, tinted to match your theme. Needs a connection to the OpenStreetMap tile servers.',
  },
] as const

export type ThemeId = (typeof THEMES)[number]['id']
export type MapStyle = (typeof MAP_STYLES)[number]['id']

// index.html reads the theme key too, so the saved theme applies before the app script loads.
export const THEME_STORAGE_KEY = 'husky-huddle-theme'
export const MAP_STYLE_STORAGE_KEY = 'husky-huddle-map-style'

function preference<T extends string>(
  key: string,
  values: readonly T[],
  fallback: T,
  apply: (value: T) => void = () => {},
) {
  const listeners = new Set<() => void>()
  let current = fallback
  const read = () => {
    try {
      const saved = localStorage.getItem(key)
      return values.find((value) => value === saved) ?? fallback
    } catch {
      return fallback
    }
  }
  const notify = () => {
    for (const listener of listeners) listener()
  }
  return {
    key,
    get: () => current,
    load() {
      current = read()
      apply(current)
      notify()
    },
    set(value: T) {
      current = value
      apply(value)
      try {
        localStorage.setItem(key, value)
      } catch {
        /* Storage can be blocked. The choice still applies until the page reloads. */
      }
      notify()
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

const theme = preference<ThemeId>(
  THEME_STORAGE_KEY,
  THEMES.map((option) => option.id),
  'classic',
  (value) => {
    if (value === 'classic') document.documentElement.removeAttribute('data-hh-theme')
    else document.documentElement.setAttribute('data-hh-theme', value)
  },
)

const mapStyle = preference<MapStyle>(
  MAP_STYLE_STORAGE_KEY,
  MAP_STYLES.map((option) => option.id),
  'pixel',
)

export function startPreferences() {
  theme.load()
  mapStyle.load()
  window.addEventListener('storage', (event) => {
    if (event.key === theme.key || event.key === null) theme.load()
    if (event.key === mapStyle.key || event.key === null) mapStyle.load()
  })
}

export const setTheme = (value: ThemeId) => theme.set(value)
export const setMapStyle = (value: MapStyle) => mapStyle.set(value)

export function useTheme() {
  return useSyncExternalStore(theme.subscribe, theme.get)
}

export function useMapStyle() {
  return useSyncExternalStore(mapStyle.subscribe, mapStyle.get)
}

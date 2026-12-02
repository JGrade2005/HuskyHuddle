import type { CampusLocation } from '../types/location'
import { authenticatedFetch } from './api.ts'
import { LOCAL_LOCATIONS } from './locations.ts'

export type GroupsSource = 'local' | 'api'

// Where groups and locations come from. Defaults to the browser-local store until the group
// endpoints are connected (docs/planning/API.md). Set VITE_GROUPS_SOURCE=api to use the API.
export function groupsSource(value: unknown = import.meta.env?.VITE_GROUPS_SOURCE): GroupsSource {
  return typeof value === 'string' && value.trim().toLowerCase() === 'api' ? 'api' : 'local'
}

export class LocationApiError extends Error {
  code: string

  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

const unavailable = () =>
  new LocationApiError(
    'locations_unavailable',
    'Campus locations could not be loaded. Please try again.',
  )

function isLocation(value: unknown): value is CampusLocation {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return (
    typeof item.id === 'string' &&
    item.id.length > 0 &&
    typeof item.name === 'string' &&
    item.name.length > 0 &&
    typeof item.latitude === 'number' &&
    Number.isFinite(item.latitude) &&
    typeof item.longitude === 'number' &&
    Number.isFinite(item.longitude) &&
    typeof item.details === 'string' &&
    (item.hoursUrl === null || typeof item.hoursUrl === 'string')
  )
}

export function createLocationService(request = authenticatedFetch) {
  return {
    async list(): Promise<CampusLocation[]> {
      let body: unknown
      let response: Response
      try {
        response = await request('/api/locations')
        body = await response.json()
      } catch {
        throw unavailable()
      }
      if (!response.ok) {
        const error = (body as { error?: { code?: unknown; message?: unknown } } | null)?.error
        throw new LocationApiError(
          typeof error?.code === 'string' ? error.code : 'locations_unavailable',
          typeof error?.message === 'string' ? error.message : unavailable().message,
        )
      }
      if (!Array.isArray(body) || !body.every(isLocation)) throw unavailable()
      // Copy only the known fields so unexpected response data never reaches the UI.
      return body.map(({ id, name, latitude, longitude, details, hoursUrl }) => ({
        id,
        name,
        latitude,
        longitude,
        details,
        hoursUrl,
      }))
    },
  }
}

// Loads locations once and shares the result. A failed load is not cached, so retry works.
export function createLocationLoader(
  source: GroupsSource,
  service: { list: () => Promise<CampusLocation[]> } = createLocationService(),
) {
  let pending: Promise<CampusLocation[]> | null = null
  return {
    load(): Promise<CampusLocation[]> {
      if (source === 'local') return Promise.resolve([...LOCAL_LOCATIONS])
      pending ??= service.list().catch((error: unknown) => {
        pending = null
        throw error
      })
      return pending
    },
  }
}

export const locationLoader = createLocationLoader(groupsSource())

import type { Pool } from 'pg'

// Response shape for GET /api/locations (docs/planning/API.md, section 4).
export interface CampusLocation {
  id: string
  name: string
  latitude: number
  longitude: number
  details: string
  hoursUrl: string | null
}

interface LocationRow {
  id: string
  name: string
  latitude: number
  longitude: number
  details: string
  hours_url: string | null
}

export interface LocationRepository {
  list: () => Promise<CampusLocation[]>
}

function fromRow(row: LocationRow): CampusLocation {
  return {
    id: row.id,
    name: row.name,
    latitude: row.latitude,
    longitude: row.longitude,
    details: row.details,
    hoursUrl: row.hours_url,
  }
}

export function createLocationRepository(pool: Pool): LocationRepository {
  return {
    async list() {
      // Inactive locations stay in the table for existing groups but are not offered.
      const result = await pool.query<LocationRow>(
        `select id, name, latitude, longitude, details, hours_url
         from public.study_locations
         where is_active
         order by name`,
      )
      return result.rows.map(fromRow)
    },
  }
}

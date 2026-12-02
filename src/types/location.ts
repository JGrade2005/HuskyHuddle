// A campus meeting place, as returned by GET /api/locations (docs/planning/API.md, section 4).
export interface CampusLocation {
  id: string
  name: string
  latitude: number
  longitude: number
  details: string
  hoursUrl: string | null
}

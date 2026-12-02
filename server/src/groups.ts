import type { PoolClient } from 'pg'

// A pool or a single client (tests run queries inside a transaction that is rolled back).
type Queryable = Pick<PoolClient, 'query'>

export type TimeOfDay = 'morning' | 'afternoon' | 'evening'

export interface GroupFilters {
  q?: string
  location?: string
  from?: string
  to?: string
  timeOfDay?: TimeOfDay
  hasSpots: boolean
  mine: boolean
}

// Response shape for group endpoints (docs/planning/API.md, section 5). No emails, account ids,
// or member id lists, so other students' identities are never exposed.
export interface GroupResponse {
  id: string
  markerType: string
  title: string
  course: string
  description: string
  location: { id: string; name: string }
  roomSpot: string | null
  startsAt: string
  endsAt: string
  capacity: number
  memberCount: number
  availableSpots: number
  status: 'upcoming' | 'cancelled' | 'expired'
  organizer: { displayName: string }
  viewer: { isMember: boolean; isOrganizer: boolean }
  // Only on GET /api/groups/:id, and only when the viewer is a current member.
  members?: { displayName: string; isOrganizer: boolean }[]
}

export interface GroupRepository {
  hasProfile: (viewerId: string) => Promise<boolean>
  list: (viewerId: string, filters: GroupFilters) => Promise<GroupResponse[]>
  // Returns null when the group does not exist or is hidden from this viewer.
  get: (viewerId: string, groupId: string) => Promise<GroupResponse | null>
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export class GroupValidationError extends Error {
  fields: Record<string, string>

  constructor(fields: Record<string, string>) {
    super('Some filters are invalid.')
    this.fields = fields
  }
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/
const TIMES_OF_DAY: readonly TimeOfDay[] = ['morning', 'afternoon', 'evening']
export const GROUP_LIST_LIMIT = 100

// Validates GET /api/groups query parameters. Unknown parameters are ignored.
export function parseGroupFilters(query: Record<string, unknown>): GroupFilters {
  const fields: Record<string, string> = {}
  const filters: GroupFilters = { hasSpots: false, mine: false }
  const text = (key: string): string | undefined => {
    const value = query[key]
    if (value === undefined) return undefined
    if (typeof value !== 'string') {
      fields[key] = 'Send this filter once, as text.'
      return undefined
    }
    return value.trim() || undefined
  }

  const q = text('q')
  if (q !== undefined) {
    if (q.length > 100) fields.q = 'Use at most 100 characters.'
    else filters.q = q
  }

  const location = text('location')
  if (location !== undefined) {
    if (!SLUG.test(location)) fields.location = 'Choose a listed location.'
    else filters.location = location
  }

  for (const key of ['from', 'to'] as const) {
    const value = text(key)
    if (value === undefined) continue
    const time = Date.parse(value)
    if (!ISO_TIME.test(value) || !Number.isFinite(time)) fields[key] = 'Use an ISO 8601 time.'
    else filters[key] = new Date(time).toISOString()
  }
  if (filters.from && filters.to && filters.from >= filters.to)
    fields.to = 'The end of the range must be after the start.'

  const timeOfDay = text('timeOfDay')
  if (timeOfDay !== undefined) {
    if (!TIMES_OF_DAY.includes(timeOfDay as TimeOfDay))
      fields.timeOfDay = 'Choose morning, afternoon, or evening.'
    else filters.timeOfDay = timeOfDay as TimeOfDay
  }

  for (const key of ['hasSpots', 'mine'] as const) {
    const value = text(key)
    if (value === undefined) continue
    if (value !== 'true' && value !== 'false') fields[key] = 'Use true or false.'
    else filters[key] = value === 'true'
  }

  if (Object.keys(fields).length) throw new GroupValidationError(fields)
  return filters
}

// Escapes LIKE wildcards so a search for "%" or "_" matches those characters literally.
function likePattern(value: string): string {
  return `%${value.replace(/[\\%_]/g, (character) => `\\${character}`)}%`
}

interface GroupRow {
  id: string
  marker_type: string
  title: string
  course: string
  description: string
  location_id: string
  location_name: string
  room_spot: string | null
  starts_at: Date
  ends_at: Date
  capacity: number
  member_count: number
  open_spots: number
  api_status: GroupResponse['status']
  organizer_name: string
  is_organizer: boolean
  is_member: boolean
}

// $1 is always the viewer's account id, taken from the verified token.
const SELECT_GROUPS = `
  select s.id, s.marker_type, s.title, s.course, s.description,
         s.location_id, l.name as location_name, s.room_spot,
         s.starts_at, s.ends_at, s.capacity, s.member_count, s.open_spots, s.api_status,
         p.display_name as organizer_name,
         (s.organizer_id = $1) as is_organizer,
         exists (
           select 1 from public.memberships m
           where m.group_id = s.id and m.profile_id = $1
         ) as is_member
  from public.study_group_summaries s
  join public.study_locations l on l.id = s.location_id
  join public.profiles p on p.id = s.organizer_id`

function fromRow(row: GroupRow): GroupResponse {
  return {
    id: row.id,
    markerType: row.marker_type,
    title: row.title,
    course: row.course,
    description: row.description,
    location: { id: row.location_id, name: row.location_name },
    roomSpot: row.room_spot,
    startsAt: row.starts_at.toISOString(),
    endsAt: row.ends_at.toISOString(),
    capacity: row.capacity,
    memberCount: row.member_count,
    availableSpots: row.open_spots,
    status: row.api_status,
    organizer: { displayName: row.organizer_name },
    viewer: { isMember: row.is_member, isOrganizer: row.is_organizer },
  }
}

export function createGroupRepository(db: Queryable): GroupRepository {
  return {
    async hasProfile(viewerId) {
      const result = await db.query('select 1 from public.profiles where id = $1', [viewerId])
      return result.rowCount === 1
    },

    async list(viewerId, filters) {
      const params: unknown[] = [viewerId]
      const add = (value: unknown) => {
        params.push(value)
        return `$${params.length}`
      }
      const where = [
        // Discovery shows upcoming groups only. "My groups" keeps cancelled and expired ones.
        filters.mine
          ? 'exists (select 1 from public.memberships m where m.group_id = s.id and m.profile_id = $1)'
          : `s.api_status = 'upcoming'`,
      ]
      if (filters.q) {
        const pattern = add(likePattern(filters.q))
        const compact = add(likePattern(filters.q.replace(/\s+/g, '')))
        where.push(
          `(s.title ilike ${pattern} escape '\\' or s.course ilike ${pattern} escape '\\'
            or s.description ilike ${pattern} escape '\\'
            or replace(s.course, ' ', '') ilike ${compact} escape '\\')`,
        )
      }
      if (filters.location) where.push(`s.location_id = ${add(filters.location)}`)
      if (filters.from) where.push(`s.starts_at >= ${add(filters.from)}::timestamptz`)
      if (filters.to) where.push(`s.starts_at < ${add(filters.to)}::timestamptz`)
      if (filters.timeOfDay) {
        const hour = `extract(hour from s.starts_at at time zone 'America/New_York')`
        where.push(
          filters.timeOfDay === 'morning'
            ? `${hour} < 12`
            : filters.timeOfDay === 'afternoon'
              ? `${hour} between 12 and 16`
              : `${hour} >= 17`,
        )
      }
      if (filters.hasSpots) where.push('s.open_spots > 0')

      const result = await db.query<GroupRow>(
        `${SELECT_GROUPS}
         where ${where.join(' and ')}
         order by s.starts_at, s.id
         limit ${GROUP_LIST_LIMIT}`,
        params,
      )
      return result.rows.map(fromRow)
    },

    async get(viewerId, groupId) {
      // A malformed id cannot match a group. Checking first avoids a database cast error.
      if (!UUID.test(groupId)) return null
      const result = await db.query<GroupRow>(`${SELECT_GROUPS} where s.id = $2`, [
        viewerId,
        groupId,
      ])
      const row = result.rows[0]
      if (!row) return null
      // Cancelled and expired groups are visible to current members only (mvp.md, Visibility).
      // Everyone else, including former members, gets the same answer as a missing group.
      if (row.api_status !== 'upcoming' && !row.is_member) return null
      const group = fromRow(row)
      if (!row.is_member) return group

      try {
        // group_roster checks membership again and returns display names only.
        const roster = await db.query<{ display_name: string; is_organizer: boolean }>(
          'select display_name, is_organizer from public.group_roster($1, $2)',
          [viewerId, groupId],
        )
        group.members = roster.rows.map((member) => ({
          displayName: member.display_name,
          isOrganizer: member.is_organizer,
        }))
        return group
      } catch (error) {
        // The viewer left between the two queries: answer as a non-member would see it.
        if (isNotFound(error)) {
          if (group.status !== 'upcoming') return null
          group.viewer = { ...group.viewer, isMember: false }
          return group
        }
        throw error
      }
    },
  }
}

// Database functions raise SQLSTATE P0001 with the API error code as the message.
function isNotFound(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const { code, message } = error as { code?: unknown; message?: unknown }
  return code === 'P0001' && message === 'not_found'
}

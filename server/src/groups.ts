import type { PoolClient } from 'pg'
// Plain data and checks shared with the frontend. It must stay free of browser and Vite code.
import { FLOOR_PLANS, findLevel, placePin } from '../../src/services/floorPlans.ts'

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
  // All three are null when the group has no pin on a floor plan.
  floor: string | null
  pinX: number | null
  pinY: number | null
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
  create: (viewerId: string, input: NewGroupInput) => Promise<GroupResponse>
  // Writes to an existing group return null for a malformed id. Missing or hidden groups raise not_found.
  update: (viewerId: string, groupId: string, edits: GroupEdits) => Promise<GroupResponse | null>
  cancel: (viewerId: string, groupId: string) => Promise<GroupResponse | null>
  join: (viewerId: string, groupId: string) => Promise<GroupResponse | null>
  leave: (viewerId: string, groupId: string) => Promise<GroupResponse | null>
}

// Fields an organizer can change. Meeting time, building, and spot are fixed after creation.
export interface GroupEdits {
  title?: string
  course?: string
  description?: string
  capacity?: number
  markerType?: MarkerType
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export class GroupValidationError extends Error {
  fields: Record<string, string>

  constructor(fields: Record<string, string>, message = 'Some filters are invalid.') {
    super(message)
    this.fields = fields
  }
}

export const MARKER_TYPES = ['quiet', 'talk', 'exam', 'help'] as const
export type MarkerType = (typeof MARKER_TYPES)[number]

export interface NewGroupInput {
  markerType: MarkerType
  title: string
  course: string
  description: string
  locationId: string
  roomSpot: string | null
  startsAt: string
  endsAt: string
  capacity: number
  // Required in buildings with a floor plan, where groups meet at a table or in open seating. The
  // table comes from the pin, never the request, and is null in open seating.
  pin?: { floor: string; x: number; y: number; tableCode: string | null }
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

// Field messages match the frontend's validateGroupInput (src/services/localGroupStore.ts).
const MESSAGES = {
  title: 'Enter a group title between 1 and 80 characters.',
  course: 'Enter a course or subject between 1 and 40 characters.',
  description: 'Keep the description to 500 characters.',
  locationId: 'Choose a listed campus location.',
  roomSpot: 'Keep the spot inside the building to 80 characters.',
  startsAt: 'Enter a valid meeting start date and time.',
  startsInPast: 'Choose a start time in the future.',
  endsAt: 'Enter a valid meeting end date and time.',
  endsBeforeStart: 'The end time must be after the start time.',
  capacity: 'Choose a whole-number capacity from 2 to 50, including you.',
  markerType: 'Choose a listed marker type.',
  noPlan: 'This building has no floor plan.',
  floor: 'Choose a listed floor for this building.',
  pin: 'Send a floor and a pin together.',
  table: 'Choose a table or a spot in open seating on the floor plan.',
}

const CREATE_FIELDS = new Set([
  'markerType',
  'title',
  'course',
  'description',
  'locationId',
  'roomSpot',
  'floor',
  'pinX',
  'pinY',
  'startsAt',
  'endsAt',
  'capacity',
])

function requireObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw new GroupValidationError(
      { body: 'Send a JSON object with the group fields.' },
      'Some fields are invalid.',
    )
  return body as Record<string, unknown>
}

// Trimmed text between min and max characters, or undefined when invalid.
function boundedText(value: unknown, min: number, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  return text.length >= min && text.length <= max ? text : undefined
}

function validCapacity(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 2 && value <= 50
}

function isoTime(value: unknown): number | undefined {
  if (typeof value !== 'string' || !ISO_TIME.test(value)) return undefined
  const time = Date.parse(value)
  return Number.isFinite(time) ? time : undefined
}

// Checks that a pin is on a table and moves it to the table's middle. Returns undefined when the
// building has no floor plan or the pin is missing or invalid; problems are added to fields.
function parsePin(
  input: Record<string, unknown>,
  locationId: string | undefined,
  fields: Record<string, string>,
): NewGroupInput['pin'] {
  const { floor, pinX, pinY } = input
  const plan = FLOOR_PLANS.find((entry) => entry.locationId === locationId)
  if ([floor, pinX, pinY].every((value) => value === undefined || value === null)) {
    if (plan) fields.floor = MESSAGES.table
    return undefined
  }
  if (
    typeof floor !== 'string' ||
    typeof pinX !== 'number' ||
    typeof pinY !== 'number' ||
    !Number.isFinite(pinX) ||
    !Number.isFinite(pinY)
  ) {
    fields.floor = MESSAGES.pin
    return undefined
  }
  if (!locationId) return undefined
  if (!plan || !findLevel(plan, floor)) {
    fields.floor = plan ? MESSAGES.floor : MESSAGES.noPlan
    return undefined
  }
  const round = (value: number) => Math.round(value * 10) / 10
  const spot = placePin(plan.location, floor, round(pinX), round(pinY))
  if (!spot.check.ok) {
    fields.floor = `The pin cannot go there. ${spot.check.reason}`
    return undefined
  }
  return { floor, x: spot.x, y: spot.y, tableCode: spot.table?.code ?? null }
}

// Validates a POST /api/groups body. The organizer is never taken from the body.
export function parseCreateGroup(body: unknown, now = Date.now()): NewGroupInput {
  const input = requireObject(body)
  const fields: Record<string, string> = {}
  for (const key of Object.keys(input))
    if (!CREATE_FIELDS.has(key)) fields[key] = 'This field is not accepted.'

  const title = boundedText(input.title, 1, 80)
  if (title === undefined) fields.title = MESSAGES.title
  const course = boundedText(input.course, 1, 40)
  if (course === undefined) fields.course = MESSAGES.course

  let description = ''
  if (input.description !== undefined && input.description !== null) {
    const text = boundedText(input.description, 0, 500)
    if (text === undefined) fields.description = MESSAGES.description
    else description = text
  }

  const locationId =
    typeof input.locationId === 'string' && SLUG.test(input.locationId)
      ? input.locationId
      : undefined
  if (locationId === undefined) fields.locationId = MESSAGES.locationId

  let roomSpot: string | null = null
  if (input.roomSpot !== undefined && input.roomSpot !== null && input.roomSpot !== '') {
    const text = boundedText(input.roomSpot, 0, 80)
    if (text === undefined) fields.roomSpot = MESSAGES.roomSpot
    else roomSpot = text || null
  }

  const pin = parsePin(input, locationId, fields)

  const starts = isoTime(input.startsAt)
  if (starts === undefined) fields.startsAt = MESSAGES.startsAt
  else if (starts <= now) fields.startsAt = MESSAGES.startsInPast
  const ends = isoTime(input.endsAt)
  if (ends === undefined) fields.endsAt = MESSAGES.endsAt
  else if (starts !== undefined && ends <= starts) fields.endsAt = MESSAGES.endsBeforeStart

  if (!validCapacity(input.capacity)) fields.capacity = MESSAGES.capacity

  let markerType: MarkerType = 'quiet'
  if (input.markerType !== undefined) {
    if (!MARKER_TYPES.includes(input.markerType as MarkerType))
      fields.markerType = MESSAGES.markerType
    else markerType = input.markerType as MarkerType
  }

  if (Object.keys(fields).length) throw new GroupValidationError(fields, 'Some fields are invalid.')
  return {
    markerType,
    title: title as string,
    course: course as string,
    description,
    locationId: locationId as string,
    roomSpot,
    startsAt: new Date(starts as number).toISOString(),
    endsAt: new Date(ends as number).toISOString(),
    capacity: input.capacity as number,
    ...(pin ? { pin } : {}),
  }
}

const EDITABLE_FIELDS = new Set(['title', 'course', 'description', 'capacity', 'markerType'])
const FIXED_FIELDS = new Set([
  'startsAt',
  'endsAt',
  'locationId',
  'roomSpot',
  'floor',
  'pinX',
  'pinY',
])

// Validates a PATCH /api/groups/:id body. Only the fields that are sent change.
export function parseGroupEdits(body: unknown): GroupEdits {
  const input = requireObject(body)
  const fields: Record<string, string> = {}
  const edits: GroupEdits = {}
  for (const key of Object.keys(input)) {
    if (FIXED_FIELDS.has(key))
      fields[key] = 'This cannot be changed after creation. Cancel the group and create a new one.'
    else if (!EDITABLE_FIELDS.has(key)) fields[key] = 'This field is not accepted.'
  }

  if (input.title !== undefined) {
    const title = boundedText(input.title, 1, 80)
    if (title === undefined) fields.title = MESSAGES.title
    else edits.title = title
  }
  if (input.course !== undefined) {
    const course = boundedText(input.course, 1, 40)
    if (course === undefined) fields.course = MESSAGES.course
    else edits.course = course
  }
  if (input.description !== undefined) {
    const description = input.description === null ? '' : boundedText(input.description, 0, 500)
    if (description === undefined) fields.description = MESSAGES.description
    else edits.description = description
  }
  if (input.capacity !== undefined) {
    if (!validCapacity(input.capacity)) fields.capacity = MESSAGES.capacity
    else edits.capacity = input.capacity
  }
  if (input.markerType !== undefined) {
    if (!MARKER_TYPES.includes(input.markerType as MarkerType))
      fields.markerType = MESSAGES.markerType
    else edits.markerType = input.markerType as MarkerType
  }

  if (!Object.keys(fields).length && !Object.keys(edits).length)
    fields.body = 'Change at least one of title, course, description, capacity, or marker type.'
  if (Object.keys(fields).length) throw new GroupValidationError(fields, 'Some fields are invalid.')
  return edits
}

export interface GroupApiError {
  status: number
  code: string
  message: string
  fields?: Record<string, string>
}

// HTTP status for each error code the database functions raise (group_functions migration).
const DATABASE_ERROR_STATUS: Record<string, number> = {
  unauthenticated: 401,
  profile_required: 403,
  forbidden: 403,
  not_found: 404,
  validation_error: 400,
  group_cancelled: 409,
  group_expired: 409,
  group_full: 409,
  table_taken: 409,
  capacity_below_members: 409,
  organizer_cannot_leave: 409,
}

// Database validation messages that belong to a specific request field.
const DATABASE_FIELD_MESSAGES: Record<string, string> = {
  'Choose a supported campus location.': 'locationId',
  'The start time must be in the future.': 'startsAt',
  'Another group has that table at this time. Choose another table.': 'floor',
}

// Translates a database error into an API error. Returns null for anything unexpected, which the
// route reports as 503 without details.
export function groupErrorResponse(error: unknown): GroupApiError | null {
  if (!error || typeof error !== 'object') return null
  const { code, message, detail } = error as { code?: unknown; message?: unknown; detail?: unknown }
  if (code === 'P0001' && typeof message === 'string' && message in DATABASE_ERROR_STATUS) {
    const text = typeof detail === 'string' && detail ? detail : 'This request is not allowed.'
    const field = DATABASE_FIELD_MESSAGES[text]
    return {
      status: DATABASE_ERROR_STATUS[message],
      code: message,
      message: text,
      ...(field ? { fields: { [field]: text } } : {}),
    }
  }
  // Check and foreign key violations mean the request broke a table rule.
  if (code === '23514' || code === '23503')
    return { status: 400, code: 'validation_error', message: 'Some fields are invalid.' }
  return null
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
  floor_code: string | null
  pin_x: number | null
  pin_y: number | null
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
         s.floor_code, s.pin_x, s.pin_y,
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
    floor: row.floor_code,
    pinX: row.pin_x,
    pinY: row.pin_y,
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
  const repository: GroupRepository = {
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

    async create(viewerId, input) {
      // One function call creates the group and the organizer's membership together.
      const result = await db.query<{ id: string }>(
        `select id from public.create_study_group(
           $1, $2, $3, $4, $5, $6, $7::timestamptz, $8::timestamptz, $9, $10,
           $11, $12, $13, $14)`,
        [
          viewerId,
          input.title,
          input.course,
          input.description,
          input.locationId,
          input.roomSpot,
          input.startsAt,
          input.endsAt,
          input.capacity,
          input.markerType,
          input.pin?.floor ?? null,
          input.pin?.x ?? null,
          input.pin?.y ?? null,
          input.pin?.tableCode ?? null,
        ],
      )
      const group = await repository.get(viewerId, result.rows[0].id)
      // The organizer is always a member, so their new group is always visible to them.
      if (!group) throw new Error('Created group could not be read back.')
      return group
    },

    async update(viewerId, groupId, edits) {
      if (!UUID.test(groupId)) return null
      // The function locks the group row, checks organizer, status, and member count, and
      // leaves fields passed as null unchanged.
      await db.query('select id from public.update_study_group($1, $2, $3, $4, $5, $6, $7)', [
        viewerId,
        groupId,
        edits.title ?? null,
        edits.course ?? null,
        edits.description ?? null,
        edits.capacity ?? null,
        edits.markerType ?? null,
      ])
      return repository.get(viewerId, groupId)
    },

    async cancel(viewerId, groupId) {
      if (!UUID.test(groupId)) return null
      // The group row is kept with status cancelled, so members still see it.
      await db.query('select id from public.cancel_study_group($1, $2)', [viewerId, groupId])
      return repository.get(viewerId, groupId)
    },

    async join(viewerId, groupId) {
      if (!UUID.test(groupId)) return null
      // The function locks the group row, so joins cannot exceed capacity. Repeating is safe.
      await db.query('select public.join_study_group($1, $2)', [viewerId, groupId])
      return repository.get(viewerId, groupId)
    },

    async leave(viewerId, groupId) {
      if (!UUID.test(groupId)) return null
      // The function rejects organizers and started or cancelled groups. Repeating is safe.
      await db.query('select public.leave_study_group($1, $2)', [viewerId, groupId])
      return repository.get(viewerId, groupId)
    },
  }
  return repository
}

// Database functions raise SQLSTATE P0001 with the API error code as the message.
function isNotFound(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const { code, message } = error as { code?: unknown; message?: unknown }
  return code === 'P0001' && message === 'not_found'
}

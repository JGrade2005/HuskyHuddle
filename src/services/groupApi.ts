import type { GroupFilters, GroupView } from '../types/groupDiscovery'
import { EMPTY_GROUP_FILTERS } from '../types/groupDiscovery.ts'
import type { CampusLocation } from '../types/location'
import { markerTypeOrDefault } from '../types/markerTypes.ts'
import type {
  GroupEdits,
  GroupFieldErrors,
  NewStudyGroup,
  StudyLocation,
} from '../types/studyGroup'
import { authenticatedFetch } from './api.ts'
import { notifyGroupsChanged } from './groupEvents.ts'
import { parseUConnInput } from './groupFormTime.ts'
import { GroupError } from './localGroupStore.ts'
import { locationLoader } from './locationService.ts'

// The group as the API returns it (docs/planning/API.md, section 5).
interface ApiGroup {
  id: string
  markerType: string
  title: string
  course: string
  description: string
  location: { id: string; name: string }
  roomSpot?: string | null
  floor?: string | null
  pinX?: number | null
  pinY?: number | null
  startsAt: string
  endsAt: string
  capacity: number
  memberCount: number
  availableSpots: number
  status: GroupView['status']
  organizer: { displayName: string }
  viewer: { isMember: boolean; isOrganizer: boolean }
  members?: { displayName: string; isOrganizer: boolean }[]
}

const STATUSES = new Set(['upcoming', 'cancelled', 'expired'])

function isApiGroup(value: unknown): value is ApiGroup {
  if (!value || typeof value !== 'object') return false
  const group = value as Record<string, unknown>
  const location = group.location as Record<string, unknown> | null
  const viewer = group.viewer as Record<string, unknown> | null
  const organizer = group.organizer as Record<string, unknown> | null
  return (
    typeof group.id === 'string' &&
    typeof group.title === 'string' &&
    typeof group.course === 'string' &&
    typeof group.description === 'string' &&
    typeof location?.name === 'string' &&
    typeof group.startsAt === 'string' &&
    typeof group.endsAt === 'string' &&
    typeof group.capacity === 'number' &&
    typeof group.memberCount === 'number' &&
    typeof group.availableSpots === 'number' &&
    STATUSES.has(group.status as string) &&
    typeof organizer?.displayName === 'string' &&
    typeof viewer?.isMember === 'boolean' &&
    typeof viewer?.isOrganizer === 'boolean' &&
    (group.roomSpot == null || typeof group.roomSpot === 'string') &&
    ([group.floor, group.pinX, group.pinY].every((value) => value == null) ||
      (typeof group.floor === 'string' &&
        typeof group.pinX === 'number' &&
        Number.isFinite(group.pinX) &&
        group.pinX >= 0 &&
        group.pinX <= 100 &&
        typeof group.pinY === 'number' &&
        Number.isFinite(group.pinY) &&
        group.pinY >= 0 &&
        group.pinY <= 100)) &&
    (group.members === undefined || Array.isArray(group.members))
  )
}

// Converts an API group to the GroupView the pages already use. The UI keeps location names.
function toView(group: ApiGroup): GroupView {
  return {
    id: group.id,
    markerType: markerTypeOrDefault(group.markerType),
    title: group.title,
    course: group.course,
    description: group.description,
    location: group.location.name as StudyLocation,
    ...(group.roomSpot ? { roomSpot: group.roomSpot } : {}),
    ...(typeof group.floor === 'string' &&
    typeof group.pinX === 'number' &&
    typeof group.pinY === 'number'
      ? { floor: group.floor, pinX: group.pinX, pinY: group.pinY }
      : {}),
    startsAt: group.startsAt,
    endsAt: group.endsAt,
    capacity: group.capacity,
    memberCount: group.memberCount,
    availableSpots: group.availableSpots,
    status: group.status,
    organizer: { displayName: group.organizer.displayName },
    viewer: { isMember: group.viewer.isMember, isOrganizer: group.viewer.isOrganizer },
    ...(group.members
      ? {
          members: group.members.map((member) => ({
            displayName: member.displayName,
            isOrganizer: member.isOrganizer,
          })),
        }
      : {}),
  }
}

// Start and end of a UConn calendar day (YYYY-MM-DD) as UTC times, or null when invalid.
export function uconnDayRange(date: string): { from: string; to: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const next = new Date(`${date}T00:00:00Z`)
  if (!Number.isFinite(next.getTime())) return null
  next.setUTCDate(next.getUTCDate() + 1)
  // Midnight always exists in America/New_York; clocks change at 2:00 AM.
  const from = parseUConnInput(`${date}T00:00`)
  const to = parseUConnInput(`${next.toISOString().slice(0, 10)}T00:00`)
  return from && to ? { from, to } : null
}

const UNAVAILABLE = 'Study groups could not be loaded. Please try again.'

// API field names that differ from the form's field names.
const FIELD_NAMES: Record<string, keyof NewStudyGroup> = { locationId: 'location' }

function formFields(fields: unknown): GroupFieldErrors | undefined {
  if (!fields || typeof fields !== 'object') return undefined
  const mapped: GroupFieldErrors = {}
  for (const [key, message] of Object.entries(fields as Record<string, unknown>)) {
    if (typeof message !== 'string') continue
    const name = FIELD_NAMES[key] ?? key
    if (
      [
        'title',
        'course',
        'description',
        'location',
        'roomSpot',
        'floor',
        'startsAt',
        'endsAt',
        'capacity',
        'markerType',
      ].includes(name)
    )
      mapped[name as keyof NewStudyGroup] = message
  }
  return Object.keys(mapped).length ? mapped : undefined
}

export function createGroupApiService(
  request: (path: string, init?: RequestInit) => Promise<Response> = authenticatedFetch,
  loadLocations: () => Promise<CampusLocation[]> = () => locationLoader.load(),
) {
  async function call(path: string, init?: RequestInit): Promise<unknown> {
    let response: Response
    try {
      response = await request(path, init)
    } catch (error) {
      // Sign-in problems from authenticatedFetch keep their message; network failures do not.
      throw new GroupError(
        'network_error',
        error instanceof Error && !(error instanceof TypeError)
          ? error.message
          : 'Could not reach the study group server. Please try again.',
      )
    }
    let body: unknown
    try {
      body = await response.json()
    } catch {
      throw new GroupError('groups_unavailable', UNAVAILABLE)
    }
    if (!response.ok) {
      const error = (body as { error?: Record<string, unknown> } | null)?.error
      const code = typeof error?.code === 'string' ? error.code : 'groups_unavailable'
      const message = typeof error?.message === 'string' ? error.message : UNAVAILABLE
      // A 404 for the route itself means the server does not have this endpoint yet.
      if (response.status === 404 && message === 'This route does not exist.')
        throw new GroupError(
          'not_available',
          'This action is not available on the shared server yet. Please try again later.',
        )
      throw new GroupError(code, message, formFields(error?.fields))
    }
    return body
  }

  async function oneGroup(path: string, init?: RequestInit): Promise<GroupView> {
    const body = await call(path, init)
    if (!isApiGroup(body)) throw new GroupError('groups_unavailable', UNAVAILABLE)
    if (init?.method && init.method !== 'GET') notifyGroupsChanged()
    return toView(body)
  }

  async function manyGroups(path: string): Promise<GroupView[]> {
    const body = await call(path)
    if (!Array.isArray(body) || !body.every(isApiGroup))
      throw new GroupError('groups_unavailable', UNAVAILABLE)
    return body.map(toView)
  }

  async function locationId(name: string): Promise<string | undefined> {
    return (await loadLocations()).find((location) => location.name === name)?.id
  }

  const groupPath = (id: string) => `/api/groups/${encodeURIComponent(id)}`
  const post = (body?: unknown): RequestInit => ({
    method: 'POST',
    ...(body === undefined
      ? {}
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })

  return {
    async listGroups(filters: GroupFilters = EMPTY_GROUP_FILTERS) {
      const params = new URLSearchParams()
      const query = filters.query.trim().slice(0, 100)
      if (query) params.set('q', query)
      if (filters.location) {
        const id = await locationId(filters.location)
        // A building the server does not offer cannot have any groups.
        if (!id) return []
        params.set('location', id)
      }
      if (filters.date) {
        const range = uconnDayRange(filters.date)
        if (!range) return []
        params.set('from', range.from)
        params.set('to', range.to)
      }
      if (filters.timeOfDay) params.set('timeOfDay', filters.timeOfDay)
      if (filters.hasSpots) params.set('hasSpots', 'true')
      const search = params.toString()
      return manyGroups(`/api/groups${search ? `?${search}` : ''}`)
    },

    async getMyGroups() {
      return manyGroups('/api/groups?mine=true')
    },

    async getGroupById(id: string) {
      return oneGroup(groupPath(id))
    },

    async getGroupForEditing(id: string) {
      const group = await oneGroup(groupPath(id))
      if (!group.viewer.isOrganizer)
        throw new GroupError('forbidden', 'Only the organizer can manage this group.')
      if (group.status !== 'upcoming')
        throw new GroupError(
          group.status === 'cancelled' ? 'group_cancelled' : 'group_expired',
          group.status === 'cancelled'
            ? 'This group has been cancelled and can no longer be changed.'
            : 'This meeting has started. Editing and cancellation are closed.',
        )
      return group
    },

    async createGroup(input: NewStudyGroup) {
      const id = await locationId(input.location)
      if (!id) {
        const message = 'Choose a listed campus location.'
        throw new GroupError('validation_error', message, { location: message })
      }
      return oneGroup(
        '/api/groups',
        post({
          title: input.title,
          course: input.course,
          description: input.description,
          locationId: id,
          roomSpot: input.roomSpot,
          // The API takes a floor only together with a pin.
          ...(input.floor !== undefined && input.pinX !== undefined && input.pinY !== undefined
            ? { floor: input.floor, pinX: input.pinX, pinY: input.pinY }
            : {}),
          startsAt: input.startsAt,
          endsAt: input.endsAt,
          capacity: input.capacity,
          markerType: input.markerType,
        }),
      )
    },

    async updateGroup(id: string, edits: GroupEdits) {
      const body = Object.fromEntries(
        Object.entries(edits).filter(([, value]) => value !== undefined),
      )
      return oneGroup(groupPath(id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
    },

    async cancelGroup(id: string) {
      return oneGroup(`${groupPath(id)}/cancel`, post())
    },

    async joinGroup(id: string) {
      return oneGroup(`${groupPath(id)}/join`, post())
    },

    async leaveGroup(id: string) {
      return oneGroup(`${groupPath(id)}/leave`, post())
    },

    async addSampleGroups(): Promise<number> {
      throw new GroupError(
        'not_available',
        'Sample groups come from the local database. Run npm run db:reset to reload them.',
      )
    },
  }
}

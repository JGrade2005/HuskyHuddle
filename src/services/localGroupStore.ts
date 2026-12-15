import type { GroupFilters } from '../types/groupDiscovery'
import { isMarkerType, markerTypeOrDefault } from '../types/markerTypes.ts'
import type { GroupEdits, GroupFieldErrors, NewStudyGroup, StudyGroup } from '../types/studyGroup'
import {
  findFreeTable,
  findLevel,
  floorPlanFor,
  placePin,
  TABLE_TAKEN,
  tableAt,
  takenTables,
} from './floorPlans.ts'

interface StoreOptions {
  storage: Pick<Storage, 'getItem' | 'setItem'>
  key: string
  locations: readonly string[]
  seedGroups: () => StudyGroup[]
  now?: () => number
}

export class GroupError extends Error {
  readonly code: string
  readonly fields?: GroupFieldErrors
  constructor(code: string, message: string, fields?: GroupFieldErrors) {
    super(message)
    this.name = 'GroupError'
    this.code = code
    this.fields = fields
  }
}

export function validateGroupInput(
  input: NewStudyGroup,
  locations: readonly string[],
  now = Date.now(),
): GroupFieldErrors {
  const errors: GroupFieldErrors = {}
  if (input.markerType !== undefined && !isMarkerType(input.markerType))
    errors.markerType = 'Choose a listed marker type.'
  if (!input.title.trim() || input.title.trim().length > 80)
    errors.title = 'Enter a group title between 1 and 80 characters.'
  if (!input.course.trim() || input.course.trim().length > 40)
    errors.course = 'Enter a course or subject between 1 and 40 characters.'
  if (input.description.trim().length > 500)
    errors.description = 'Keep the description to 500 characters.'
  if (!locations.includes(input.location)) errors.location = 'Choose a listed campus location.'
  if (!Number.isInteger(input.capacity) || input.capacity < 2 || input.capacity > 50)
    errors.capacity = 'Choose a whole-number capacity from 2 to 50, including you.'
  const startsAt = Date.parse(input.startsAt)
  const endsAt = Date.parse(input.endsAt)
  if (!Number.isFinite(startsAt)) errors.startsAt = 'Enter a valid meeting start date and time.'
  else if (startsAt <= now) errors.startsAt = 'Choose a start time in the future.'
  if (!Number.isFinite(endsAt)) errors.endsAt = 'Enter a valid meeting end date and time.'
  else if (Number.isFinite(startsAt) && endsAt <= startsAt)
    errors.endsAt = 'The end time must be after the start time.'
  if (input.roomSpot !== undefined && input.roomSpot.trim().length > 80)
    errors.roomSpot = 'Keep the spot description to 80 characters.'
  const plan = floorPlanFor(input.location)
  if (input.floor !== undefined && !(plan && findLevel(plan, input.floor)))
    errors.floor = 'Choose a listed floor for this building.'
  else if (input.pinX !== undefined || input.pinY !== undefined) {
    if (
      input.floor === undefined ||
      typeof input.pinX !== 'number' ||
      typeof input.pinY !== 'number' ||
      !Number.isFinite(input.pinX) ||
      !Number.isFinite(input.pinY)
    )
      errors.floor = 'Choose a floor before placing a pin.'
    else {
      const { check } = placePin(input.location, input.floor, input.pinX, input.pinY)
      if (!check.ok) errors.floor = `The pin cannot go there. ${check.reason}`
    }
  }
  return errors
}

// A table holds one group at a time, as in the database.
function requireFreeTable(input: NewStudyGroup, groups: StudyGroup[]) {
  if (input.floor === undefined || input.pinX === undefined || input.pinY === undefined) return
  const table = tableAt(input.location, input.floor, input.pinX, input.pinY)
  if (!table) return
  const taken = takenTables(groups, input.location, input.floor, input.startsAt, input.endsAt)
  if (taken.has(table.code))
    throw new GroupError('table_taken', TABLE_TAKEN, { floor: TABLE_TAKEN })
}

// Gives groups saved before tables existed a table, so every group in a building with a floor plan
// has a pin. Groups already at a table or in open seating, and groups elsewhere, are unchanged.
function withTables(groups: StudyGroup[]): StudyGroup[] {
  const seated = (group: StudyGroup) =>
    group.floor !== undefined &&
    group.pinX !== undefined &&
    group.pinY !== undefined &&
    placePin(group.location, group.floor, group.pinX, group.pinY).check.ok
  const placed = groups.filter(seated)
  return groups.map((group) => {
    if (seated(group)) return group
    const free = findFreeTable(placed, group.location, group.startsAt, group.endsAt)
    if (!free) return group
    const { floor, table } = free
    const moved = { ...group, floor, pinX: table.x, pinY: table.y, roomSpot: table.spot }
    placed.push(moved)
    return moved
  })
}

// Applies withTables to saved browser data. Data that is not a list of groups is left for the
// store to report.
export function seatSavedGroups(saved: string | null): string | null {
  try {
    const groups: unknown = JSON.parse(saved ?? '')
    return Array.isArray(groups) ? JSON.stringify(withTables(groups as StudyGroup[])) : saved
  } catch {
    return saved
  }
}

// Copies only the indoor placement fields that were given, trimmed.
function placement(input: NewStudyGroup): Partial<StudyGroup> {
  const roomSpot = input.roomSpot?.trim()
  return {
    ...(roomSpot ? { roomSpot } : {}),
    ...(input.floor === undefined ? {} : { floor: input.floor }),
    ...(input.pinX === undefined || input.pinY === undefined
      ? {}
      : { pinX: Math.round(input.pinX * 10) / 10, pinY: Math.round(input.pinY * 10) / 10 }),
  }
}

export function groupStatus(group: StudyGroup, now: number) {
  return group.status === 'cancelled'
    ? 'cancelled'
    : Date.parse(group.startsAt) <= now
      ? 'expired'
      : 'upcoming'
}

export function matchesGroupFilters(group: StudyGroup, filters: GroupFilters): boolean {
  const query = filters.query.trim().toLowerCase()
  const searchable = [group.title, group.course, group.courseName, group.topic, group.description]
    .join(' ')
    .toLowerCase()
  if (
    query &&
    !searchable.includes(query) &&
    !group.course.replace(/\s/g, '').toLowerCase().includes(query.replace(/\s/g, ''))
  )
    return false
  if (filters.location && filters.location !== group.location) return false
  if (filters.hasSpots && group.memberIds.length >= group.capacity) return false
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(group.startsAt))
  const part = (name: string) => parts.find((entry) => entry.type === name)?.value
  const date = `${part('year')}-${part('month')}-${part('day')}`
  const hour = Number(part('hour'))
  const timeOfDay = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'
  return (
    (!filters.date || date === filters.date) &&
    (!filters.timeOfDay || timeOfDay === filters.timeOfDay)
  )
}

export function createLocalGroupStore({
  storage,
  key,
  locations,
  seedGroups,
  now = Date.now,
}: StoreOptions) {
  function valid(value: unknown): value is StudyGroup {
    if (!value || typeof value !== 'object') return false
    const group = value as Record<string, unknown>
    return (
      ['id', 'title', 'course', 'organizerId', 'organizerName'].every(
        (name) => typeof group[name] === 'string' && (group[name] as string).trim().length > 0,
      ) &&
      (group.markerType === undefined || isMarkerType(group.markerType)) &&
      typeof group.description === 'string' &&
      typeof group.location === 'string' &&
      locations.includes(group.location) &&
      typeof group.startsAt === 'string' &&
      Number.isFinite(Date.parse(group.startsAt)) &&
      typeof group.endsAt === 'string' &&
      Date.parse(group.endsAt) > Date.parse(group.startsAt) &&
      typeof group.capacity === 'number' &&
      Number.isInteger(group.capacity) &&
      group.capacity >= 2 &&
      group.capacity <= 50 &&
      Array.isArray(group.memberIds) &&
      group.memberIds.every((id: unknown) => typeof id === 'string' && id.length > 0) &&
      new Set(group.memberIds).size === group.memberIds.length &&
      group.memberIds.includes(group.organizerId) &&
      group.memberIds.length <= group.capacity &&
      (group.status === undefined ||
        group.status === 'scheduled' ||
        group.status === 'cancelled') &&
      (group.courseName === undefined || typeof group.courseName === 'string') &&
      (group.topic === undefined || typeof group.topic === 'string') &&
      (group.roomSpot === undefined || typeof group.roomSpot === 'string') &&
      (group.floor === undefined || typeof group.floor === 'string') &&
      (group.pinX === undefined ||
        (typeof group.pinX === 'number' && Number.isFinite(group.pinX))) &&
      (group.pinY === undefined || (typeof group.pinY === 'number' && Number.isFinite(group.pinY)))
    )
  }

  function write(groups: StudyGroup[]) {
    try {
      storage.setItem(key, JSON.stringify(groups))
    } catch {
      throw new GroupError(
        'storage_unavailable',
        'Study group changes could not be saved. Allow browser storage and try again.',
      )
    }
  }

  function read(): StudyGroup[] {
    let saved: string | null
    try {
      saved = storage.getItem(key)
    } catch {
      throw new GroupError(
        'storage_unavailable',
        'Study groups could not be loaded. Allow browser storage and try again.',
      )
    }
    if (saved === null) {
      const groups = seedGroups()
      write(groups)
      return groups
    }
    try {
      const groups: unknown = JSON.parse(saved)
      if (
        !Array.isArray(groups) ||
        !groups.every(valid) ||
        new Set(groups.map((group) => group.id)).size !== groups.length
      )
        throw new Error('Invalid data')
      return groups
    } catch {
      throw new GroupError(
        'invalid_storage',
        'Saved study groups could not be read. Your data has not been replaced. See the local data instructions or try again.',
      )
    }
  }

  function requireViewer(viewerId: string) {
    if (!viewerId.trim())
      throw new GroupError('unauthenticated', 'Sign in before viewing or joining study groups.')
  }

  function requireValidInput(input: NewStudyGroup) {
    const errors = validateGroupInput(input, locations, now())
    if (Object.keys(errors).length)
      throw new GroupError('validation_error', 'Check the highlighted group fields.', errors)
  }

  function requireOrganizer(groups: StudyGroup[], id: string, viewerId: string) {
    requireViewer(viewerId)
    const group = findVisible(groups, id, viewerId)
    if (group.organizerId !== viewerId)
      throw new GroupError('forbidden', 'Only the organizer can manage this group.')
    const status = groupStatus(group, now())
    if (status !== 'upcoming')
      throw new GroupError(
        status === 'cancelled' ? 'group_cancelled' : 'group_expired',
        status === 'cancelled'
          ? 'This group has been cancelled and can no longer be changed.'
          : 'This meeting has started. Editing and cancellation are closed.',
      )
    return group
  }

  function findVisible(groups: StudyGroup[], id: string, viewerId: string): StudyGroup {
    const group = groups.find((group) => group.id === id)
    if (
      !group ||
      (groupStatus(group, now()) !== 'upcoming' && !group.memberIds.includes(viewerId))
    ) {
      throw new GroupError(
        'not_found',
        'This group is unavailable. It may have expired or been cancelled.',
      )
    }
    return group
  }

  function changeMembership(id: string, viewerId: string, action: 'join' | 'leave') {
    requireViewer(viewerId)
    const groups = read()
    const group = findVisible(groups, id, viewerId)
    if (groupStatus(group, now()) !== 'upcoming')
      throw new GroupError(
        'group_closed',
        'This meeting has expired or been cancelled. Membership changes are closed.',
      )
    const joined = group.memberIds.includes(viewerId)
    if (action === 'leave' && group.organizerId === viewerId)
      throw new GroupError(
        'organizer_leave',
        'Organizers cannot leave their own group through the member action.',
      )
    if ((action === 'join' && joined) || (action === 'leave' && !joined)) return group
    if (action === 'join' && group.memberIds.length >= group.capacity)
      throw new GroupError(
        'group_full',
        'This group is full. The last spot may have just been taken.',
      )
    const updated = {
      ...group,
      memberIds:
        action === 'join'
          ? [...group.memberIds, viewerId]
          : group.memberIds.filter((member) => member !== viewerId),
    }
    write(groups.map((entry) => (entry.id === id ? updated : entry)))
    return updated
  }

  return {
    createGroup(input: NewStudyGroup, organizer: { id: string; displayName: string }) {
      requireViewer(organizer.id)
      if (!organizer.displayName.trim())
        throw new GroupError('profile_required', 'Set a display name before creating a group.')
      requireValidInput(input)
      const groups = read()
      requireFreeTable(input, groups)
      const group: StudyGroup = {
        id: crypto.randomUUID(),
        title: input.title.trim(),
        course: input.course.trim(),
        description: input.description.trim(),
        location: input.location,
        startsAt: new Date(input.startsAt).toISOString(),
        endsAt: new Date(input.endsAt).toISOString(),
        capacity: input.capacity,
        markerType: markerTypeOrDefault(input.markerType),
        ...placement(input),
        status: 'scheduled',
        organizerId: organizer.id,
        organizerName: organizer.displayName.trim(),
        memberIds: [organizer.id],
      }
      write([group, ...groups])
      return group
    },
    getGroupForEditing(id: string, viewerId: string) {
      requireViewer(viewerId)
      return requireOrganizer(read(), id, viewerId)
    },
    updateGroup(id: string, edits: GroupEdits, viewerId: string) {
      requireViewer(viewerId)
      const groups = read()
      const group = requireOrganizer(groups, id, viewerId)
      if (
        Object.keys(edits).some(
          (key) => !['title', 'course', 'description', 'capacity', 'markerType'].includes(key),
        )
      ) {
        throw new GroupError(
          'immutable_fields',
          'Only marker type, title, course, description, and capacity can be edited. Meeting time and location stay fixed.',
        )
      }
      const updated: StudyGroup = {
        ...group,
        ...(edits.markerType === undefined ? {} : { markerType: edits.markerType }),
        title: edits.title.trim(),
        course: edits.course.trim(),
        description: edits.description.trim(),
        capacity: edits.capacity,
      }
      requireValidInput(updated)
      if (updated.capacity < group.memberIds.length)
        throw new GroupError(
          'capacity_below_members',
          'Capacity cannot be lower than the current member count.',
          {
            capacity: `At least ${group.memberIds.length} spots are needed for the students already in this group.`,
          },
        )
      if (updated.course !== group.course) delete updated.courseName
      write(groups.map((entry) => (entry.id === id ? updated : entry)))
      return updated
    },
    cancelGroup(id: string, viewerId: string) {
      requireViewer(viewerId)
      const groups = read()
      const group = requireOrganizer(groups, id, viewerId)
      const cancelled: StudyGroup = { ...group, status: 'cancelled' }
      write(groups.map((entry) => (entry.id === id ? cancelled : entry)))
      return cancelled
    },
    addSampleGroups(viewerId: string) {
      requireViewer(viewerId)
      const samples = seedGroups()
      const copyOf = (group: StudyGroup, sample: StudyGroup) =>
        (group.id === sample.id || group.id.startsWith(`${sample.id}-demo-`)) &&
        group.organizerId === sample.organizerId &&
        groupStatus(group, now()) === 'upcoming'
      // Sample copies saved before samples had floor pins get the sample's placement, so they
      // show on the floor plans. Only sample organizers' groups are touched.
      let placed = false
      const groups = read().map((group) => {
        const sample = samples.find((entry) => copyOf(group, entry))
        if (!sample || group.floor !== undefined || sample.floor === undefined) return group
        placed = true
        return { ...group, ...placement(sample) }
      })
      const additions = samples
        .filter((sample) => !groups.some((group) => copyOf(group, sample)))
        .map((sample) => ({ ...sample, id: `${sample.id}-demo-${crypto.randomUUID()}` }))
      if (additions.length || placed) write([...groups, ...additions])
      return additions.length
    },
    listGroups(viewerId: string, filters: GroupFilters) {
      requireViewer(viewerId)
      return read()
        .filter(
          (group) =>
            groupStatus(group, now()) === 'upcoming' && matchesGroupFilters(group, filters),
        )
        .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
    },
    getGroupById(id: string, viewerId: string) {
      requireViewer(viewerId)
      return findVisible(read(), id, viewerId)
    },
    getMyGroups(viewerId: string) {
      requireViewer(viewerId)
      return read()
        .filter((group) => group.memberIds.includes(viewerId))
        .sort(
          (a, b) =>
            Number(groupStatus(a, now()) !== 'upcoming') -
              Number(groupStatus(b, now()) !== 'upcoming') ||
            Date.parse(a.startsAt) - Date.parse(b.startsAt),
        )
    },
    joinGroup: (id: string, viewerId: string) => changeMembership(id, viewerId, 'join'),
    leaveGroup: (id: string, viewerId: string) => changeMembership(id, viewerId, 'leave'),
  }
}

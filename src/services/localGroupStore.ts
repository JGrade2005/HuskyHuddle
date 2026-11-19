import type { GroupFilters } from '../types/groupDiscovery'
import type { StudyGroup } from '../types/studyGroup'

interface StoreOptions {
  storage: Pick<Storage, 'getItem' | 'setItem'>
  key: string
  locations: readonly string[]
  seedGroups: () => StudyGroup[]
  now?: () => number
}

export class GroupError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.name = 'GroupError'
    this.code = code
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
      (group.topic === undefined || typeof group.topic === 'string')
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
    addSampleGroups(viewerId: string) {
      requireViewer(viewerId)
      const groups = read()
      const additions = seedGroups()
        .filter(
          (sample) =>
            !groups.some(
              (group) =>
                (group.id === sample.id || group.id.startsWith(`${sample.id}-demo-`)) &&
                group.organizerId === sample.organizerId &&
                groupStatus(group, now()) === 'upcoming',
            ),
        )
        .map((sample) => ({ ...sample, id: `${sample.id}-demo-${crypto.randomUUID()}` }))
      if (additions.length) write([...groups, ...additions])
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

import { getAuthAdapter } from '../auth/authAdapter'
import type { GroupFilters, GroupView } from '../types/groupDiscovery'
import { EMPTY_GROUP_FILTERS } from '../types/groupDiscovery'
import { markerTypeOrDefault } from '../types/markerTypes'
import type { GroupEdits, NewStudyGroup, StudyGroup } from '../types/studyGroup'
import { STUDY_LOCATIONS } from '../types/studyGroup'
import type { UserProfile } from '../types/user'
import { createSampleGroups, SAMPLE_ACCOUNTS } from './demoFixtures'
import { createGroupApiService } from './groupApi'
import {
  createLocalGroupStore,
  GroupError,
  groupStatus,
  matchesGroupFilters,
  seatSavedGroups,
} from './localGroupStore'
import { groupsSource } from './locationService'

export const GROUP_STORAGE_KEY = 'husky-huddle.groups.v1'

const sampleCourses: Record<string, string> = {
  'CSE 2050': 'Data structures',
  'MATH 1131Q': 'Calculus',
  'ENGL 1007': 'Academic writing',
  'CHEM 1127Q': 'General chemistry',
  'ECON 1201': 'Microeconomics',
  'STAT 1000Q': 'Introductory statistics',
}

function seedGroups() {
  return createSampleGroups()
}

function toView(
  group: StudyGroup,
  viewerId: string,
  accounts: Pick<UserProfile, 'id' | 'displayName'>[],
): GroupView {
  const isMember = group.memberIds.includes(viewerId)
  const nameFor = (id: string) =>
    accounts.find((account) => account.id === id)?.displayName ??
    (id === group.organizerId ? group.organizerName : 'Study partner (sample)')
  return {
    id: group.id,
    markerType: markerTypeOrDefault(group.markerType),
    title: group.title,
    course: group.course,
    courseName: group.courseName ?? sampleCourses[group.course],
    topic: group.topic,
    description: group.description,
    location: group.location,
    roomSpot: group.roomSpot,
    floor: group.floor,
    pinX: group.pinX,
    pinY: group.pinY,
    startsAt: group.startsAt,
    endsAt: group.endsAt,
    capacity: group.capacity,
    memberCount: group.memberIds.length,
    availableSpots: group.capacity - group.memberIds.length,
    status: groupStatus(group, Date.now()),
    organizer: { displayName: nameFor(group.organizerId) },
    viewer: { isMember, isOrganizer: group.organizerId === viewerId },
    ...(isMember
      ? {
          members: group.memberIds.map((id) => ({
            displayName: nameFor(id),
            isOrganizer: id === group.organizerId,
          })),
        }
      : {}),
  }
}

async function context() {
  if (!import.meta.env.DEV)
    throw new GroupError(
      'demo_disabled',
      'Local study groups are available only in development. Shared group APIs are not connected yet.',
    )
  const adapter = await getAuthAdapter()
  const viewer = await adapter.restoreSession()
  if (!viewer)
    throw new GroupError('unauthenticated', 'Sign in with your verified UConn account first.')
  // Fixture names are presentation only; all acting identities come from Supabase.
  const accounts = [...SAMPLE_ACCOUNTS, viewer]
  const store = createLocalGroupStore({
    storage: {
      getItem: (key) => seatSavedGroups(localStorage.getItem(key)),
      setItem: (key, value) => localStorage.setItem(key, value),
    },
    key: GROUP_STORAGE_KEY,
    locations: STUDY_LOCATIONS,
    seedGroups,
  })
  return { adapter, viewer, accounts, store }
}

const pause = () => new Promise<void>((resolve) => window.setTimeout(resolve, 200))

// Browser-local groups for development (VITE_GROUPS_SOURCE=local, the default).
const localGroupService = {
  async createGroup(input: NewStudyGroup) {
    const { adapter, store, viewer, accounts } = await context()
    await pause()
    await requireSameAccount(adapter, viewer.id)
    return toView(store.createGroup(input, viewer), viewer.id, accounts)
  },
  async getGroupForEditing(id: string) {
    await pause()
    const { store, viewer, accounts } = await context()
    return toView(store.getGroupForEditing(id, viewer.id), viewer.id, accounts)
  },
  async updateGroup(id: string, edits: GroupEdits) {
    const { adapter, store, viewer, accounts } = await context()
    await pause()
    await requireSameAccount(adapter, viewer.id)
    return toView(store.updateGroup(id, edits, viewer.id), viewer.id, accounts)
  },
  async cancelGroup(id: string) {
    const { adapter, store, viewer, accounts } = await context()
    await pause()
    await requireSameAccount(adapter, viewer.id)
    return toView(store.cancelGroup(id, viewer.id), viewer.id, accounts)
  },
  async addSampleGroups() {
    await pause()
    const { store, viewer } = await context()
    return store.addSampleGroups(viewer.id)
  },
  async listGroups(filters: GroupFilters = EMPTY_GROUP_FILTERS) {
    await pause()
    const { store, viewer, accounts } = await context()
    return store
      .listGroups(viewer.id, { ...filters, query: '' })
      .filter((group) =>
        matchesGroupFilters(
          { ...group, courseName: group.courseName ?? sampleCourses[group.course] },
          filters,
        ),
      )
      .map((group) => toView(group, viewer.id, accounts))
  },
  async getGroupById(id: string) {
    await pause()
    const { store, viewer, accounts } = await context()
    return toView(store.getGroupById(id, viewer.id), viewer.id, accounts)
  },
  async getMyGroups() {
    await pause()
    const { store, viewer, accounts } = await context()
    return store.getMyGroups(viewer.id).map((group) => toView(group, viewer.id, accounts))
  },
  async joinGroup(id: string) {
    return changeMembership(id, 'join')
  },
  async leaveGroup(id: string) {
    return changeMembership(id, 'leave')
  },
}

// Pages and hooks use groupService. VITE_GROUPS_SOURCE=api switches it to the Express API
// (docs/planning/API.md); both implementations share the same methods and GroupView results.
export const groupService: typeof localGroupService =
  groupsSource() === 'api' ? createGroupApiService() : localGroupService

async function changeMembership(id: string, action: 'join' | 'leave') {
  const { adapter, store, viewer, accounts } = await context()
  await pause()
  await requireSameAccount(adapter, viewer.id)
  const group = action === 'join' ? store.joinGroup(id, viewer.id) : store.leaveGroup(id, viewer.id)
  return toView(group, viewer.id, accounts)
}

async function requireSameAccount(
  adapter: Awaited<ReturnType<typeof getAuthAdapter>>,
  viewerId: string,
) {
  if ((await adapter.restoreSession())?.id !== viewerId)
    throw new GroupError('account_changed', 'Your account changed. Reopen the group and try again.')
}

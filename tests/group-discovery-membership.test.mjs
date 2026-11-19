import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createLocalGroupStore,
  groupStatus,
  matchesGroupFilters,
} from '../src/services/localGroupStore.ts'

const now = Date.parse('2026-11-20T15:00:00Z')
const filters = { query: '', location: '', date: '', timeOfDay: '', hasSpots: false }
const group = (overrides = {}) => ({
  id: 'g1',
  title: 'Review together',
  course: 'CSE 2050',
  courseName: 'Data structures',
  topic: 'Trees',
  description: 'Practice recursion',
  location: 'Student Union',
  startsAt: '2026-11-21T20:00:00Z',
  endsAt: '2026-11-21T21:00:00Z',
  capacity: 3,
  organizerId: 'host',
  organizerName: 'Sample host',
  memberIds: ['host'],
  ...overrides,
})

test('existing records and legacy memberships are preserved without reseeding or reassignment', () => {
  const existing = group({
    memberIds: ['host', 'demo-student'],
    roomSpot: 'North tables',
    courseName: undefined,
  })
  const storage = new Map([['groups', JSON.stringify([existing])]])
  const store = createLocalGroupStore({
    storage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
    key: 'groups',
    locations: ['Student Union'],
    now: () => now,
    seedGroups: () => {
      throw new Error('Existing data must not be reseeded')
    },
  })
  store.joinGroup('g1', 'registered-account-id')
  const saved = JSON.parse(storage.get('groups'))[0]
  assert.deepEqual(saved.memberIds, ['host', 'demo-student', 'registered-account-id'])
  assert.equal(saved.roomSpot, 'North tables')
})

test('fresh samples can be added when saved groups have expired, without changing old memberships', () => {
  const { store, data } = setup()
  const old = group({
    startsAt: new Date(now - 3600000).toISOString(),
    endsAt: new Date(now).toISOString(),
    memberIds: ['host', 'alice'],
  })
  data.set('groups', JSON.stringify([old]))
  assert.equal(store.listGroups('alice', filters).length, 0)
  assert.equal(store.addSampleGroups('alice'), 1)
  assert.equal(store.listGroups('alice', filters).length, 1)
  const saved = JSON.parse(data.get('groups'))
  assert.deepEqual(saved[0], old)
  assert.notEqual(saved[1].id, old.id)
  assert.equal(store.getMyGroups('alice').length, 1)
  assert.equal(store.addSampleGroups('alice'), 0)
  assert.equal(JSON.parse(data.get('groups')).length, 2)
})

test('empty saved lists can be populated explicitly without replacing stored records', () => {
  const { store, data } = setup()
  data.set('groups', '[]')
  assert.equal(store.listGroups('alice', filters).length, 0)
  assert.equal(store.addSampleGroups('alice'), 1)
  assert.equal(store.listGroups('alice', filters).length, 1)
  assert.throws(() => store.addSampleGroups(''), { code: 'unauthenticated' })
})

function setup(groups = [group()]) {
  const data = new Map()
  let fail = false
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      if (fail) throw new Error('Storage blocked')
      data.set(key, value)
    },
  }
  const store = createLocalGroupStore({
    storage,
    key: 'groups',
    locations: ['Student Union'],
    seedGroups: () => structuredClone(groups),
    now: () => now,
  })
  return {
    store,
    data,
    blockWrites: () => {
      fail = true
    },
  }
}

test('joining/leaving updates one spot and retries are idempotent, including a full joined group', () => {
  const { store } = setup([group({ capacity: 2 })])
  assert.equal(store.joinGroup('g1', 'alice').memberIds.length, 2)
  assert.equal(store.joinGroup('g1', 'alice').memberIds.length, 2)
  assert.throws(() => store.joinGroup('g1', 'bob'), { code: 'group_full' })
  assert.equal(store.leaveGroup('g1', 'alice').memberIds.length, 1)
  assert.equal(store.leaveGroup('g1', 'alice').memberIds.length, 1)
  assert.equal(store.joinGroup('g1', 'bob').memberIds.length, 2)
})

test('memberships and persisted updates stay scoped to each account', () => {
  const { store, data } = setup()
  store.joinGroup('g1', 'alice')
  assert.equal(store.getMyGroups('alice').length, 1)
  assert.equal(store.getMyGroups('bob').length, 0)
  store.leaveGroup('g1', 'bob')
  assert.deepEqual(store.getGroupById('g1', 'alice').memberIds, ['host', 'alice'])
  const restored = createLocalGroupStore({
    storage: {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, value),
    },
    key: 'groups',
    locations: ['Student Union'],
    seedGroups: () => [],
    now: () => now,
  })
  assert.equal(restored.getMyGroups('alice').length, 1)
})

test('only one of two queued joins can claim the final spot', async () => {
  const { store } = setup([group({ capacity: 2 })])
  const results = await Promise.allSettled(
    ['alice', 'bob'].map((id) => Promise.resolve().then(() => store.joinGroup('g1', id))),
  )
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1)
  assert.equal(store.getGroupById('g1', 'host').memberIds.length, 2)
})

test('cancelled/expired meetings stay visible only to members and close at the exact start', () => {
  const expired = group({
    id: 'past',
    startsAt: new Date(now).toISOString(),
    endsAt: new Date(now + 3600000).toISOString(),
    memberIds: ['host', 'alice'],
  })
  const cancelled = group({ id: 'cancelled', status: 'cancelled', memberIds: ['host', 'alice'] })
  const { store } = setup([
    expired,
    cancelled,
    group({ capacity: 2, memberIds: ['host', 'alice'] }),
  ])
  assert.equal(groupStatus(expired, now), 'expired')
  assert.equal(store.listGroups('bob', filters).length, 1)
  assert.equal(store.getMyGroups('alice').length, 3)
  for (const id of ['past', 'cancelled']) {
    assert.throws(() => store.getGroupById(id, 'bob'), { code: 'not_found' })
    assert.throws(() => store.joinGroup(id, 'alice'), { code: 'group_closed' })
    assert.throws(() => store.leaveGroup(id, 'alice'), { code: 'group_closed' })
  }
})

test('organizer departure and unauthenticated access are rejected', () => {
  const { store } = setup()
  assert.throws(() => store.leaveGroup('g1', 'host'), { code: 'organizer_leave' })
  assert.throws(() => store.joinGroup('g1', ''), { code: 'unauthenticated' })
  assert.throws(() => store.listGroups('', filters), { code: 'unauthenticated' })
  assert.throws(() => store.getGroupById('missing', 'alice'), { code: 'not_found' })
})

test('all filters combine, course codes ignore spacing, and dates use UConn time', () => {
  const g = group({ startsAt: '2026-11-22T01:00:00Z', endsAt: '2026-11-22T02:00:00Z' })
  for (const query of ['cse2050', 'DATA STRUCTURES', 'trees', 'recursion', 'Review'])
    assert.equal(matchesGroupFilters(g, { ...filters, query }), true)
  assert.equal(
    matchesGroupFilters(g, {
      ...filters,
      query: 'trees',
      location: 'Student Union',
      date: '2026-11-21',
      timeOfDay: 'evening',
      hasSpots: true,
    }),
    true,
  )
  assert.equal(matchesGroupFilters(g, { ...filters, date: '2026-11-22' }), false)
  assert.equal(matchesGroupFilters(g, { ...filters, timeOfDay: 'morning' }), false)
  assert.equal(matchesGroupFilters(g, { ...filters, location: 'Elsewhere' }), false)
  assert.equal(
    matchesGroupFilters(group({ capacity: 2, memberIds: ['host', 'alice'] }), {
      ...filters,
      hasSpots: true,
    }),
    false,
  )
})

test('failed writes do not change saved membership, and corrupt data is preserved', () => {
  const { store, data, blockWrites } = setup()
  store.listGroups('alice', filters)
  const original = data.get('groups')
  blockWrites()
  assert.throws(() => store.joinGroup('g1', 'alice'), { code: 'storage_unavailable' })
  assert.equal(data.get('groups'), original)
  data.set('groups', '{broken')
  assert.throws(() => store.joinGroup('g1', 'alice'), { code: 'invalid_storage' })
  assert.equal(data.get('groups'), '{broken')
})

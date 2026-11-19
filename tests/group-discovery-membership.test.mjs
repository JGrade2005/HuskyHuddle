import assert from 'node:assert/strict'
import test from 'node:test'
import { formatUConnInput, parseUConnInput } from '../src/services/groupFormTime.ts'
import {
  createLocalGroupStore,
  groupStatus,
  matchesGroupFilters,
} from '../src/services/localGroupStore.ts'
import { markerMarkup } from '../src/services/markerPresentation.ts'
import { MARKER_DESIGNS, MARKER_TYPES, markerTypeOrDefault } from '../src/types/markerTypes.ts'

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

const input = (overrides = {}) => ({
  title: '  Exam review  ',
  course: ' CSE 2050 ',
  description: '',
  location: 'Student Union',
  startsAt: '2026-11-22T20:00:00Z',
  endsAt: '2026-11-22T21:00:00Z',
  capacity: 4,
  ...overrides,
})
const edits = (overrides = {}) => ({
  title: 'Updated title',
  course: 'CSE 3100',
  description: 'Bring notes',
  capacity: 3,
  ...overrides,
})

test('creation generates unique IDs, includes the current organizer, and persists beside existing records', () => {
  const { store, data } = setup()
  const created = store.createGroup(input(), { id: 'alice', displayName: ' Alice ' })
  assert.equal(created.title, 'Exam review')
  assert.equal(created.course, 'CSE 2050')
  assert.equal(created.description, '')
  assert.equal(created.organizerName, 'Alice')
  assert.deepEqual(created.memberIds, ['alice'])
  assert.equal(store.getMyGroups('alice')[0].id, created.id)
  assert.equal(store.listGroups('bob', filters).length, 2)
  assert.notEqual(store.createGroup(input(), { id: 'bob', displayName: 'Bob' }).id, created.id)
  assert.deepEqual(
    JSON.parse(data.get('groups')).find((g) => g.id === 'g1'),
    group(),
  )
})

test('invalid creation is rejected without changing storage', () => {
  const { store, data } = setup()
  store.listGroups('alice', filters)
  const original = data.get('groups')
  for (const patch of [
    { title: ' ' },
    { course: '' },
    { description: 'x'.repeat(501) },
    { location: 'Unknown' },
    { startsAt: 'bad' },
    { startsAt: new Date(now).toISOString() },
    { endsAt: '2026-11-22T20:00:00Z' },
    { capacity: 1 },
    { capacity: 51 },
    { capacity: 2.5 },
  ]) {
    assert.throws(() => store.createGroup(input(patch), { id: 'alice', displayName: 'Alice' }), {
      code: 'validation_error',
    })
    assert.equal(data.get('groups'), original)
  }
  assert.throws(() => store.createGroup(input(), { id: '', displayName: 'Alice' }), {
    code: 'unauthenticated',
  })
})

test('only organizers can open edit data, update, or cancel, including direct service calls', () => {
  const { store, data } = setup()
  store.joinGroup('g1', 'alice')
  const original = data.get('groups')
  for (const viewer of ['alice', 'bob', '']) {
    const code = viewer ? 'forbidden' : 'unauthenticated'
    assert.throws(() => store.getGroupForEditing('g1', viewer), { code })
    assert.throws(() => store.updateGroup('g1', edits(), viewer), { code })
    assert.throws(() => store.cancelGroup('g1', viewer), { code })
  }
  assert.equal(data.get('groups'), original)
})

test('edits preserve identity, membership, meeting time, and location; capacity uses fresh membership', () => {
  const { store, data } = setup()
  store.getGroupForEditing('g1', 'host')
  store.joinGroup('g1', 'alice')
  store.joinGroup('g1', 'bob')
  assert.throws(() => store.updateGroup('g1', edits({ capacity: 2 }), 'host'), {
    code: 'capacity_below_members',
  })
  assert.throws(() => store.updateGroup('g1', edits({ location: 'Student Union' }), 'host'), {
    code: 'immutable_fields',
  })
  const saved = store.updateGroup('g1', edits({ capacity: 4 }), 'host')
  for (const key of ['id', 'organizerId', 'organizerName', 'startsAt', 'endsAt', 'location'])
    assert.equal(saved[key], group()[key])
  assert.deepEqual(saved.memberIds, ['host', 'alice', 'bob'])
  assert.equal(saved.courseName, undefined)
  assert.equal(JSON.parse(data.get('groups'))[0].title, 'Updated title')
})

test('cancellation retains history and membership while closing all further changes', () => {
  const { store, data } = setup()
  store.joinGroup('g1', 'alice')
  store.cancelGroup('g1', 'host')
  assert.equal(store.listGroups('host', filters).length, 0)
  assert.equal(store.getMyGroups('alice')[0].status, 'cancelled')
  assert.deepEqual(JSON.parse(data.get('groups'))[0].memberIds, ['host', 'alice'])
  assert.throws(() => store.getGroupById('g1', 'bob'), { code: 'not_found' })
  assert.throws(() => store.joinGroup('g1', 'alice'), { code: 'group_closed' })
  assert.throws(() => store.leaveGroup('g1', 'alice'), { code: 'group_closed' })
  assert.throws(() => store.getGroupForEditing('g1', 'host'), { code: 'group_cancelled' })
  assert.throws(() => store.updateGroup('g1', edits(), 'host'), { code: 'group_cancelled' })
  assert.throws(() => store.cancelGroup('g1', 'host'), { code: 'group_cancelled' })
})

test('expired groups cannot be edited/cancelled and failed organizer writes preserve original records', () => {
  const expired = setup([
    group({ startsAt: new Date(now).toISOString(), endsAt: new Date(now + 3600000).toISOString() }),
  ])
  assert.throws(() => expired.store.getGroupForEditing('g1', 'host'), { code: 'group_expired' })
  assert.throws(() => expired.store.updateGroup('g1', edits(), 'host'), { code: 'group_expired' })
  assert.throws(() => expired.store.cancelGroup('g1', 'host'), { code: 'group_expired' })
  const { store, data, blockWrites } = setup()
  store.getGroupForEditing('g1', 'host')
  const original = data.get('groups')
  blockWrites()
  assert.throws(() => store.createGroup(input(), { id: 'alice', displayName: 'Alice' }), {
    code: 'storage_unavailable',
  })
  assert.throws(() => store.updateGroup('g1', edits(), 'host'), { code: 'storage_unavailable' })
  assert.throws(() => store.cancelGroup('g1', 'host'), { code: 'storage_unavailable' })
  assert.equal(data.get('groups'), original)
})

test('UConn wall times convert independently of device timezone and reject invalid DST/calendar values', () => {
  assert.equal(parseUConnInput('2026-11-22T15:00'), '2026-11-22T20:00:00.000Z')
  assert.equal(parseUConnInput('2027-07-01T15:00'), '2027-07-01T19:00:00.000Z')
  assert.equal(formatUConnInput('2027-07-01T19:00:00Z'), '2027-07-01T15:00')
  assert.equal(parseUConnInput('2027-03-14T02:30'), '')
  assert.equal(parseUConnInput('2027-02-30T15:00'), '')
  assert.equal(parseUConnInput(''), '')
  assert.equal(formatUConnInput('invalid'), '')
})

test('all four Classic marker types persist on creation and when the store is reopened', () => {
  const { store, data } = setup([])
  for (const markerType of MARKER_TYPES) {
    const created = store.createGroup(input({ markerType }), { id: 'host', displayName: 'Host' })
    assert.equal(created.markerType, markerType)
    const reopened = createLocalGroupStore({
      storage: {
        getItem: (key) => data.get(key) ?? null,
        setItem: (key, value) => data.set(key, value),
      },
      key: 'groups',
      locations: ['Student Union'],
      seedGroups: () => [],
      now: () => now,
    })
    assert.equal(reopened.getGroupById(created.id, 'alice').markerType, markerType)
    assert.equal(
      JSON.parse(data.get('groups')).find((g) => g.id === created.id).markerType,
      markerType,
    )
  }
})

test('legacy groups use Quiet study without rewriting saved data, and omitted edits retain their type', () => {
  const { store, data } = setup()
  store.listGroups('host', filters)
  const original = data.get('groups')
  assert.equal(markerTypeOrDefault(store.getGroupById('g1', 'host').markerType), 'quiet')
  assert.equal(data.get('groups'), original)
  const created = store.createGroup(input(), { id: 'host', displayName: 'Host' })
  assert.equal(created.markerType, 'quiet')
  store.updateGroup('g1', edits({ markerType: 'help' }), 'host')
  assert.equal(store.updateGroup('g1', edits(), 'host').markerType, 'help')
})

test('organizers can change each marker type without changing identity, schedule, or membership', () => {
  const { store } = setup()
  store.joinGroup('g1', 'alice')
  for (const markerType of MARKER_TYPES) {
    const updated = store.updateGroup('g1', edits({ markerType }), 'host')
    assert.equal(updated.markerType, markerType)
    for (const key of ['id', 'organizerId', 'startsAt', 'endsAt', 'location'])
      assert.equal(updated[key], group()[key])
    assert.deepEqual(updated.memberIds, ['host', 'alice'])
    assert.equal(store.getGroupForEditing('g1', 'host').markerType, markerType)
  }
  assert.throws(() => store.updateGroup('g1', edits({ markerType: 'exam' }), 'alice'), {
    code: 'forbidden',
  })
})

test('invalid types are rejected on creation/edit/read, and failed type saves preserve storage', () => {
  const { store, data, blockWrites } = setup()
  store.listGroups('host', filters)
  const original = data.get('groups')
  for (const markerType of ['', null, 1, 'other', '__proto__']) {
    assert.throws(
      () => store.createGroup(input({ markerType }), { id: 'host', displayName: 'Host' }),
      { code: 'validation_error' },
    )
    assert.throws(() => store.updateGroup('g1', edits({ markerType }), 'host'), {
      code: 'validation_error',
    })
    assert.equal(data.get('groups'), original)
  }
  blockWrites()
  assert.throws(() => store.updateGroup('g1', edits({ markerType: 'help' }), 'host'), {
    code: 'storage_unavailable',
  })
  assert.equal(data.get('groups'), original)
  const corrupt = JSON.stringify([group({ markerType: 'other' })])
  data.set('groups', corrupt)
  assert.throws(() => store.getGroupById('g1', 'host'), { code: 'invalid_storage' })
  assert.equal(data.get('groups'), corrupt)
})

test('type survives membership changes and cancellation', () => {
  const { store } = setup([group({ markerType: 'exam' })])
  assert.equal(store.joinGroup('g1', 'alice').markerType, 'exam')
  assert.equal(store.leaveGroup('g1', 'alice').markerType, 'exam')
  assert.equal(store.cancelGroup('g1', 'host').markerType, 'exam')
  assert.equal(store.getMyGroups('host')[0].markerType, 'exam')
})

test('map HTML preserves each Classic glyph/color and all availability/selection/stack states', () => {
  const options = { seats: 3, count: 1, selected: false, own: false, soon: '' }
  assert.equal(MARKER_TYPES.length, 4)
  for (const type of MARKER_TYPES) {
    const html = markerMarkup({ ...options, type })
    assert.ok(html.includes(`hh-marker-${type}`))
    assert.ok(html.includes(`d="${MARKER_DESIGNS[type].glyph}"`))
    assert.ok(html.includes(`--hh-marker-color:${MARKER_DESIGNS[type].color}`))
    assert.ok(markerMarkup({ ...options, type, seats: 0 }).includes('is-full'))
    assert.ok(markerMarkup({ ...options, type, seats: 1 }).includes('is-last'))
    assert.ok(markerMarkup({ ...options, type, soon: '3:00 PM' }).includes('is-soon'))
    const stack = markerMarkup({ ...options, type, selected: true, own: true, count: 3 })
    for (const text of ['is-selected', 'is-stacked', 'YOU', '3 groups'])
      assert.ok(stack.includes(text))
  }
  assert.ok(markerMarkup(options).includes('hh-marker-quiet'))
})

test('React selector, preview glyphs, and badges render every type with one selected radio', async () => {
  const { createServer } = await import('vite')
  const { createElement } = await import('react')
  const { renderToStaticMarkup } = await import('react-dom/server')
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
  try {
    const { MarkerGlyph, MarkerBadge } = await vite.ssrLoadModule(
      '/src/components/groups/GroupMarker.tsx',
    )
    const { default: Selector } = await vite.ssrLoadModule(
      '/src/components/groups/MarkerTypeSelector.tsx',
    )
    for (const type of MARKER_TYPES) {
      const glyph = renderToStaticMarkup(createElement(MarkerGlyph, { type }))
      assert.ok(glyph.includes(MARKER_DESIGNS[type].glyph))
      assert.ok(glyph.includes(MARKER_DESIGNS[type].color))
      assert.ok(
        renderToStaticMarkup(createElement(MarkerBadge, { type })).includes(
          MARKER_DESIGNS[type].label,
        ),
      )
      const selector = renderToStaticMarkup(
        createElement(Selector, { value: type, onChange: () => {} }),
      )
      assert.equal((selector.match(/type="radio"/g) ?? []).length, 4)
      assert.equal((selector.match(/checked=""/g) ?? []).length, 1)
      const checkedInput = selector.match(/<input[^>]*checked=""[^>]*>/)?.[0] ?? ''
      assert.ok(checkedInput.includes(`value="${type}"`))
      assert.ok(!selector.includes('not available'))
    }
  } finally {
    await vite.close()
  }
})

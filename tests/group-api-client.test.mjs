import assert from 'node:assert/strict'
import test from 'node:test'
import { createGroupApiService, uconnDayRange } from '../src/services/groupApi.ts'
import { GroupError } from '../src/services/localGroupStore.ts'

const LOCATIONS = [
  {
    id: 'homer-babbidge-library',
    name: 'Homer Babbidge Library',
    latitude: 41.8066,
    longitude: -72.2518,
    details: '',
    hoursUrl: null,
  },
  {
    id: 'student-union',
    name: 'Student Union',
    latitude: 41.8071,
    longitude: -72.2547,
    details: '',
    hoursUrl: null,
  },
]

const apiGroup = (changes = {}) => ({
  id: 'a0000000-0000-4000-8000-000000000001',
  markerType: 'exam',
  title: 'Midterm review',
  course: 'CSE 2050',
  description: '',
  location: { id: 'student-union', name: 'Student Union' },
  roomSpot: 'Food Court',
  startsAt: '2026-12-05T23:00:00.000Z',
  endsAt: '2026-12-06T01:00:00.000Z',
  capacity: 6,
  memberCount: 2,
  availableSpots: 4,
  status: 'upcoming',
  organizer: { displayName: 'Alex' },
  viewer: { isMember: true, isOrganizer: true },
  ...changes,
})

// A fake server: records each request and answers from the given handler.
function fakeServer(handler) {
  const calls = []
  const request = async (path, init = {}) => {
    const call = {
      path,
      method: init.method ?? 'GET',
      body: init.body === undefined ? undefined : JSON.parse(init.body),
    }
    calls.push(call)
    const [status, body] = await handler(call)
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
  }
  return { calls, service: createGroupApiService(request, async () => LOCATIONS) }
}

const filters = (changes = {}) => ({
  query: '',
  location: '',
  date: '',
  timeOfDay: '',
  hasSpots: false,
  ...changes,
})

test('uconnDayRange converts a UConn calendar day to UTC, including DST days', () => {
  assert.deepEqual(uconnDayRange('2026-12-05'), {
    from: '2026-12-05T05:00:00.000Z',
    to: '2026-12-06T05:00:00.000Z',
  })
  // Clocks spring forward on 2027-03-14, so that day is 23 hours long.
  assert.deepEqual(uconnDayRange('2027-03-14'), {
    from: '2027-03-14T05:00:00.000Z',
    to: '2027-03-15T04:00:00.000Z',
  })
  assert.equal(uconnDayRange('2026-13-40'), null)
  assert.equal(uconnDayRange('tomorrow'), null)
})

test('listGroups sends API filters and returns GroupView objects with location names', async () => {
  const { calls, service } = fakeServer(() => [200, [apiGroup()]])
  const groups = await service.listGroups(
    filters({
      query: '  CSE2050 ',
      location: 'Student Union',
      date: '2026-12-05',
      timeOfDay: 'evening',
      hasSpots: true,
    }),
  )
  const url = new URL(calls[0].path, 'http://x')
  assert.equal(url.pathname, '/api/groups')
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    q: 'CSE2050',
    location: 'student-union',
    from: '2026-12-05T05:00:00.000Z',
    to: '2026-12-06T05:00:00.000Z',
    timeOfDay: 'evening',
    hasSpots: 'true',
  })
  assert.equal(groups[0].location, 'Student Union')
  assert.equal(groups[0].availableSpots, 4)
  assert.equal(groups[0].roomSpot, 'Food Court')

  await service.listGroups()
  assert.equal(calls[1].path, '/api/groups')
})

test('listGroups returns nothing for a building the server does not offer, without a request', async () => {
  const { calls, service } = fakeServer(() => [200, []])
  assert.deepEqual(await service.listGroups(filters({ location: 'Gentry Building' })), [])
  assert.equal(calls.length, 0)
})

test('getMyGroups and getGroupById use the right paths and keep the roster', async () => {
  const members = [{ displayName: 'Alex', isOrganizer: true }]
  const { calls, service } = fakeServer((call) =>
    call.path.includes('mine') ? [200, [apiGroup()]] : [200, apiGroup({ members })],
  )
  await service.getMyGroups()
  assert.equal(calls[0].path, '/api/groups?mine=true')
  const group = await service.getGroupById('a0000000-0000-4000-8000-000000000001')
  assert.equal(calls[1].path, '/api/groups/a0000000-0000-4000-8000-000000000001')
  assert.deepEqual(group.members, members)
  await service.getGroupById('../profile')
  assert.equal(calls[2].path, '/api/groups/..%2Fprofile')
})

test('getGroupForEditing refuses non-organizers and closed groups', async () => {
  const cases = [
    [{ viewer: { isMember: true, isOrganizer: false } }, 'forbidden'],
    [{ status: 'cancelled' }, 'group_cancelled'],
    [{ status: 'expired' }, 'group_expired'],
  ]
  for (const [changes, code] of cases) {
    const { service } = fakeServer(() => [200, apiGroup(changes)])
    await assert.rejects(service.getGroupForEditing('id'), (error) => {
      assert.ok(error instanceof GroupError)
      assert.equal(error.code, code)
      return true
    })
  }
  const { service } = fakeServer(() => [200, apiGroup()])
  assert.equal((await service.getGroupForEditing('id')).title, 'Midterm review')
})

test('createGroup posts the location id and returns the new group', async () => {
  const { calls, service } = fakeServer(() => [201, apiGroup()])
  const input = {
    markerType: 'exam',
    title: 'Midterm review',
    course: 'CSE 2050',
    description: '',
    location: 'Student Union',
    startsAt: '2026-12-05T23:00:00.000Z',
    endsAt: '2026-12-06T01:00:00.000Z',
    capacity: 6,
  }
  const group = await service.createGroup(input)
  assert.equal(group.id, apiGroup().id)
  assert.deepEqual(calls[0], {
    path: '/api/groups',
    method: 'POST',
    body: {
      title: 'Midterm review',
      course: 'CSE 2050',
      description: '',
      locationId: 'student-union',
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      capacity: 6,
      markerType: 'exam',
    },
  })
  // A building the server does not offer fails before any request, as a form field error.
  await assert.rejects(service.createGroup({ ...input, location: 'Gentry Building' }), (error) => {
    assert.equal(error.code, 'validation_error')
    assert.ok(error.fields.location)
    return true
  })
  assert.equal(calls.length, 1)
})

test('API validation errors become GroupError fields the form understands', async () => {
  const { service } = fakeServer(() => [
    400,
    {
      error: {
        code: 'validation_error',
        message: 'Some fields are invalid.',
        fields: {
          locationId: 'Choose a supported campus location.',
          startsAt: 'Choose a start time in the future.',
          organizerId: 'This field is not accepted.',
        },
      },
    },
  ])
  await assert.rejects(
    service.createGroup({
      markerType: 'quiet',
      title: 'x',
      course: 'x',
      description: '',
      location: 'Student Union',
      startsAt: '2026-12-05T23:00:00.000Z',
      endsAt: '2026-12-06T01:00:00.000Z',
      capacity: 4,
    }),
    (error) => {
      assert.ok(error instanceof GroupError)
      assert.equal(error.message, 'Some fields are invalid.')
      assert.deepEqual(error.fields, {
        location: 'Choose a supported campus location.',
        startsAt: 'Choose a start time in the future.',
      })
      return true
    },
  )
})

test('updateGroup and cancelGroup send only what is needed', async () => {
  const { calls, service } = fakeServer((call) => [
    200,
    apiGroup(call.path.endsWith('/cancel') ? { status: 'cancelled' } : { title: 'Renamed' }),
  ])
  assert.equal(
    (await service.updateGroup('g1', { title: 'Renamed', capacity: undefined })).title,
    'Renamed',
  )
  assert.deepEqual(calls[0], {
    path: '/api/groups/g1',
    method: 'PATCH',
    body: { title: 'Renamed' },
  })
  assert.equal((await service.cancelGroup('g1')).status, 'cancelled')
  assert.deepEqual(calls[1], { path: '/api/groups/g1/cancel', method: 'POST', body: undefined })
})

test('server rule errors keep their code and readable message', async () => {
  const { service } = fakeServer(() => [
    409,
    {
      error: {
        code: 'capacity_below_members',
        message: 'Capacity cannot be lower than the 3 current members.',
      },
    },
  ])
  await assert.rejects(service.updateGroup('g1', { capacity: 2 }), {
    code: 'capacity_below_members',
    message: 'Capacity cannot be lower than the 3 current members.',
  })
})

test('membership requests distinguish a missing endpoint from a hidden group', async () => {
  const missing = fakeServer(() => [
    404,
    { error: { code: 'not_found', message: 'This route does not exist.' } },
  ])
  for (const action of ['joinGroup', 'leaveGroup'])
    await assert.rejects(missing.service[action]('g1'), { code: 'not_available' })
  assert.deepEqual(
    missing.calls.map((call) => call.path),
    ['/api/groups/g1/join', '/api/groups/g1/leave'],
  )

  // A missing group is still reported as not_found, not as a missing endpoint.
  const hidden = fakeServer(() => [
    404,
    { error: { code: 'not_found', message: 'This group does not exist.' } },
  ])
  await assert.rejects(hidden.service.joinGroup('g1'), { code: 'not_found' })

  // A successful endpoint returns the updated shared group.
  const ready = fakeServer(() => [200, apiGroup({ memberCount: 3 })])
  assert.equal((await ready.service.joinGroup('g1')).memberCount, 3)
})

test('API client rejects incomplete and invalid indoor coordinates', async () => {
  for (const placement of [
    { floor: '1' },
    { floor: '1', pinX: -1, pinY: 50 },
    { floor: '1', pinX: 50, pinY: 101 },
    { pinX: 50, pinY: 50 },
    { floor: 1, pinX: 50, pinY: 50 },
  ]) {
    const { service } = fakeServer(() => [200, apiGroup(placement)])
    await assert.rejects(service.getGroupById('g1'), { code: 'groups_unavailable' })
  }
})

test('successful writes notify mounted views; failed writes do not', async () => {
  const previous = globalThis.window
  const target = new EventTarget()
  let changes = 0
  target.addEventListener('husky-huddle:groups-changed', () => {
    changes++
  })
  globalThis.window = target
  try {
    const ready = fakeServer(() => [200, apiGroup()])
    await ready.service.joinGroup('g1')
    await ready.service.leaveGroup('g1')
    await ready.service.updateGroup('g1', { title: 'Updated' })
    await ready.service.cancelGroup('g1')
    assert.equal(changes, 4)
    const full = fakeServer(() => [
      409,
      { error: { code: 'group_full', message: 'No spots left.' } },
    ])
    await assert.rejects(full.service.joinGroup('g1'), { code: 'group_full' })
    assert.equal(changes, 4)
  } finally {
    if (previous === undefined) delete globalThis.window
    else globalThis.window = previous
  }
})

test('network, sign-in, and malformed responses become GroupErrors', async () => {
  const offline = createGroupApiService(async () => {
    throw new TypeError('fetch failed')
  })
  await assert.rejects(offline.getMyGroups(), {
    code: 'network_error',
    message: 'Could not reach the study group server. Please try again.',
  })
  const signedOut = createGroupApiService(async () => {
    throw new Error('Sign in before continuing.')
  })
  await assert.rejects(signedOut.getMyGroups(), { message: 'Sign in before continuing.' })
  for (const body of ['not json', { not: 'a list' }, [{ id: 'x' }]]) {
    const { service } = fakeServer(() => [200, body])
    await assert.rejects(service.getMyGroups(), { code: 'groups_unavailable' })
  }
})

test('addSampleGroups explains where sample data comes from in API mode', async () => {
  const { service } = fakeServer(() => [200, []])
  await assert.rejects(service.addSampleGroups(), { code: 'not_available', message: /db:reset/ })
})

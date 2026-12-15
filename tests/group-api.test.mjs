import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { createApp } from '../server/src/app.ts'
import { createDatabasePool } from '../server/src/database.ts'
import {
  createGroupRepository,
  groupErrorResponse,
  parseCreateGroup,
  parseGroupEdits,
  parseGroupFilters,
} from '../server/src/groups.ts'

const identity = (id) => ({
  id,
  email: `${id}@uconn.edu`,
  email_confirmed_at: '2026-12-01T12:00:00Z',
})

const sampleGroup = {
  id: 'a0000000-0000-4000-8000-000000000001',
  markerType: 'exam',
  title: 'Midterm review',
  course: 'CSE 2050',
  description: '',
  location: { id: 'homer-babbidge-library', name: 'Homer Babbidge Library' },
  roomSpot: null,
  startsAt: '2026-12-03T23:00:00.000Z',
  endsAt: '2026-12-04T01:00:00.000Z',
  capacity: 6,
  memberCount: 3,
  availableSpots: 3,
  status: 'upcoming',
  organizer: { displayName: 'Alex' },
  viewer: { isMember: true, isOrganizer: false },
}

const noDefaults = { hasSpots: false, mine: false }

async function withApi(groups, run) {
  const server = createApp({
    groups,
    verifyToken: async (token) => (token === 'a' ? identity(token) : null),
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}`
  // GET by default. Pass { method, body } for writes; objects are sent as JSON.
  const request = (path = '/api/groups', token = 'a', { method = 'GET', body } = {}) =>
    fetch(`${base}${path}`, {
      method,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    })
  try {
    await run(request)
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
}

const mustNotRun = async () => {
  throw new Error('Must not run')
}

// Route tests (no database) ---------------------------------------------------------

test('GET /api/groups requires a valid token before any repository access', async () => {
  await withApi({ hasProfile: mustNotRun, list: mustNotRun }, async (request) => {
    for (const token of ['', 'invalid']) {
      const response = await request('/api/groups', token)
      assert.equal(response.status, 401)
    }
  })
})

test('GET /api/groups returns profile_required for a student without a profile', async () => {
  await withApi({ hasProfile: async () => false, list: mustNotRun }, async (request) => {
    const response = await request()
    assert.equal(response.status, 403)
    assert.equal((await response.json()).error.code, 'profile_required')
  })
})

test('GET /api/groups passes the verified viewer and parsed filters to the repository', async () => {
  const calls = []
  await withApi(
    {
      hasProfile: async () => true,
      list: async (viewer, filters) => {
        calls.push({ viewer, filters })
        return [sampleGroup]
      },
    },
    async (request) => {
      const response = await request(
        '/api/groups?q=%20CSE2050%20&location=student-union&from=2026-12-01T05:00:00Z' +
          '&to=2026-12-02T05:00:00Z&timeOfDay=evening&hasSpots=true&mine=false&unknown=x',
      )
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('cache-control'), 'no-store')
      assert.deepEqual(await response.json(), [sampleGroup])
      assert.equal((await request()).status, 200)
    },
  )
  assert.deepEqual(calls, [
    {
      viewer: 'a',
      filters: {
        q: 'CSE2050',
        location: 'student-union',
        from: '2026-12-01T05:00:00.000Z',
        to: '2026-12-02T05:00:00.000Z',
        timeOfDay: 'evening',
        hasSpots: true,
        mine: false,
      },
    },
    { viewer: 'a', filters: noDefaults },
  ])
})

test('GET /api/groups rejects invalid filters with field errors before reading data', async () => {
  await withApi({ hasProfile: mustNotRun, list: mustNotRun }, async (request) => {
    const cases = {
      [`q=${'x'.repeat(101)}`]: 'q',
      'location=Student%20Union': 'location',
      'from=yesterday': 'from',
      'to=2026-12-01': 'to',
      'from=2026-12-02T00:00:00Z&to=2026-12-01T00:00:00Z': 'to',
      'timeOfDay=night': 'timeOfDay',
      'hasSpots=yes': 'hasSpots',
      'mine=1': 'mine',
      'q=a&q=b': 'q',
    }
    for (const [query, field] of Object.entries(cases)) {
      const response = await request(`/api/groups?${query}`)
      assert.equal(response.status, 400, query)
      const body = await response.json()
      assert.equal(body.error.code, 'validation_error')
      assert.ok(body.error.fields[field], `${query} should flag ${field}`)
    }
  })
})

test('GET /api/groups returns database_unavailable without details', async () => {
  await withApi(undefined, async (request) => {
    const response = await request()
    assert.equal(response.status, 503)
    assert.equal((await response.json()).error.code, 'database_unavailable')
  })
  await withApi(
    {
      hasProfile: async () => true,
      list: async () => {
        throw new Error('password=hunter2 connection refused')
      },
    },
    async (request) => {
      const response = await request()
      assert.equal(response.status, 503)
      assert.equal((await response.text()).includes('hunter2'), false)
    },
  )
})

test('parseGroupFilters trims text and treats blank values as absent', () => {
  assert.deepEqual(parseGroupFilters({ q: '   ', location: '' }), noDefaults)
  assert.deepEqual(parseGroupFilters({ q: '  calc  ' }), { ...noDefaults, q: 'calc' })
})

// Database tests (local Supabase only) ---------------------------------------------

const USERS = {
  organizer: 'bbbbbbbb-0000-4000-8000-000000000001',
  member: 'bbbbbbbb-0000-4000-8000-000000000002',
  outsider: 'bbbbbbbb-0000-4000-8000-000000000003',
  noProfile: 'bbbbbbbb-0000-4000-8000-000000000004',
}
const GROUPS = {
  evening: 'cccccccc-0000-4000-8000-000000000001',
  fullMorning: 'cccccccc-0000-4000-8000-000000000002',
  cancelled: 'cccccccc-0000-4000-8000-000000000003',
  expired: 'cccccccc-0000-4000-8000-000000000004',
}
const OURS = new Set(Object.values(GROUPS))

// Creates test students and groups inside the caller's transaction.
async function seedFixtures(client) {
  await client.query(
    `insert into auth.users (id, email) values
       ($1, 'zz.organizer@uconn.edu'), ($2, 'zz.member@uconn.edu'),
       ($3, 'zz.outsider@uconn.edu'), ($4, 'zz.noprofile@uconn.edu')`,
    [USERS.organizer, USERS.member, USERS.outsider, USERS.noProfile],
  )
  await client.query(
    `insert into public.profiles (id, display_name, major, graduation_year) values
       ($1, 'ZZ Organizer', 'Computer Science', 2027),
       ($2, 'ZZ Member', 'Biology', 2028),
       ($3, 'ZZ Outsider', 'History', 2027)`,
    [USERS.organizer, USERS.member, USERS.outsider],
  )
  // Times are UConn wall-clock hours two days from now, so the time-of-day filter is predictable.
  await client.query(
    `with day as (select date_trunc('day', now() at time zone 'America/New_York') as d)
     insert into public.study_groups
       (id, marker_type, title, course, description, location_id, room_spot,
        starts_at, ends_at, capacity, organizer_id, status, cancelled_at)
     select g.id::uuid, g.marker, g.title, g.course, g.description, g.location, g.spot,
            ((select d from day) + g.starts) at time zone 'America/New_York',
            ((select d from day) + g.starts + interval '1 hour') at time zone 'America/New_York',
            g.capacity, $5::uuid, g.status, case when g.status = 'cancelled' then now() end
     from (values
       ($1, 'exam', 'ZZ evening review', 'ZZT 9001', 'Bring 100% effort', 'student-union',
        'Commuter Lounge', interval '2 days 18 hours', 6, 'scheduled'),
       ($2, 'help', 'ZZ morning help', 'ZZT 9002', '', 'homer-babbidge-library',
        null, interval '2 days 9 hours', 2, 'scheduled'),
       ($3, 'quiet', 'ZZ cancelled session', 'ZZT 9003', '', 'homer-babbidge-library',
        null, interval '3 days 10 hours', 4, 'cancelled'),
       ($4, 'talk', 'ZZ expired session', 'ZZT 9004', '', 'student-union',
        null, interval '-1 day 15 hours', 4, 'scheduled')
     ) as g (id, marker, title, course, description, location, spot, starts, capacity, status)`,
    [GROUPS.evening, GROUPS.fullMorning, GROUPS.cancelled, GROUPS.expired, USERS.organizer],
  )
  await client.query(
    `insert into public.memberships (group_id, profile_id)
     select id, organizer_id from public.study_groups where id = any($1::uuid[])`,
    [Object.values(GROUPS)],
  )
  await client.query(
    `insert into public.memberships (group_id, profile_id) values
       ($1, $5), ($2, $5), ($3, $5), ($4, $5)`,
    [GROUPS.evening, GROUPS.fullMorning, GROUPS.cancelled, GROUPS.expired, USERS.member],
  )
}

const ids = (groups) => groups.map((group) => group.id).filter((id) => OURS.has(id))

test('repository lists groups by the MVP visibility rules and filters (local database)', {
  skip: !process.env.DATABASE_URL && 'set DATABASE_URL (server/.env) to run',
}, async () => {
  const pool = createDatabasePool(process.env.DATABASE_URL)
  const client = await pool.connect()
  try {
    await client.query('begin')
    await seedFixtures(client)
    const groups = createGroupRepository(client)
    const list = (viewer, filters = {}) => groups.list(viewer, { ...noDefaults, ...filters })

    assert.equal(await groups.hasProfile(USERS.outsider), true)
    assert.equal(await groups.hasProfile(USERS.noProfile), false)

    // Discovery: upcoming only, full groups included, ordered by start time.
    const discovered = await list(USERS.outsider)
    assert.deepEqual(ids(discovered), [GROUPS.fullMorning, GROUPS.evening])
    const full = discovered.find((group) => group.id === GROUPS.fullMorning)
    assert.equal(full.availableSpots, 0)
    assert.equal(full.memberCount, 2)
    assert.deepEqual(full.viewer, { isMember: false, isOrganizer: false })

    // Response shape: names only, no emails, account ids, or member lists.
    const evening = discovered.find((group) => group.id === GROUPS.evening)
    assert.deepEqual(evening.location, { id: 'student-union', name: 'Student Union' })
    assert.equal(evening.roomSpot, 'Commuter Lounge')
    assert.equal(evening.status, 'upcoming')
    assert.deepEqual(evening.organizer, { displayName: 'ZZ Organizer' })
    const text = JSON.stringify(discovered)
    for (const secret of [...Object.values(USERS), '@uconn.edu', 'organizerId', 'memberIds'])
      assert.equal(text.includes(secret), false, `response must not contain ${secret}`)

    // My groups: current memberships, including cancelled and expired.
    const mine = await list(USERS.member, { mine: true })
    assert.deepEqual(new Set(ids(mine)), OURS)
    assert.equal(mine.find((group) => group.id === GROUPS.cancelled).status, 'cancelled')
    assert.equal(mine.find((group) => group.id === GROUPS.expired).status, 'expired')
    assert.deepEqual(ids(await list(USERS.outsider, { mine: true })), [])
    const organizerView = (await list(USERS.organizer)).find((group) => group.id === GROUPS.evening)
    assert.deepEqual(organizerView.viewer, { isMember: true, isOrganizer: true })

    // Filters.
    assert.deepEqual(ids(await list(USERS.outsider, { hasSpots: true })), [GROUPS.evening])
    assert.deepEqual(ids(await list(USERS.outsider, { timeOfDay: 'evening' })), [GROUPS.evening])
    assert.deepEqual(ids(await list(USERS.outsider, { timeOfDay: 'morning' })), [
      GROUPS.fullMorning,
    ])
    assert.deepEqual(ids(await list(USERS.outsider, { timeOfDay: 'afternoon' })), [])
    assert.deepEqual(ids(await list(USERS.outsider, { location: 'homer-babbidge-library' })), [
      GROUPS.fullMorning,
    ])
    assert.deepEqual(ids(await list(USERS.outsider, { q: 'zzt9001' })), [GROUPS.evening])
    assert.deepEqual(ids(await list(USERS.outsider, { q: 'MORNING help' })), [GROUPS.fullMorning])
    // "%" is matched literally, not as a wildcard.
    assert.deepEqual(ids(await list(USERS.outsider, { q: '100%' })), [GROUPS.evening])
    assert.deepEqual(ids(await list(USERS.outsider, { q: '_' })), [])

    const evenStart = evening.startsAt
    assert.deepEqual(ids(await list(USERS.outsider, { from: evenStart })), [GROUPS.evening])
    assert.deepEqual(ids(await list(USERS.outsider, { to: evenStart })), [GROUPS.fullMorning])
  } finally {
    await client.query('rollback')
    client.release()
    await pool.end()
  }
})

// GET /api/groups/:id route tests (no database) ------------------------------------

const GROUP_PATH = `/api/groups/${sampleGroup.id}`

test('GET /api/groups/:id requires a valid token and a profile', async () => {
  await withApi({ hasProfile: mustNotRun, get: mustNotRun }, async (request) => {
    assert.equal((await request(GROUP_PATH, '')).status, 401)
    assert.equal((await request(GROUP_PATH, 'invalid')).status, 401)
  })
  await withApi({ hasProfile: async () => false, get: mustNotRun }, async (request) => {
    const response = await request(GROUP_PATH)
    assert.equal(response.status, 403)
    assert.equal((await response.json()).error.code, 'profile_required')
  })
})

test('GET /api/groups/:id returns the group for the verified viewer, uncached', async () => {
  const calls = []
  const withRoster = {
    ...sampleGroup,
    members: [
      { displayName: 'Alex', isOrganizer: true },
      { displayName: 'Sam', isOrganizer: false },
    ],
  }
  await withApi(
    {
      hasProfile: async () => true,
      get: async (viewer, id) => {
        calls.push([viewer, id])
        return withRoster
      },
    },
    async (request) => {
      const response = await request(GROUP_PATH)
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('cache-control'), 'no-store')
      assert.deepEqual(await response.json(), withRoster)
    },
  )
  assert.deepEqual(calls, [['a', sampleGroup.id]])
})

test('GET /api/groups/:id answers missing and hidden groups with the same 404', async () => {
  await withApi({ hasProfile: async () => true, get: async () => null }, async (request) => {
    for (const path of [GROUP_PATH, '/api/groups/not-a-uuid']) {
      const response = await request(path)
      assert.equal(response.status, 404)
      assert.deepEqual(await response.json(), {
        error: { code: 'not_found', message: 'This group does not exist.' },
      })
    }
  })
})

test('GET /api/groups/:id returns database_unavailable without details', async () => {
  await withApi(
    {
      hasProfile: async () => true,
      get: async () => {
        throw new Error('password=hunter2')
      },
    },
    async (request) => {
      const response = await request(GROUP_PATH)
      assert.equal(response.status, 503)
      assert.equal((await response.text()).includes('hunter2'), false)
    },
  )
})

test('repository get rejects malformed ids without querying the database', async () => {
  const groups = createGroupRepository({ query: mustNotRun })
  for (const id of ['not-a-uuid', '', "a0000000-0000-4000-8000-00000000000'; drop"])
    assert.equal(await groups.get(USERS.member, id), null)
})

test('repository get applies visibility and member-only rosters (local database)', {
  skip: !process.env.DATABASE_URL && 'set DATABASE_URL (server/.env) to run',
}, async () => {
  const pool = createDatabasePool(process.env.DATABASE_URL)
  const client = await pool.connect()
  try {
    await client.query('begin')
    await seedFixtures(client)
    const groups = createGroupRepository(client)

    // Upcoming: any student sees it; only members get the roster.
    const asOutsider = await groups.get(USERS.outsider, GROUPS.evening)
    assert.equal(asOutsider.status, 'upcoming')
    assert.deepEqual(asOutsider.viewer, { isMember: false, isOrganizer: false })
    assert.equal('members' in asOutsider, false)

    const asOrganizer = await groups.get(USERS.organizer, GROUPS.evening)
    assert.deepEqual(asOrganizer.viewer, { isMember: true, isOrganizer: true })
    assert.deepEqual(asOrganizer.members, [
      { displayName: 'ZZ Organizer', isOrganizer: true },
      { displayName: 'ZZ Member', isOrganizer: false },
    ])

    // Cancelled and expired: current members only. Others get null (404).
    for (const [id, status] of [
      [GROUPS.cancelled, 'cancelled'],
      [GROUPS.expired, 'expired'],
    ]) {
      const asMember = await groups.get(USERS.member, id)
      assert.equal(asMember.status, status)
      assert.equal(asMember.members.length, 2)
      assert.equal(await groups.get(USERS.outsider, id), null)
    }

    // A former member is treated like any non-member.
    await client.query('delete from public.memberships where group_id = $1 and profile_id = $2', [
      GROUPS.cancelled,
      USERS.member,
    ])
    assert.equal(await groups.get(USERS.member, GROUPS.cancelled), null)

    // Unknown group.
    assert.equal(await groups.get(USERS.member, 'dddddddd-0000-4000-8000-000000000000'), null)

    // No emails or account ids, including in the roster.
    const text = JSON.stringify(asOrganizer)
    for (const secret of [...Object.values(USERS), '@uconn.edu'])
      assert.equal(text.includes(secret), false, `response must not contain ${secret}`)
  } finally {
    await client.query('rollback')
    client.release()
    await pool.end()
  }
})

test('repository get falls back to the non-member view if the viewer just left', async () => {
  const row = (status) => ({
    id: sampleGroup.id,
    marker_type: 'exam',
    title: 'Review',
    course: 'CSE 2050',
    description: '',
    location_id: 'student-union',
    location_name: 'Student Union',
    room_spot: null,
    starts_at: new Date('2026-12-03T23:00:00Z'),
    ends_at: new Date('2026-12-04T01:00:00Z'),
    capacity: 4,
    member_count: 2,
    open_spots: 2,
    api_status: status,
    organizer_name: 'Alex',
    is_organizer: false,
    is_member: true,
  })
  const leftDuringRequest = (status) => ({
    query: async (sql) => {
      if (sql.includes('group_roster'))
        throw Object.assign(new Error('not_found'), { code: 'P0001' })
      return { rows: [row(status)] }
    },
  })
  const upcoming = await createGroupRepository(leftDuringRequest('upcoming')).get(
    USERS.member,
    sampleGroup.id,
  )
  assert.deepEqual(upcoming.viewer, { isMember: false, isOrganizer: false })
  assert.equal('members' in upcoming, false)
  assert.equal(
    await createGroupRepository(leftDuringRequest('cancelled')).get(USERS.member, sampleGroup.id),
    null,
  )
})

// POST /api/groups (create) ---------------------------------------------------------

const DAY = 24 * 60 * 60 * 1000
const validCreate = () => ({
  title: '  Graph algorithms review  ',
  course: 'CSE 3500',
  locationId: 'homer-babbidge-library',
  startsAt: new Date(Date.now() + 2 * DAY).toISOString(),
  endsAt: new Date(Date.now() + 2 * DAY + 2 * 60 * 60 * 1000).toISOString(),
  capacity: 5,
  floor: '1',
  pinX: 12.8,
  pinY: 34,
})
const post = (body) => ['/api/groups', 'a', { method: 'POST', body }]
const databaseError = (message, detail, code = 'P0001') =>
  Object.assign(new Error(message), { code, detail })

test('parseCreateGroup trims text and fills defaults', () => {
  const body = validCreate()
  assert.deepEqual(parseCreateGroup({ ...body, roomSpot: '  ' }), {
    markerType: 'quiet',
    title: 'Graph algorithms review',
    course: 'CSE 3500',
    description: '',
    locationId: 'homer-babbidge-library',
    roomSpot: null,
    startsAt: body.startsAt,
    endsAt: body.endsAt,
    capacity: 5,
    pin: { floor: '1', x: 12.8, y: 34, tableCode: '1-11' },
  })
  const full = parseCreateGroup({
    ...body,
    markerType: 'exam',
    description: ' Bring notes ',
    roomSpot: ' Level 4 ',
  })
  assert.equal(full.markerType, 'exam')
  assert.equal(full.description, 'Bring notes')
  assert.equal(full.roomSpot, 'Level 4')
})

test('POST /api/groups rejects invalid fields before any database access', async () => {
  const start = validCreate().startsAt
  const cases = [
    [{ title: '   ' }, 'title'],
    [{ title: 'x'.repeat(81) }, 'title'],
    [{ course: '' }, 'course'],
    [{ description: 'x'.repeat(501) }, 'description'],
    [{ description: 5 }, 'description'],
    [{ locationId: 'Student Union' }, 'locationId'],
    [{ locationId: undefined }, 'locationId'],
    [{ roomSpot: 'x'.repeat(81) }, 'roomSpot'],
    [{ startsAt: 'tomorrow' }, 'startsAt'],
    [{ startsAt: new Date(Date.now() - 60000).toISOString() }, 'startsAt'],
    [{ endsAt: start }, 'endsAt'],
    [{ capacity: 1 }, 'capacity'],
    [{ capacity: 51 }, 'capacity'],
    [{ capacity: 4.5 }, 'capacity'],
    [{ capacity: '4' }, 'capacity'],
    [{ markerType: 'party' }, 'markerType'],
    [{ organizerId: 'someone-else' }, 'organizerId'],
    [{ status: 'cancelled' }, 'status'],
  ]
  await withApi({ hasProfile: mustNotRun, create: mustNotRun }, async (request) => {
    for (const [change, field] of cases) {
      const response = await request(...post({ ...validCreate(), ...change }))
      assert.equal(response.status, 400, JSON.stringify(change))
      const body = await response.json()
      assert.equal(body.error.code, 'validation_error')
      assert.ok(body.error.fields[field], `${JSON.stringify(change)} should flag ${field}`)
    }
    // A JSON array reaches the parser and is rejected as a non-object body.
    const array = await request(...post('[1, 2]'))
    assert.equal(array.status, 400)
    assert.ok((await array.json()).error.fields.body)
    // Express's JSON parser rejects bare null and broken JSON before the route runs.
    for (const body of ['null', '{"title":']) {
      const response = await request(...post(body))
      assert.equal(response.status, 400)
      assert.equal((await response.json()).error.code, 'invalid_json')
    }
  })
})

test('POST /api/groups requires a token and a profile', async () => {
  await withApi({ hasProfile: mustNotRun, create: mustNotRun }, async (request) => {
    assert.equal(
      (await request('/api/groups', '', { method: 'POST', body: validCreate() })).status,
      401,
    )
  })
  await withApi({ hasProfile: async () => false, create: mustNotRun }, async (request) => {
    const response = await request(...post(validCreate()))
    assert.equal(response.status, 403)
    assert.equal((await response.json()).error.code, 'profile_required')
  })
})

test('POST /api/groups creates as the verified viewer and returns 201', async () => {
  const calls = []
  await withApi(
    {
      hasProfile: async () => true,
      create: async (viewer, input) => {
        calls.push({ viewer, input })
        return sampleGroup
      },
    },
    async (request) => {
      const response = await request(...post(validCreate()))
      assert.equal(response.status, 201)
      assert.equal(response.headers.get('cache-control'), 'no-store')
      assert.deepEqual(await response.json(), sampleGroup)
    },
  )
  assert.equal(calls.length, 1)
  assert.equal(calls[0].viewer, 'a')
  assert.equal(calls[0].input.title, 'Graph algorithms review')
})

test('POST /api/groups maps database errors to API errors without leaking details', async () => {
  const cases = [
    [
      databaseError('validation_error', 'Choose a supported campus location.'),
      400,
      'validation_error',
      'locationId',
    ],
    [databaseError('profile_required', 'Complete your profile first.'), 403, 'profile_required'],
    [databaseError('check violation', 'secret detail', '23514'), 400, 'validation_error'],
    [databaseError('made_up_code', 'secret detail'), 503, 'database_unavailable'],
    [new Error('password=hunter2'), 503, 'database_unavailable'],
  ]
  for (const [error, status, code, field] of cases) {
    await withApi(
      {
        hasProfile: async () => true,
        create: async () => {
          throw error
        },
      },
      async (request) => {
        const response = await request(...post(validCreate()))
        assert.equal(response.status, status, error.message)
        const text = await response.text()
        const body = JSON.parse(text)
        assert.equal(body.error.code, code)
        if (field) assert.ok(body.error.fields[field])
        assert.equal(text.includes('secret detail') || text.includes('hunter2'), false)
      },
    )
  }
})

test('groupErrorResponse maps every database rule to its API status', () => {
  const expected = {
    not_found: 404,
    forbidden: 403,
    group_cancelled: 409,
    group_expired: 409,
    group_full: 409,
    capacity_below_members: 409,
    organizer_cannot_leave: 409,
  }
  for (const [code, status] of Object.entries(expected)) {
    const mapped = groupErrorResponse(databaseError(code, `Readable ${code}.`))
    assert.deepEqual(mapped, { status, code, message: `Readable ${code}.` })
  }
  assert.equal(groupErrorResponse(new Error('connect ECONNREFUSED')), null)
  assert.equal(groupErrorResponse(undefined), null)
})

// Runs a query that is expected to fail without aborting the surrounding test transaction.
async function expectDatabaseError(client, run) {
  await client.query('savepoint expected_failure')
  try {
    await run()
  } catch (error) {
    await client.query('rollback to savepoint expected_failure')
    return groupErrorResponse(error)
  }
  await client.query('release savepoint expected_failure')
  assert.fail('Expected a database error')
}

test('repository create adds the group and organizer membership together (local database)', {
  skip: !process.env.DATABASE_URL && 'set DATABASE_URL (server/.env) to run',
}, async () => {
  const pool = createDatabasePool(process.env.DATABASE_URL)
  const client = await pool.connect()
  try {
    await client.query('begin')
    await seedFixtures(client)
    const groups = createGroupRepository(client)
    const input = parseCreateGroup({
      ...validCreate(),
      title: 'ZZ created group',
      markerType: 'talk',
      roomSpot: 'Level 2',
    })

    const created = await groups.create(USERS.organizer, input)
    assert.equal(created.title, 'ZZ created group')
    assert.equal(created.markerType, 'talk')
    assert.equal(created.roomSpot, 'Level 2')
    assert.equal(created.status, 'upcoming')
    assert.equal(created.memberCount, 1)
    assert.equal(created.availableSpots, 4)
    assert.deepEqual(created.viewer, { isMember: true, isOrganizer: true })
    assert.deepEqual(created.members, [{ displayName: 'ZZ Organizer', isOrganizer: true }])
    assert.equal(created.startsAt, input.startsAt)

    // Other students can find it right away.
    const listed = await groups.list(USERS.outsider, { hasSpots: false, mine: false })
    assert.ok(listed.some((group) => group.id === created.id))

    // The database enforces the same rules even if the API checks were skipped.
    const past = await expectDatabaseError(client, () =>
      groups.create(USERS.organizer, {
        ...input,
        startsAt: new Date(Date.now() - DAY).toISOString(),
      }),
    )
    assert.deepEqual(
      [past.status, past.code, Object.keys(past.fields)],
      [400, 'validation_error', ['startsAt']],
    )
    const unknownPlace = await expectDatabaseError(client, () =>
      groups.create(USERS.organizer, { ...input, locationId: 'no-such-place' }),
    )
    assert.deepEqual([unknownPlace.status, Object.keys(unknownPlace.fields)], [400, ['locationId']])
    const noProfile = await expectDatabaseError(client, () => groups.create(USERS.noProfile, input))
    assert.deepEqual([noProfile.status, noProfile.code], [403, 'profile_required'])
  } finally {
    await client.query('rollback')
    client.release()
    await pool.end()
  }
})

// PATCH /api/groups/:id and POST /api/groups/:id/cancel ----------------------------

const patch = (body, path = GROUP_PATH) => [path, 'a', { method: 'PATCH', body }]
const cancelRequest = (path = GROUP_PATH, token = 'a') => [
  `${path}/cancel`,
  token,
  { method: 'POST' },
]

test('parseGroupEdits keeps only sent fields, trimmed', () => {
  assert.deepEqual(parseGroupEdits({ title: '  New title ' }), { title: 'New title' })
  assert.deepEqual(parseGroupEdits({ description: null, capacity: 8, markerType: 'help' }), {
    description: '',
    capacity: 8,
    markerType: 'help',
  })
})

test('PATCH /api/groups/:id rejects fixed, unknown, empty, and invalid fields', async () => {
  const cases = [
    [{ startsAt: '2026-12-10T15:00:00Z' }, 'startsAt', 'cannot be changed'],
    [{ endsAt: '2026-12-10T16:00:00Z' }, 'endsAt', 'cannot be changed'],
    [{ locationId: 'student-union' }, 'locationId', 'cannot be changed'],
    [{ roomSpot: 'Level 2' }, 'roomSpot', 'cannot be changed'],
    [{ organizerId: 'x' }, 'organizerId', 'not accepted'],
    [{}, 'body', 'at least one'],
    [{ title: ' ' }, 'title', 'between 1 and 80'],
    [{ capacity: 51 }, 'capacity', 'from 2 to 50'],
    [{ markerType: 'party' }, 'markerType', 'marker type'],
  ]
  await withApi({ hasProfile: mustNotRun, update: mustNotRun }, async (request) => {
    for (const [body, field, text] of cases) {
      const response = await request(...patch(body))
      assert.equal(response.status, 400, JSON.stringify(body))
      const fields = (await response.json()).error.fields
      assert.match(fields[field], new RegExp(text), JSON.stringify(body))
    }
  })
})

test('PATCH /api/groups/:id updates as the verified viewer', async () => {
  const calls = []
  await withApi(
    {
      hasProfile: async () => true,
      update: async (viewer, id, edits) => {
        calls.push([viewer, id, edits])
        return { ...sampleGroup, title: 'Renamed' }
      },
    },
    async (request) => {
      const response = await request(...patch({ title: ' Renamed ', capacity: 8 }))
      assert.equal(response.status, 200)
      assert.equal((await response.json()).title, 'Renamed')
    },
  )
  assert.deepEqual(calls, [['a', sampleGroup.id, { title: 'Renamed', capacity: 8 }]])
})

test('POST /api/groups/:id/cancel cancels as the verified viewer', async () => {
  const calls = []
  await withApi(
    {
      hasProfile: async () => true,
      cancel: async (viewer, id) => {
        calls.push([viewer, id])
        return { ...sampleGroup, status: 'cancelled' }
      },
    },
    async (request) => {
      const response = await request(...cancelRequest())
      assert.equal(response.status, 200)
      assert.equal((await response.json()).status, 'cancelled')
    },
  )
  assert.deepEqual(calls, [['a', sampleGroup.id]])
})

test('edit and cancel require a token and a profile, and 404 on malformed ids', async () => {
  await withApi(
    { hasProfile: mustNotRun, update: mustNotRun, cancel: mustNotRun },
    async (request) => {
      assert.equal(
        (await request(GROUP_PATH, '', { method: 'PATCH', body: { title: 'x' } })).status,
        401,
      )
      assert.equal((await request(...cancelRequest(GROUP_PATH, ''))).status, 401)
    },
  )
  await withApi(
    { hasProfile: async () => false, update: mustNotRun, cancel: mustNotRun },
    async (request) => {
      assert.equal((await request(...patch({ title: 'x' }))).status, 403)
      assert.equal((await request(...cancelRequest())).status, 403)
    },
  )
  await withApi(
    { hasProfile: async () => true, update: async () => null, cancel: async () => null },
    async (request) => {
      assert.equal((await request(...patch({ title: 'x' }, '/api/groups/nope'))).status, 404)
      assert.equal((await request(...cancelRequest('/api/groups/nope'))).status, 404)
    },
  )
})

test('edit and cancel map organizer, state, and capacity errors to 403, 404, and 409', async () => {
  const cases = [
    ['forbidden', 'Only the organizer can edit this group.', 403],
    ['not_found', 'This group does not exist.', 404],
    ['group_cancelled', 'This group has been cancelled.', 409],
    ['group_expired', 'This group has already started.', 409],
    ['capacity_below_members', 'Capacity cannot be lower than the 3 current members.', 409],
  ]
  for (const [code, detail, status] of cases) {
    const fail = async () => {
      throw databaseError(code, detail)
    }
    await withApi({ hasProfile: async () => true, update: fail, cancel: fail }, async (request) => {
      for (const args of [patch({ capacity: 2 }), cancelRequest()]) {
        const response = await request(...args)
        assert.equal(response.status, status, `${code} ${args[2].method}`)
        assert.deepEqual((await response.json()).error, { code, message: detail })
      }
    })
  }
})

test('repository update and cancel enforce organizer and state rules (local database)', {
  skip: !process.env.DATABASE_URL && 'set DATABASE_URL (server/.env) to run',
}, async () => {
  const pool = createDatabasePool(process.env.DATABASE_URL)
  const client = await pool.connect()
  const failure = (run) => expectDatabaseError(client, run)
  try {
    await client.query('begin')
    await seedFixtures(client)
    const groups = createGroupRepository(client)

    // Organizer edits only the sent fields.
    const edited = await groups.update(USERS.organizer, GROUPS.evening, {
      title: 'ZZ renamed review',
      capacity: 8,
    })
    assert.equal(edited.title, 'ZZ renamed review')
    assert.equal(edited.capacity, 8)
    assert.equal(edited.availableSpots, 6)
    assert.equal(edited.course, 'ZZT 9001')
    assert.equal(edited.markerType, 'exam')

    // A member who is not the organizer cannot edit or cancel.
    const notOrganizer = await failure(() =>
      groups.update(USERS.member, GROUPS.evening, { title: 'Hijacked' }),
    )
    assert.deepEqual([notOrganizer.status, notOrganizer.code], [403, 'forbidden'])
    assert.equal((await failure(() => groups.cancel(USERS.member, GROUPS.evening))).status, 403)

    // Capacity cannot drop below the current member count.
    await client.query('insert into public.memberships (group_id, profile_id) values ($1, $2)', [
      GROUPS.evening,
      USERS.outsider,
    ])
    const tooSmall = await failure(() =>
      groups.update(USERS.organizer, GROUPS.evening, { capacity: 2 }),
    )
    assert.deepEqual([tooSmall.status, tooSmall.code], [409, 'capacity_below_members'])
    assert.match(tooSmall.message, /3 current members/)

    // Cancelled and expired groups cannot change.
    const editCancelled = await failure(() =>
      groups.update(USERS.organizer, GROUPS.cancelled, { title: 'x' }),
    )
    assert.deepEqual([editCancelled.status, editCancelled.code], [409, 'group_cancelled'])
    const editExpired = await failure(() =>
      groups.update(USERS.organizer, GROUPS.expired, { title: 'x' }),
    )
    assert.deepEqual([editExpired.status, editExpired.code], [409, 'group_expired'])
    assert.equal(
      (await failure(() => groups.cancel(USERS.organizer, GROUPS.expired))).code,
      'group_expired',
    )

    // Students who cannot see a cancelled group get not_found, not forbidden.
    assert.equal((await failure(() => groups.cancel(USERS.outsider, GROUPS.cancelled))).status, 404)

    // Organizer cancels: hidden from discovery, still visible to members, cannot cancel twice.
    const cancelled = await groups.cancel(USERS.organizer, GROUPS.evening)
    assert.equal(cancelled.status, 'cancelled')
    const discovery = await groups.list(USERS.outsider, { hasSpots: false, mine: false })
    assert.equal(
      discovery.some((group) => group.id === GROUPS.evening),
      false,
    )
    assert.equal((await groups.get(USERS.member, GROUPS.evening)).status, 'cancelled')
    const twice = await failure(() => groups.cancel(USERS.organizer, GROUPS.evening))
    assert.deepEqual([twice.status, twice.code], [409, 'group_cancelled'])

    // Malformed ids never reach the database.
    assert.equal(await groups.update(USERS.organizer, 'nope', { title: 'x' }), null)
    assert.equal(await groups.cancel(USERS.organizer, 'nope'), null)
  } finally {
    await client.query('rollback')
    client.release()
    await pool.end()
  }
})

import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { createApp } from '../server/src/app.ts'
import { createDatabasePool } from '../server/src/database.ts'
import { createGroupRepository, parseGroupFilters } from '../server/src/groups.ts'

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
  const request = (path = '/api/groups', token = 'a') =>
    fetch(`${base}${path}`, { headers: token ? { authorization: `Bearer ${token}` } : {} })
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

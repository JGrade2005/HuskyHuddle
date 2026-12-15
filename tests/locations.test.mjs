import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { createApp } from '../server/src/app.ts'
import { createDatabasePool } from '../server/src/database.ts'
import { createLocationRepository } from '../server/src/locations.ts'
import {
  createLocationLoader,
  createLocationService,
  groupsSource,
  LocationApiError,
} from '../src/services/locationService.ts'
import { LOCAL_LOCATIONS } from '../src/services/locations.ts'

const library = {
  id: 'homer-babbidge-library',
  name: 'Homer Babbidge Library',
  latitude: 41.80662213,
  longitude: -72.25177137,
  details: 'Quiet floors on Level A.',
  hoursUrl: 'https://library.uconn.edu/?page_id=40600',
}

const identity = (id) => ({
  id,
  email: `${id}@uconn.edu`,
  email_confirmed_at: '2026-12-01T12:00:00Z',
})

async function withApi(locations, run) {
  const server = createApp({
    locations,
    verifyToken: async (token) => (token === 'a' ? identity(token) : null),
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}`
  const request = (token = 'a') =>
    fetch(`${base}/api/locations`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    })
  try {
    await run(request)
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
}

const mustNotRun = {
  list: async () => {
    throw new Error('Must not run')
  },
}

test('GET /api/locations requires a valid token before reading the repository', async () => {
  await withApi(mustNotRun, async (request) => {
    for (const token of ['', 'invalid']) {
      const response = await request(token)
      assert.equal(response.status, 401)
      assert.equal((await response.json()).error.code, 'unauthenticated')
    }
  })
})

test('GET /api/locations returns the repository list with a private cache header', async () => {
  await withApi({ list: async () => [library] }, async (request) => {
    const response = await request()
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'private, max-age=300')
    assert.deepEqual(await response.json(), [library])
  })
})

test('GET /api/locations returns database_unavailable when no database is configured', async () => {
  await withApi(undefined, async (request) => {
    const response = await request()
    assert.equal(response.status, 503)
    assert.equal((await response.json()).error.code, 'database_unavailable')
  })
})

test('GET /api/locations hides database error details', async () => {
  const secret = 'connect failed for postgres://admin:hunter2@db.internal'
  await withApi(
    {
      list: async () => {
        throw new Error(secret)
      },
    },
    async (request) => {
      const response = await request()
      assert.equal(response.status, 503)
      const text = await response.text()
      assert.equal(JSON.parse(text).error.code, 'database_unavailable')
      assert.equal(text.includes('hunter2'), false)
      assert.equal(response.headers.get('cache-control'), null)
    },
  )
})

test('repository reads only active locations, ordered by name, in the API shape', async () => {
  let sql = ''
  const pool = {
    query: async (text) => {
      sql = text
      return {
        rows: [
          {
            id: library.id,
            name: library.name,
            latitude: library.latitude,
            longitude: library.longitude,
            details: library.details,
            hours_url: library.hoursUrl,
          },
        ],
      }
    },
  }
  assert.deepEqual(await createLocationRepository(pool).list(), [library])
  assert.match(sql, /where is_active/)
  assert.match(sql, /order by name/)
})

test('repository returns the seeded MVP locations from the local database', {
  skip: !process.env.DATABASE_URL && 'set DATABASE_URL (server/.env) to run',
}, async () => {
  const pool = createDatabasePool(process.env.DATABASE_URL)
  try {
    const locations = await createLocationRepository(pool).list()
    assert.deepEqual(
      locations.map((location) => location.id),
      ['homer-babbidge-library', 'student-union'],
    )
    for (const location of locations) {
      assert.equal(typeof location.latitude, 'number')
      assert.equal(typeof location.longitude, 'number')
      assert.equal(typeof location.details, 'string')
      assert.ok(location.hoursUrl === null || location.hoursUrl.startsWith('https://'))
    }
  } finally {
    await pool.end()
  }
})

// Frontend location service ------------------------------------------------------

const respond = (status, body) => async (path) => {
  assert.equal(path, '/api/locations')
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

test('groupsSource defaults to local and only switches for "api"', () => {
  assert.equal(groupsSource(undefined), 'local')
  assert.equal(groupsSource(''), 'local')
  assert.equal(groupsSource('remote'), 'local')
  assert.equal(groupsSource('api'), 'api')
  assert.equal(groupsSource(' API '), 'api')
  for (const value of [undefined, '', 'local', 'api', 'remote'])
    assert.equal(groupsSource(value, true), 'api')
})

test('service returns valid locations and drops unexpected fields', async () => {
  const service = createLocationService(respond(200, [{ ...library, internal: 'secret' }]))
  assert.deepEqual(await service.list(), [library])
})

test('service rejects malformed responses instead of passing them to the UI', async () => {
  for (const body of [
    { not: 'a list' },
    [{ ...library, latitude: '41.8' }],
    [{ ...library, name: '' }],
    [{ ...library, hoursUrl: 5 }],
    'not json',
  ]) {
    await assert.rejects(createLocationService(respond(200, body)).list(), (error) => {
      assert.ok(error instanceof LocationApiError)
      assert.equal(error.code, 'locations_unavailable')
      return true
    })
  }
})

test('service passes API error codes and messages through', async () => {
  const service = createLocationService(
    respond(503, { error: { code: 'database_unavailable', message: 'Try again later.' } }),
  )
  await assert.rejects(service.list(), {
    code: 'database_unavailable',
    message: 'Try again later.',
  })
})

test('service reports a network failure as locations_unavailable', async () => {
  const service = createLocationService(async () => {
    throw new TypeError('fetch failed')
  })
  await assert.rejects(service.list(), { code: 'locations_unavailable' })
})

test('local loader returns the built-in list without calling the API', async () => {
  const loader = createLocationLoader('local', {
    list: async () => {
      throw new Error('Must not run')
    },
  })
  const locations = await loader.load()
  assert.equal(locations.length, 6)
  assert.deepEqual(locations, [...LOCAL_LOCATIONS])
})

test('API loader shares one request and retries after a failure', async () => {
  let calls = 0
  let fail = true
  const loader = createLocationLoader('api', {
    list: async () => {
      calls += 1
      if (fail) throw new LocationApiError('database_unavailable', 'Down')
      return [library]
    },
  })
  await assert.rejects(loader.load(), { code: 'database_unavailable' })
  fail = false
  const [first, second] = await Promise.all([loader.load(), loader.load()])
  assert.deepEqual(first, [library])
  assert.equal(first, second)
  await loader.load()
  assert.equal(calls, 2)
})

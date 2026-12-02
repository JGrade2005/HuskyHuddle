import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { createApp } from '../server/src/app.ts'
import { createDatabasePool } from '../server/src/database.ts'
import { createLocationRepository } from '../server/src/locations.ts'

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

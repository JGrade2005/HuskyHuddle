import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { createApp } from '../server/src/app.ts'
import {
  createProfileRepository,
  ProfileValidationError,
  validateProfilePatch,
} from '../server/src/profiles.ts'
import { getProfileSnapshot, setProfileSnapshot } from '../src/auth/profileSnapshot.ts'
import { createProfileService, ProfileApiError } from '../src/services/profiles.ts'

const year = new Date().getFullYear() + 1
const fields = { displayName: 'Student', major: 'Computer Science', graduationYear: year }
const identity = (id) => ({
  id,
  email: `${id}@uconn.edu`,
  email_confirmed_at: '2026-12-01T12:00:00Z',
})

async function withApi(profiles, run) {
  const server = createApp({
    profiles,
    verifyToken: async (token) => (token === 'a' || token === 'b' ? identity(token) : null),
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}`
  const request = (method = 'GET', body, token = 'a') =>
    fetch(`${base}/api/profile`, {
      method,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  try {
    await run(request)
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
}

test('GET is scoped to the verified actor, returns only own email, and does not expose account IDs', async () => {
  const actors = []
  await withApi(
    {
      get: async (actor) => {
        actors.push(actor)
        return fields
      },
    },
    async (request) => {
      for (const actor of ['a', 'b']) {
        const response = await request('GET', undefined, actor)
        assert.equal(response.status, 200)
        assert.equal(response.headers.get('cache-control'), 'no-store')
        assert.deepEqual(await response.json(), { ...fields, email: `${actor}@uconn.edu` })
      }
    },
  )
  assert.deepEqual(actors, ['a', 'b'])
})

test('GET missing profile returns profile_missing, not an authentication failure', async () => {
  await withApi({ get: async () => null }, async (request) => {
    const response = await request()
    assert.equal(response.status, 404)
    assert.equal((await response.json()).error.code, 'profile_missing')
  })
})

test('profile endpoints reject invalid authentication before any repository access', async () => {
  await withApi(
    {
      get: async () => {
        throw new Error('Must not run')
      },
      patch: async () => {
        throw new Error('Must not run')
      },
    },
    async (request) => {
      for (const method of ['GET', 'PATCH'])
        assert.equal(
          (await request(method, method === 'PATCH' ? fields : undefined, 'invalid')).status,
          401,
        )
    },
  )
})

test('PATCH accepts partial fields, trims text, and uses only the middleware actor', async () => {
  let call
  await withApi(
    {
      patch: async (actor, edits) => {
        call = { actor, edits }
        return { ...fields, ...edits }
      },
    },
    async (request) => {
      const response = await request('PATCH', { displayName: ' Updated ' })
      assert.equal(response.status, 200)
      assert.deepEqual(await response.json(), {
        ...fields,
        displayName: 'Updated',
        email: 'a@uconn.edu',
      })
    },
  )
  assert.deepEqual(call, { actor: 'a', edits: { displayName: 'Updated' } })
})

test('PATCH rejects ownership/email injection, empty objects, wrong types, and invalid ranges', async () => {
  await withApi(
    {
      patch: async () => {
        throw new Error('Must not run')
      },
    },
    async (request) => {
      for (const body of [
        null,
        [],
        {},
        { id: 'b' },
        { email: 'b@uconn.edu' },
        { displayName: ' ' },
        { major: 12 },
        { displayName: 'x'.repeat(41) },
        { graduationYear: String(year) },
        { graduationYear: year + 11 },
        { graduationYear: 2020 },
        { graduationYear: year + 0.5 },
      ]) {
        const response = await request('PATCH', body)
        assert.equal(response.status, 400)
        const result = await response.json()
        assert.equal(result.error.code, body === null ? 'invalid_json' : 'validation_error')
        if (body !== null) assert.ok(result.error.fields)
      }
    },
  )
})

test('database outages return safe 503 errors without SQL or credentials', async () => {
  for (const profiles of [
    undefined,
    {
      get: async () => {
        throw new Error('private SQL detail')
      },
      patch: async () => {
        throw new Error('private SQL detail')
      },
    },
  ]) {
    await withApi(profiles, async (request) => {
      for (const method of ['GET', 'PATCH']) {
        const response = await request(method, method === 'PATCH' ? fields : undefined)
        assert.equal(response.status, 503)
        const body = await response.json()
        assert.equal(body.error.code, 'database_unavailable')
        assert.equal(JSON.stringify(body).includes('private SQL detail'), false)
      }
    })
  }
})

function repositoryFixture(existing = fields, failWrite = false, failRollback = false) {
  const calls = []
  let released
  const row = (value) => ({
    display_name: value.displayName,
    major: value.major,
    graduation_year: value.graduationYear,
  })
  const client = {
    async query(sql, values) {
      calls.push({ sql, values })
      if (sql.includes('for update')) return { rows: existing ? [row(existing)] : [] }
      if (sql.includes('upsert_profile')) {
        if (failWrite) throw new Error('Write failed')
        return {
          rows: [row({ displayName: values[1], major: values[2], graduationYear: values[3] })],
        }
      }
      if (sql === 'rollback' && failRollback) throw new Error('Rollback failed')
      return { rows: [] }
    },
    release(discard) {
      released = discard
    },
  }
  return {
    repository: createProfileRepository({ connect: async () => client }),
    calls,
    released: () => released,
  }
}

test('repository locks and merges partial updates before invoking existing upsert function', async () => {
  const fixture = repositoryFixture()
  assert.deepEqual(await fixture.repository.patch('a', { major: 'Mathematics' }), {
    ...fields,
    major: 'Mathematics',
  })
  assert.equal(fixture.calls[0].sql, 'begin')
  assert.deepEqual(fixture.calls[1].values, ['a'])
  assert.match(fixture.calls[1].sql, /for update$/)
  assert.deepEqual(fixture.calls[2].values, ['a', fields.displayName, 'Mathematics', year])
  assert.match(fixture.calls[2].sql, /public.upsert_profile\(/)
  assert.equal(fixture.calls.at(-1).sql, 'commit')
  assert.equal(fixture.released(), false)
})

test('creating a missing profile requires all fields and invalid creation rolls back', async () => {
  const fixture = repositoryFixture(null)
  await assert.rejects(
    fixture.repository.patch('a', { major: 'Mathematics' }),
    ProfileValidationError,
  )
  assert.equal(
    fixture.calls.some(({ sql }) => sql.includes('upsert_profile')),
    false,
  )
  assert.equal(fixture.calls.at(-1).sql, 'rollback')
  assert.equal(fixture.released(), false)
  const complete = repositoryFixture(null)
  assert.deepEqual(await complete.repository.patch('a', fields), fields)
})

test('failed saves roll back without commit and discard connections if rollback also fails', async () => {
  for (const failRollback of [false, true]) {
    const fixture = repositoryFixture(fields, true, failRollback)
    await assert.rejects(fixture.repository.patch('a', { major: 'Mathematics' }), /Write failed/)
    assert.equal(
      fixture.calls.some(({ sql }) => sql === 'commit'),
      false,
    )
    assert.equal(fixture.calls.at(-1).sql, 'rollback')
    assert.equal(fixture.released(), failRollback)
  }
})

test('profile validation enforces completion independently of authenticated identity', () => {
  assert.deepEqual(validateProfilePatch({ displayName: ' Student ' }), { displayName: 'Student' })
  assert.throws(
    () => validateProfilePatch({ displayName: 'Student' }, true),
    ProfileValidationError,
  )
})

test('frontend treats only profile_missing as onboarding and keeps server errors visible', async () => {
  const missing = createProfileService(async () =>
    Response.json({ error: { code: 'profile_missing', message: 'Missing' } }, { status: 404 }),
  )
  assert.equal(await missing.get('a'), null)
  const failed = createProfileService(async () =>
    Response.json(
      { error: { code: 'database_unavailable', message: 'Try later' } },
      { status: 503 },
    ),
  )
  await assert.rejects(
    failed.get('a'),
    (error) => error instanceof ProfileApiError && error.code === 'database_unavailable',
  )
})

test('frontend PATCH sends only edits and carries an expected identity to prevent account-switch saves', async () => {
  let call
  const service = createProfileService(async (...args) => {
    call = args
    return Response.json({ ...fields, email: 'a@uconn.edu' })
  })
  const saved = await service.patch('a', fields)
  assert.equal(call[0], '/api/profile')
  assert.equal(call[1].method, 'PATCH')
  assert.deepEqual(JSON.parse(call[1].body), fields)
  assert.equal(call[2], 'a')
  assert.equal(saved.id, 'a')
})

test('display snapshots are scoped to one identity and are cleared on sign-out', () => {
  setProfileSnapshot({ id: 'a', email: 'a@uconn.edu', ...fields })
  assert.equal(getProfileSnapshot('a').displayName, fields.displayName)
  assert.equal(getProfileSnapshot('b'), null)
  setProfileSnapshot(null)
  assert.equal(getProfileSnapshot('a'), null)
})

test('non-JSON and incomplete profile responses cannot masquerade as completed profiles', async () => {
  for (const response of [
    new Response('<html>Unavailable</html>'),
    Response.json({ email: 'a@uconn.edu' }),
  ]) {
    const service = createProfileService(async () => response)
    await assert.rejects(
      service.get('a'),
      (error) => error instanceof ProfileApiError && error.code === 'profile_unavailable',
    )
  }
})

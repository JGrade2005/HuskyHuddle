import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { createApp } from '../server/src/app.ts'

const id = '10000000-0000-4000-8000-000000000001'

async function withApi(repository, run) {
  const server = createApp({
    groups: repository,
    verifyToken: async (token) =>
      token === 'local-test' ? { id: 'actor', email: 'test@uconn.edu' } : null,
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}`
  const request = (action, token = 'local-test') =>
    fetch(`${base}/api/groups/${id}/${action}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ actor: 'forged-user' }),
    })
  try {
    await run(request)
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
}

test('join/leave accept duplicate success and use the verified actor rather than the body', async () => {
  for (const action of ['join', 'leave']) {
    const calls = []
    await withApi(
      {
        hasProfile: async () => true,
        [action]: async (...args) => {
          calls.push(args)
          return { id, memberCount: 2 }
        },
      },
      async (request) => {
        for (let retry = 0; retry < 2; retry++) {
          const response = await request(action)
          assert.equal(response.status, 200)
          assert.deepEqual(await response.json(), { id, memberCount: 2 })
        }
        assert.equal((await request(action, 'invalid')).status, 401)
      },
    )
    assert.deepEqual(calls, [
      ['actor', id],
      ['actor', id],
    ])
  }
})

test('membership routes report profile, visibility and state errors without leaking driver details', async () => {
  for (const action of ['join', 'leave']) {
    await withApi({ hasProfile: async () => false }, async (request) => {
      const response = await request(action)
      assert.equal(response.status, 403)
      assert.equal((await response.json()).error.code, 'profile_required')
    })
    for (const [code, status] of [
      ['not_found', 404],
      ['group_full', 409],
      ['group_cancelled', 409],
      ['group_expired', 409],
      ['organizer_cannot_leave', 409],
    ]) {
      await withApi(
        {
          hasProfile: async () => true,
          [action]: async () => {
            throw Object.assign(new Error(code), { code: 'P0001', detail: 'Membership is closed.' })
          },
        },
        async (request) => {
          const response = await request(action)
          assert.equal(response.status, status)
          assert.equal((await response.json()).error.code, code)
        },
      )
    }
    await withApi(
      {
        hasProfile: async () => true,
        [action]: async () => {
          throw new Error('private connection details')
        },
      },
      async (request) => {
        const response = await request(action)
        assert.equal(response.status, 503)
        assert.ok(!(await response.text()).includes('private connection details'))
      },
    )
  }
})

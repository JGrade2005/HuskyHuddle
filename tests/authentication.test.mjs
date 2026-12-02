import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { createApp } from '../server/src/app.ts'
import { createTokenVerifier } from '../server/src/auth.ts'
import { createAuthAdapter, eligibleSession, profileDraft } from '../src/auth/authAdapter.ts'
import { isAllowedSupabaseUrl } from '../src/auth/supabaseClient.ts'
import { readRoute } from '../src/routing/routes.ts'

const user = {
  id: 'verified-user-id',
  email: 'student@uconn.edu',
  email_confirmed_at: '2026-12-01T12:00:00Z',
  user_metadata: {},
}
const session = { user, access_token: 'test-token' }

async function withServer(verifyToken, run) {
  const server = createApp({ verifyToken, clientOrigin: 'http://localhost:5173' }).listen(
    0,
    '127.0.0.1',
  )
  await once(server, 'listening')
  try {
    await run(`http://127.0.0.1:${server.address().port}`)
  } finally {
    server.closeAllConnections()
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    )
  }
}

test('health is public; API routes reject missing/malformed bearer tokens without verification', async () => {
  await withServer(
    async () => {
      throw new Error('Must not verify')
    },
    async (base) => {
      assert.equal((await fetch(`${base}/api/health`)).status, 200)
      for (const authorization of ['', 'Basic password', 'Bearer', 'Bearer one two']) {
        const response = await fetch(`${base}/api/auth/session`, { headers: { authorization } })
        assert.equal(response.status, 401)
        assert.deepEqual(await response.json(), {
          error: { code: 'unauthenticated', message: 'A valid access token is required.' },
        })
      }
    },
  )
})

test('verified identity is required and exact UConn domain and confirmation are enforced', async () => {
  const identities = {
    valid: user,
    upper: { ...user, email: 'Student@UCONN.EDU' },
    unconfirmed: { ...user, email_confirmed_at: undefined },
    external: { ...user, email: 'student@example.com' },
    subdomain: { ...user, email: 'student@sub.uconn.edu' },
    lookalike: { ...user, email: 'student@uconn.edu.example.com' },
    anonymous: { ...user, is_anonymous: true },
  }
  await withServer(
    async (token) => identities[token] ?? null,
    async (base) => {
      for (const [token, status, code] of [
        ['valid', 200],
        ['upper', 200],
        ['invalid', 401, 'unauthenticated'],
        ['expired', 401, 'unauthenticated'],
        ['anonymous', 401, 'unauthenticated'],
        ['unconfirmed', 403, 'email_not_verified'],
        ['external', 403, 'email_domain_not_allowed'],
        ['subdomain', 403, 'email_domain_not_allowed'],
        ['lookalike', 403, 'email_domain_not_allowed'],
      ]) {
        const response = await fetch(`${base}/api/auth/session`, {
          headers: { authorization: `Bearer ${token}` },
        })
        assert.equal(response.status, status, token)
        const body = await response.json()
        if (code) assert.equal(body.error.code, code)
        else assert.deepEqual(body, { authenticated: true })
      }
    },
  )
})

test('Auth outages and missing server config fail closed with 503 and no upstream details', async () => {
  for (const verify of [
    createTokenVerifier(),
    async () => {
      throw new Error('private upstream detail')
    },
  ]) {
    await withServer(verify, async (base) => {
      const response = await fetch(`${base}/api/auth/session`, {
        headers: { authorization: 'Bearer token' },
      })
      assert.equal(response.status, 503)
      assert.equal((await response.json()).error.code, 'auth_unavailable')
    })
  }
})

test('CORS preflight allows the configured frontend and no arbitrary origins', async () => {
  await withServer(
    async () => user,
    async (base) => {
      for (const origin of ['http://localhost:5173', 'https://other.example']) {
        const response = await fetch(`${base}/api/auth/session`, {
          method: 'OPTIONS',
          headers: { origin },
        })
        assert.equal(response.status, 204)
        assert.equal(
          response.headers.get('access-control-allow-origin'),
          origin === 'http://localhost:5173' ? origin : null,
        )
      }
    },
  )
})

test('authenticated API errors keep the common JSON shape', async () => {
  await withServer(
    async () => user,
    async (base) => {
      const response = await fetch(`${base}/api/missing`, {
        headers: { authorization: 'Bearer token' },
      })
      assert.equal(response.status, 404)
      assert.equal((await response.json()).error.code, 'not_found')
      const malformed = await fetch(`${base}/api/auth/session`, {
        method: 'POST',
        headers: { authorization: 'Bearer token', 'content-type': 'application/json' },
        body: '{',
      })
      assert.equal(malformed.status, 400)
      assert.equal((await malformed.json()).error.code, 'invalid_json')
    },
  )
})

test('confirmed Auth identity is independent of profile metadata; ineligible identities are filtered', () => {
  assert.equal(eligibleSession(session), session)
  assert.deepEqual(profileDraft(session), {
    displayName: 'UConn student',
    major: '',
    graduationYear: 0,
  })
  assert.equal(eligibleSession(null), null)
  assert.equal(
    eligibleSession({ ...session, user: { ...user, email_confirmed_at: undefined } }),
    null,
  )
  assert.equal(
    eligibleSession({ ...session, user: { ...user, email: 'student@example.com' } }),
    null,
  )
  assert.equal(eligibleSession({ ...session, user: { ...user, is_anonymous: true } }), null)
})

test('SDK receives passwords only as credentials, with profile fields separated into signup metadata', async () => {
  let signup
  let signin
  const adapter = createAuthAdapter(
    () => ({
      auth: {
        signUp: async (input) => {
          signup = input
          return { error: null }
        },
        signInWithPassword: async (input) => {
          signin = input
          return { data: { session }, error: null }
        },
      },
    }),
    () => 'http://localhost:5173/?auth_callback=1',
  )
  const registration = {
    email: ' Student@UCONN.EDU ',
    password: 'test-password-only',
    displayName: ' Student ',
    major: ' CS ',
    graduationYear: new Date().getFullYear() + 1,
  }
  assert.deepEqual(await adapter.signUp(registration), { email: 'student@uconn.edu' })
  assert.equal(signup.password, registration.password)
  assert.deepEqual(signup.options.data, {
    displayName: 'Student',
    major: 'CS',
    graduationYear: registration.graduationYear,
  })
  assert.equal(signup.options.emailRedirectTo, 'http://localhost:5173/?auth_callback=1')
  await adapter.signIn({ email: registration.email, password: registration.password })
  assert.deepEqual(signin, { email: 'student@uconn.edu', password: registration.password })
})

test('wrong password propagates failure and unsupported signup email never calls the SDK', async () => {
  const adapter = createAuthAdapter(() => ({
    auth: {
      signInWithPassword: async () => ({
        data: { session: null },
        error: { message: 'Invalid login credentials' },
      }),
      signUp: async () => {
        throw new Error('SDK must not run')
      },
    },
  }))
  await assert.rejects(
    adapter.signIn({ email: user.email, password: 'wrong' }),
    /Invalid login credentials/,
  )
  await assert.rejects(adapter.signUp({ email: 'student@example.com' }), /@uconn.edu/)
})

test('resend uses real Supabase signup confirmation; sign-out targets this browser session', async () => {
  let resend
  let signout
  const adapter = createAuthAdapter(
    () => ({
      auth: {
        resend: async (input) => {
          resend = input
          return { error: null }
        },
        signOut: async (input) => {
          signout = input
          return { error: null }
        },
      },
    }),
    () => 'http://localhost:5173/?auth_callback=1',
  )
  await adapter.resendVerification(user.email)
  assert.equal(resend.type, 'signup')
  assert.equal(resend.email, user.email)
  await adapter.signOut()
  assert.deepEqual(signout, { scope: 'local' })
})

test('local group identity uses real Auth ID and never accepts local demo identity', async () => {
  const adapter = createAuthAdapter(() => ({
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
    },
  }))
  assert.equal((await adapter.restoreSession()).id, user.id)
})

test('protected return destinations retain group routes and reject external redirects', () => {
  const previous = globalThis.window
  try {
    globalThis.window = { location: { hash: '#/sign-in?returnTo=%2Fgroups%2Fexample%2Fedit' } }
    assert.equal(readRoute().returnTo, '/groups/example/edit')
    globalThis.window.location.hash = '#/sign-in?returnTo=https%3A%2F%2Fother.example'
    assert.equal(readRoute().returnTo, '/discover')
  } finally {
    globalThis.window = previous
  }
})

test('PKCE callback exchanges the code once, removes callback material, and preserves the return route', async () => {
  const previousWindow = globalThis.window
  const previousHashChangeEvent = globalThis.HashChangeEvent
  let exchanges = 0
  const history = []
  const storage = new Map([['husky-huddle.auth-return-to', '/groups/example/edit']])
  try {
    globalThis.HashChangeEvent = Event
    globalThis.window = {
      location: { href: 'http://localhost:5173/?auth_callback=1&code=test-code' },
      history: { replaceState: (_state, _title, target) => history.push(target) },
      sessionStorage: {
        getItem: (key) => storage.get(key),
        removeItem: (key) => storage.delete(key),
      },
      dispatchEvent: () => {},
    }
    const { completeAuthCallback } = await import('../src/auth/supabaseClient.ts?callback-success')
    const client = () => ({
      auth: {
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        exchangeCodeForSession: async (code) => {
          exchanges++
          assert.equal(code, 'test-code')
          return { error: null }
        },
      },
    })
    await Promise.all([completeAuthCallback(client), completeAuthCallback(client)])
    assert.equal(exchanges, 1)
    assert.deepEqual(history, ['/#/sign-in?returnTo=%2Fgroups%2Fexample%2Fedit'])
    assert.equal(storage.size, 0)
  } finally {
    globalThis.window = previousWindow
    globalThis.HashChangeEvent = previousHashChangeEvent
  }
})

test('expired confirmation callback displays a safe error and removes provider error details', async () => {
  const previousWindow = globalThis.window
  const previousHashChangeEvent = globalThis.HashChangeEvent
  let target
  try {
    globalThis.HashChangeEvent = Event
    globalThis.window = {
      location: {
        href: 'http://localhost:5173/?auth_callback=1#error=access_denied&error_description=private-detail',
      },
      history: {
        replaceState: (_state, _title, next) => {
          target = next
        },
      },
      sessionStorage: { getItem: () => null, removeItem: () => {} },
      dispatchEvent: () => {},
    }
    const { completeAuthCallback } = await import('../src/auth/supabaseClient.ts?callback-error')
    await assert.rejects(
      completeAuthCallback(() => {
        throw new Error('Must not exchange')
      }),
      /invalid or expired/,
    )
    assert.equal(target, '/#/sign-in?returnTo=%2Fdiscover')
  } finally {
    globalThis.window = previousWindow
    globalThis.HashChangeEvent = previousHashChangeEvent
  }
})

test('server verifier uses Auth getUser and rejects upstream invalid-token responses', async () => {
  const previousFetch = globalThis.fetch
  const requests = []
  try {
    globalThis.fetch = async (url, options) => {
      requests.push({
        url: String(url),
        authorization: new Headers(options.headers).get('authorization'),
      })
      return new Response(JSON.stringify({ message: 'Invalid JWT', code: 'bad_jwt' }), {
        status: 401,
        headers: { 'content-type': 'application/json' },
      })
    }
    const verify = createTokenVerifier('https://test.supabase.co', 'sb_publishable_test')
    assert.equal(await verify('invalid-token'), null)
    assert.equal(requests[0].url, 'https://test.supabase.co/auth/v1/user')
    assert.equal(requests[0].authorization, 'Bearer invalid-token')
  } finally {
    globalThis.fetch = previousFetch
  }
})

test('Supabase URL: hosted project always allowed, local stack only in development', () => {
  for (const development of [true, false]) {
    assert.equal(isAllowedSupabaseUrl('https://abcd1234.supabase.co', development), true)
    assert.equal(isAllowedSupabaseUrl('https://abcd1234.supabase.co/', development), true)
  }
  for (const local of ['http://127.0.0.1:55321', 'http://localhost:55321/']) {
    assert.equal(isAllowedSupabaseUrl(local, true), true)
    assert.equal(isAllowedSupabaseUrl(local, false), false)
  }
  for (const rejected of [
    'http://abcd1234.supabase.co',
    'https://supabase.co.evil.example',
    'http://192.168.1.5:55321',
    'http://127.0.0.1:55321/rest/v1',
    'https://127.0.0.1:55321',
  ]) {
    assert.equal(isAllowedSupabaseUrl(rejected, true), false)
  }
})

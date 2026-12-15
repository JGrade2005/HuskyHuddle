import assert from 'node:assert/strict'
import test from 'node:test'
import { createAuthAdapter } from '../src/auth/authAdapter.ts'
import { AuthActionError, RECOVERY_NOTICE } from '../src/auth/authFeedback.ts'
import { clearRecovery, rememberRecovery, restoreRecovery } from '../src/auth/recoverySession.ts'
import { authenticationRedirect } from '../src/routing/routes.ts'
import { hasErrors, validatePasswordFields } from '../src/services/accountValidation.ts'

const email = 'student@uconn.edu'
const password = 'a-valid-test-password'
const user = { id: 'user-a', email, email_confirmed_at: '2026-12-01T12:00:00Z', user_metadata: {} }
const session = {
  user,
  access_token: 'never-store-this-token',
  refresh_token: 'never-store-this-refresh-token',
  expires_at: Math.floor(Date.now() / 1000) + 3600,
}
const registration = {
  email,
  password,
  displayName: 'Student',
  major: 'CS',
  graduationYear: new Date().getFullYear() + 1,
}
const redirect = (kind) =>
  `http://localhost:5173/?auth_callback=${kind === 'recovery' ? 'recovery' : '1'}`

test('signup signs a new student in and points existing accounts to sign in', async () => {
  const signUp = (response) =>
    createAuthAdapter(() => ({ auth: { signUp: async () => response } }), redirect).signUp(
      registration,
    )
  assert.deepEqual(await signUp({ data: { session }, error: null }), { email })
  for (const error of [
    { code: 'user_already_exists', message: 'User already registered' },
    { code: 'email_exists', message: 'Email exists' },
    { message: 'User already registered' },
  ])
    await assert.rejects(signUp({ data: {}, error }), /already exists\. Sign in instead/)
  // No session: confirmation is still on in Supabase, or the account already exists.
  await assert.rejects(signUp({ data: { session: null }, error: null }), /sign in instead/)
})

test('unconfirmed sign-in preserves Supabase error code without performing any account lookup', async () => {
  const adapter = createAuthAdapter(() => ({
    auth: {
      signInWithPassword: async () => ({
        error: { code: 'email_not_confirmed', message: 'Email not confirmed' },
      }),
    },
  }))
  await assert.rejects(
    adapter.signIn({ email, password }),
    (error) => error instanceof AuthActionError && error.code === 'email_not_confirmed',
  )
})

test('cooldown reserves before awaiting SDK so concurrent email requests cannot double-send', async () => {
  let release
  let sends = 0
  const adapter = createAuthAdapter(
    () => ({
      auth: {
        resetPasswordForEmail: async () => {
          sends++
          await new Promise((resolve) => {
            release = resolve
          })
          return { error: null }
        },
      },
    }),
    redirect,
  )
  const first = adapter.requestPasswordRecovery(email)
  await assert.rejects(adapter.requestPasswordRecovery(email), /Wait/)
  assert.equal(sends, 1)
  release()
  await first
})

test('recovery uses resetPasswordForEmail and the recovery callback; missing-account responses stay neutral', async () => {
  for (const error of [null, { code: 'user_not_found', message: 'Unknown account' }]) {
    let request
    const adapter = createAuthAdapter(
      () => ({
        auth: {
          resetPasswordForEmail: async (...args) => {
            request = args
            return { error }
          },
        },
      }),
      redirect,
    )
    assert.equal(await adapter.requestPasswordRecovery(' Student@UCONN.EDU '), undefined)
    assert.deepEqual(request, [
      email,
      { redirectTo: 'http://localhost:5173/?auth_callback=recovery' },
    ])
  }
  assert.match(RECOVERY_NOTICE, /^If this address/)
})

test('recovery transport errors do not expose raw provider details', async () => {
  const adapter = createAuthAdapter(
    () => ({
      auth: {
        resetPasswordForEmail: async () => ({
          error: { code: 'unexpected_failure', message: 'Private provider detail' },
        }),
      },
    }),
    redirect,
  )
  await assert.rejects(
    adapter.requestPasswordRecovery(email),
    (error) =>
      !error.message.includes('Private provider detail') && /try again later/.test(error.message),
  )
})

test('password update validates passwords and binds the operation to the expected session', async () => {
  let updates = 0
  let request
  const adapter = createAuthAdapter(() => ({
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      updateUser: async (input) => {
        updates++
        request = input
        return { error: null }
      },
    },
  }))
  await assert.rejects(adapter.updatePassword('short', user.id), /10 characters/)
  await assert.rejects(adapter.updatePassword(password, 'other-user'), /no longer valid/)
  assert.equal(updates, 0)
  await adapter.updatePassword(password, user.id)
  assert.deepEqual(request, { password })
  assert.equal(updates, 1)
  assert.equal(hasErrors(validatePasswordFields(password, 'different-password')), true)
  assert.equal(hasErrors(validatePasswordFields(password, password)), false)
  assert.equal(hasErrors(validatePasswordFields(' '.repeat(12), ' '.repeat(12))), true)
})

test('expired recovery sessions never call updateUser and expired tokens receive recovery guidance', async () => {
  const missing = createAuthAdapter(() => ({
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
      updateUser: async () => {
        throw new Error('Must not run')
      },
    },
  }))
  await assert.rejects(
    missing.updatePassword(password, user.id),
    (error) => error.code === 'recovery_expired',
  )
  const expired = createAuthAdapter(() => ({
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      updateUser: async () => ({ error: { code: 'session_expired', status: 401 } }),
    },
  }))
  await assert.rejects(
    expired.updatePassword(password, user.id),
    /Request a new password reset link/,
  )
})

function memoryStorage() {
  const values = new Map()
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  }
}

test('recovery UI state survives refresh only for its user and deadline and stores no credentials', () => {
  const storage = memoryStorage()
  const now = Date.now()
  const saved = rememberRecovery(session, storage, now)
  assert.deepEqual(restoreRecovery(session, storage, now), saved)
  const serialized = JSON.stringify([...storage.values])
  assert.equal(serialized.includes(session.access_token), false)
  assert.equal(serialized.includes(session.refresh_token), false)
  assert.equal(serialized.includes(email), false)
  assert.equal(
    restoreRecovery({ ...session, user: { ...user, id: 'other-user' } }, storage, now),
    null,
  )
  rememberRecovery(session, storage, now)
  assert.equal(restoreRecovery(session, storage, now + 3600000), null)
  rememberRecovery(session, storage, now)
  clearRecovery(storage)
  assert.equal(restoreRecovery(session, storage, now), null)
  storage.setItem('husky-huddle.password-recovery.v1', 'corrupt')
  assert.equal(restoreRecovery(session, storage, now), null)
})

test('recovery routing takes precedence over signed-in redirects and protects ordinary destinations', () => {
  const route = (path) => ({ path, returnTo: '/profile', requestedPath: path })
  assert.equal(authenticationRedirect(route('/reset-password'), true, true), null)
  assert.equal(authenticationRedirect(route('/sign-in'), true, true), '/reset-password')
  assert.equal(authenticationRedirect(route('/discover'), true, true), '/reset-password')
  assert.equal(authenticationRedirect(route('/reset-password'), false, false), null)
  assert.equal(authenticationRedirect(route('/forgot-password'), false, false), null)
  assert.equal(authenticationRedirect(route('/sign-in'), true, false), '/profile')
  assert.equal(
    authenticationRedirect(route('/profile'), false, false),
    '/sign-in?returnTo=%2Fprofile',
  )
})

async function withCallback(url, run) {
  const previousWindow = globalThis.window
  const previousEvent = globalThis.HashChangeEvent
  const history = []
  globalThis.HashChangeEvent = Event
  globalThis.window = {
    location: { href: url },
    sessionStorage: memoryStorage(),
    history: { replaceState: (_state, _title, path) => history.push(path) },
    dispatchEvent() {},
  }
  try {
    await run(history)
  } finally {
    globalThis.window = previousWindow
    globalThis.HashChangeEvent = previousEvent
  }
}

test('recovery callback exchanges PKCE once, preserves the SDK flow ID, and routes to reset', async () => {
  await withCallback(
    'http://localhost:5173/?auth_callback=recovery&code=private-code&sb_flow_id=test-flow',
    async (history) => {
      let listener
      let exchanges = 0
      let unsubscribed = 0
      const client = () => ({
        auth: {
          onAuthStateChange: (callback) => {
            listener = callback
            return {
              data: {
                subscription: {
                  unsubscribe() {
                    unsubscribed++
                  },
                },
              },
            }
          },
          exchangeCodeForSession: async (code, options) => {
            assert.equal(code, 'private-code')
            assert.deepEqual(options, { flowId: 'test-flow' })
            exchanges++
            listener('PASSWORD_RECOVERY', session)
            return { data: { session }, error: null }
          },
        },
      })
      const { completeAuthCallback } = await import(
        '../src/auth/supabaseClient.ts?recovery-success'
      )
      assert.deepEqual(
        await Promise.all([completeAuthCallback(client), completeAuthCallback(client)]),
        ['recovery', 'recovery'],
      )
      assert.equal(exchanges, 1)
      assert.equal(unsubscribed, 1)
      assert.deepEqual(history, ['/#/reset-password'])
    },
  )
})

test('a URL claiming recovery cannot turn an ordinary sign-in callback into recovery', async () => {
  await withCallback(
    'http://localhost:5173/?auth_callback=recovery&code=ordinary-code',
    async () => {
      let listener
      const client = () => ({
        auth: {
          onAuthStateChange: (callback) => {
            listener = callback
            return { data: { subscription: { unsubscribe() {} } } }
          },
          exchangeCodeForSession: async () => {
            listener('SIGNED_IN', session)
            return { data: { session }, error: null }
          },
        },
      })
      const { completeAuthCallback } = await import('../src/auth/supabaseClient.ts?not-recovery')
      await assert.rejects(completeAuthCallback(client), /not a valid password recovery link/)
    },
  )
})

test('expired or incomplete recovery callbacks remove codes/errors and never call updateUser', async () => {
  for (const [name, query] of [
    ['expired', '#error=access_denied&error_description=raw-detail'],
    ['missing', ''],
  ]) {
    await withCallback(`http://localhost:5173/?auth_callback=recovery${query}`, async (history) => {
      const { completeAuthCallback } = await import(
        `../src/auth/supabaseClient.ts?recovery-${name}`
      )
      await assert.rejects(
        completeAuthCallback(() => {
          throw new Error('Must not call SDK')
        }),
        /expired|incomplete/,
      )
      assert.deepEqual(history, ['/#/reset-password'])
    })
  }
})

test('PKCE exchange failures give recovery guidance and always remove the temporary listener', async () => {
  await withCallback(
    'http://localhost:5173/?auth_callback=recovery&code=expired-code',
    async (history) => {
      let unsubscribed = 0
      const client = () => ({
        auth: {
          onAuthStateChange: () => ({
            data: {
              subscription: {
                unsubscribe() {
                  unsubscribed++
                },
              },
            },
          }),
          exchangeCodeForSession: async () => ({
            data: { session: null },
            error: { code: 'flow_state_expired', message: 'Private provider details' },
          }),
        },
      })
      const { completeAuthCallback } = await import(
        '../src/auth/supabaseClient.ts?recovery-exchange-expired'
      )
      await assert.rejects(
        completeAuthCallback(client),
        (error) =>
          /invalid or expired/.test(error.message) &&
          !error.message.includes('Private provider details'),
      )
      assert.equal(unsubscribed, 1)
      assert.deepEqual(history, ['/#/reset-password'])
    },
  )
})

test('password policy errors allow retry without claiming the recovery session expired', async () => {
  const adapter = createAuthAdapter(() => ({
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      updateUser: async () => ({
        error: { code: 'same_password', message: 'Choose a different password.' },
      }),
    },
  }))
  await assert.rejects(
    adapter.updatePassword(password, user.id),
    (error) => error.code === 'same_password' && /different password/.test(error.message),
  )
})

test('existing auth UI shows recovery links and recovery-only password fields', async () => {
  const { createServer } = await import('vite')
  const { createElement } = await import('react')
  const { renderToStaticMarkup } = await import('react-dom/server')
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'error',
  })
  try {
    const { AuthContext } = await vite.ssrLoadModule('/src/auth/AuthContext.ts')
    const { default: Form } = await vite.ssrLoadModule('/src/components/auth/AuthForm.tsx')
    const { default: Reset } = await vite.ssrLoadModule('/src/pages/ResetPasswordPage.tsx')
    const { default: Forgot } = await vite.ssrLoadModule('/src/pages/ForgotPasswordPage.tsx')
    const base = {
      initializationError: '',
      emailCooldown: () => 0,
      recoveryActive: false,
      passwordUpdated: false,
    }
    const render = (Component, context = {}, props = {}) =>
      renderToStaticMarkup(
        createElement(
          AuthContext.Provider,
          { value: { ...base, ...context } },
          createElement(Component, props),
        ),
      )
    const signin = { mode: 'sign-in', returnTo: '/profile', showReturnNote: true }
    const normal = render(Form, {}, signin)
    assert.match(normal, /Forgot password\?/)
    assert.doesNotMatch(normal, /Resend confirmation email/)
    const forgot = render(Forgot, {}, { returnTo: '/profile' })
    assert.match(forgot, /Request password reset/)
    assert.match(forgot, /type="email"/)
    assert.doesNotMatch(forgot, /type="password"/)
    assert.doesNotMatch(render(Reset), /type="password"/)
    const reset = render(Reset, { recoveryActive: true })
    assert.equal((reset.match(/type="password"/g) ?? []).length, 2)
    assert.match(reset, /Save new password/)
    assert.match(render(Reset, { passwordUpdated: true }), /Your password was updated/)
  } finally {
    await vite.close()
  }
})

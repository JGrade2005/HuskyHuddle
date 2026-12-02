import { eligibleSession } from '../auth/authAdapter.ts'
import { getSupabaseClient } from '../auth/supabaseClient.ts'

// App-table access stays on the Express API. Never use the Auth client for table queries.
export async function authenticatedFetch(
  path: string,
  init: RequestInit = {},
  expectedUserId?: string,
): Promise<Response> {
  if (!path.startsWith('/api/') || path.includes('\\') || path.includes('#')) {
    throw new Error('Expected an API path.')
  }
  const base = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
  const target = new URL(`${base}${path}`, window.location.origin)
  if (!target.pathname.startsWith('/api/')) throw new Error('Expected an API path.')
  const { data, error } = await getSupabaseClient().auth.getSession()
  if (error || !eligibleSession(data.session)) throw new Error('Sign in before continuing.')
  if (expectedUserId && data.session?.user.id !== expectedUserId) {
    throw new Error('Your account changed. Reopen the page before saving.')
  }
  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${data.session?.access_token}`)
  return fetch(target, { ...init, headers, credentials: 'omit', redirect: 'error' })
}

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { readRoute } from '../routing/routes.ts'

let client: SupabaseClient | undefined

// Production builds must use the shared hosted project. Development (`npm run dev`) may also
// use the local Supabase stack from `npm run db:start`, which runs on a loopback address.
export function isAllowedSupabaseUrl(url: string, development: boolean): boolean {
  if (/^https:\/\/[^/]+\.supabase\.co\/?$/.test(url)) return true
  return development && /^http:\/\/(127\.0\.0\.1|localhost):\d{1,5}\/?$/.test(url)
}

export function getSupabaseClient(): SupabaseClient {
  if (client) return client
  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
  if (!url || !key) {
    throw new Error(
      'Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local, then restart Vite.',
    )
  }
  if (!isAllowedSupabaseUrl(url, import.meta.env.DEV)) {
    throw new Error(
      import.meta.env.DEV
        ? 'VITE_SUPABASE_URL must be the shared hosted project or the local Supabase stack (http://127.0.0.1:<port>).'
        : 'VITE_SUPABASE_URL must point to the shared hosted Supabase project.',
    )
  }
  client = createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      flowType: 'pkce',
      detectSessionInUrl: false,
    },
  })
  return client
}

// A query callback avoids collisions with the application's #/... router.
export function confirmationRedirect(kind: 'confirmation' | 'recovery' = 'confirmation'): string {
  try {
    window.sessionStorage.setItem('husky-huddle.auth-return-to', readRoute().returnTo)
  } catch {
    /* Return navigation is optional if storage is unavailable. */
  }
  return `${window.location.origin}${window.location.pathname}?auth_callback=${kind === 'recovery' ? 'recovery' : '1'}`
}

let callback: Promise<'recovery' | null> | undefined

export function completeAuthCallback(getClient = getSupabaseClient): Promise<'recovery' | null> {
  if (callback) return callback
  callback = (async () => {
    const url = new URL(window.location.href)
    if (!url.searchParams.has('auth_callback')) return null
    const recoveryLink = url.searchParams.get('auth_callback') === 'recovery'
    const code = url.searchParams.get('code')
    // Capture the SDK's PKCE flow slot before removing callback material from history.
    const flowId = url.searchParams.get('sb_flow_id')
    const fragment = new URLSearchParams(url.hash.slice(1))
    const failed =
      url.searchParams.has('error') || url.searchParams.has('error_code') || fragment.has('error')
    let returnTo = '/discover'
    try {
      returnTo = window.sessionStorage.getItem('husky-huddle.auth-return-to') ?? returnTo
      window.sessionStorage.removeItem('husky-huddle.auth-return-to')
    } catch {
      /* The router falls back to Discover. */
    }
    // readRoute validates returnTo against internal destinations before navigation.
    window.history.replaceState(
      null,
      '',
      recoveryLink
        ? `${url.pathname}#/reset-password`
        : `${url.pathname}#/sign-in?returnTo=${encodeURIComponent(returnTo)}`,
    )
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    if (failed)
      throw new Error(
        recoveryLink
          ? 'The password reset link is invalid or expired. Request a new reset link.'
          : 'The confirmation link is invalid or expired. Request a new email.',
      )
    if (!code)
      throw new Error(
        recoveryLink
          ? 'This password reset link is incomplete. Request a new reset link.'
          : 'This confirmation link is incomplete. Try signing in or request a new email.',
      )
    const client = getClient()
    let recovering = false
    const { data: listener } = client.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') recovering = true
    })
    try {
      const { data, error } = await client.auth.exchangeCodeForSession(
        code,
        flowId ? { flowId } : undefined,
      )
      if (error)
        throw new Error(
          recoveryLink
            ? 'The password reset link is invalid or expired. Open it in the browser where you requested it, or request a new link.'
            : 'Could not finish email confirmation. Open the link in the browser where you signed up, or sign in after confirming your email.',
        )
      if (recoveryLink && (!recovering || !data?.session)) {
        throw new Error('This is not a valid password recovery link. Request a new reset link.')
      }
      return recovering ? 'recovery' : null
    } finally {
      listener.subscription.unsubscribe()
    }
  })()
  return callback
}

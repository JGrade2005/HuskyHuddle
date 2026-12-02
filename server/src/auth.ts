import { createClient } from '@supabase/supabase-js'
import type { RequestHandler } from 'express'
import { sendError } from './errors.ts'

export interface VerifiedUser {
  id: string
  email?: string
  email_confirmed_at?: string
  is_anonymous?: boolean
}

export type TokenVerifier = (token: string) => Promise<VerifiedUser | null>

export class AuthUnavailable extends Error {}

export function createTokenVerifier(url?: string, publicKey?: string): TokenVerifier {
  if (!url || !publicKey) {
    return async () => {
      throw new AuthUnavailable()
    }
  }
  const client = createClient(url, publicKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  return async (token) => {
    // getUser verifies with the project's Auth server, including current confirmation state.
    const { data, error } = await client.auth.getUser(token)
    if (error) {
      if (!error.status || error.status >= 500 || error.status === 429) throw new AuthUnavailable()
      return null
    }
    return data.user
  }
}

export function requireAuth(verifyToken: TokenVerifier): RequestHandler {
  return async (req, res, next) => {
    const match = /^Bearer ([^\s]+)$/i.exec(req.get('authorization') ?? '')
    if (!match) {
      sendError(res, 401, 'unauthenticated', 'A valid access token is required.')
      return
    }
    let user: VerifiedUser | null
    try {
      user = await verifyToken(match[1])
    } catch {
      sendError(
        res,
        503,
        'auth_unavailable',
        'Authentication is temporarily unavailable. Please try again.',
      )
      return
    }
    if (!user?.id || user.is_anonymous) {
      sendError(res, 401, 'unauthenticated', 'A valid access token is required.')
      return
    }
    if (!user.email || !/^[^\s@]+@uconn\.edu$/i.test(user.email)) {
      sendError(res, 403, 'email_domain_not_allowed', 'A UConn email address is required.')
      return
    }
    if (!user.email_confirmed_at) {
      sendError(res, 403, 'email_not_verified', 'Confirm your email address before continuing.')
      return
    }
    // Future routes must use this actor, never an ID supplied by the browser.
    res.locals.auth = { userId: user.id, email: user.email }
    next()
  }
}

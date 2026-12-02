import type { Session, SupabaseClient } from '@supabase/supabase-js'
import {
  hasErrors,
  validateEmail,
  validatePasswordFields,
  validateProfileEdits,
} from '../services/accountValidation.ts'
import type { Credentials, ProfileEdits, Registration, UserProfile } from '../types/user'
import { AuthActionError, createEmailCooldown, type EmailAction } from './authFeedback.ts'
import { getProfileSnapshot } from './profileSnapshot.ts'
import { confirmationRedirect, getSupabaseClient } from './supabaseClient.ts'

export function eligibleSession(session: Session | null): Session | null {
  if (!session) return null
  if (
    session.user.is_anonymous ||
    validateEmail(session.user.email ?? '') ||
    !session.user.email_confirmed_at
  )
    return null
  return session
}

// Auth metadata is only a display draft. It never establishes database profile completeness.
export function profileDraft(session: Session): ProfileEdits {
  const data = session.user.user_metadata
  return {
    displayName:
      typeof data.displayName === 'string' ? data.displayName.slice(0, 40) : 'UConn student',
    major: typeof data.major === 'string' ? data.major.slice(0, 60) : '',
    graduationYear: Number.isInteger(data.graduationYear) ? data.graduationYear : 0,
  }
}

export function createAuthAdapter(
  getClient: () => Pick<SupabaseClient, 'auth'> = getSupabaseClient,
  getRedirect: (kind?: 'confirmation' | 'recovery') => string = confirmationRedirect,
  now = Date.now,
) {
  const cooldown = createEmailCooldown(now)
  function reserveEmail(kind: EmailAction, email: string) {
    const remaining = cooldown.remaining(kind, email)
    if (remaining)
      throw new AuthActionError(
        'rate_limited',
        `Wait ${remaining} seconds before requesting another email.`,
      )
    // Reserve before the SDK call to prevent double submissions and preserve server cooldowns.
    cooldown.start(kind, email)
  }
  async function restoreSession(): Promise<UserProfile | null> {
    const { data, error } = await getClient().auth.getSession()
    if (error) throw error
    const session = eligibleSession(data.session)
    if (!session) return null
    return (
      getProfileSnapshot(session.user.id) ?? {
        id: session.user.id,
        email: session.user.email ?? '',
        ...profileDraft(session),
      }
    )
  }

  return {
    restoreSession,
    emailCooldown: (kind: EmailAction, email: string) => cooldown.remaining(kind, email),
    async signIn({ email, password }: Credentials) {
      const invalid = validateEmail(email)
      if (invalid) throw new Error(invalid)
      const { data, error } = await getClient().auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      })
      if (error) throw new AuthActionError(error.code ?? 'sign_in_failed', error.message)
      if (!eligibleSession(data.session)) {
        await getClient().auth.signOut({ scope: 'local' })
        throw new Error('Sign in with a confirmed @uconn.edu email address.')
      }
    },
    async signUp(registration: Registration) {
      const invalid = validateEmail(registration.email)
      if (invalid) throw new Error(invalid)
      if (hasErrors(validateProfileEdits(registration)))
        throw new Error('Check your profile fields.')
      const passwordError = validatePasswordFields(
        registration.password,
        registration.password,
      ).password
      if (passwordError) throw new Error(passwordError)
      const email = registration.email.trim().toLowerCase()
      reserveEmail('confirmation', email)
      const { error } = await getClient().auth.signUp({
        email,
        password: registration.password,
        options: {
          emailRedirectTo: getRedirect(),
          data: {
            displayName: registration.displayName.trim(),
            major: registration.major.trim(),
            graduationYear: registration.graduationYear,
          },
        },
      })
      // Supabase can hide duplicate accounts behind an obfuscated success response.
      // Normalize explicit duplicate errors too; never branch on user IDs or identities.
      if (
        error &&
        !['user_already_exists', 'email_exists'].includes(error.code ?? '') &&
        !/^user already registered\.?$/i.test(error.message)
      ) {
        throw new AuthActionError(
          error.code ?? 'signup_failed',
          error.status === 429
            ? 'Too many requests. Please wait before trying again.'
            : error.message,
        )
      }
      return { email }
    },
    async resendVerification(email: string) {
      const invalid = validateEmail(email)
      if (invalid) throw new Error(invalid)
      reserveEmail('confirmation', email)
      const { error } = await getClient().auth.resend({
        type: 'signup',
        email: email.trim().toLowerCase(),
        options: { emailRedirectTo: getRedirect() },
      })
      if (
        error &&
        !['user_not_found', 'email_already_confirmed'].includes(error.code ?? '') &&
        !/^email (?:is )?already confirmed\.?$/i.test(error.message)
      )
        throw new AuthActionError(
          error.code ?? 'resend_failed',
          error.status === 429
            ? 'Too many requests. Please wait before trying again.'
            : 'Could not request a confirmation email. Please try again later.',
        )
    },
    async requestPasswordRecovery(email: string) {
      const invalid = validateEmail(email)
      if (invalid) throw new Error(invalid)
      const normalized = email.trim().toLowerCase()
      reserveEmail('recovery', normalized)
      const { error } = await getClient().auth.resetPasswordForEmail(normalized, {
        redirectTo: getRedirect('recovery'),
      })
      if (error && error.code !== 'user_not_found') {
        throw new AuthActionError(
          error.code ?? 'recovery_failed',
          error.status === 429
            ? 'Too many requests. Please wait before trying again.'
            : 'Could not request a password reset. Please try again later.',
        )
      }
    },
    async updatePassword(password: string, expectedUserId: string) {
      const invalid = validatePasswordFields(password, password).password
      if (invalid) throw new Error(invalid)
      const { data, error: sessionError } = await getClient().auth.getSession()
      const session = eligibleSession(data.session)
      if (sessionError || !session || session.user.id !== expectedUserId) {
        throw new AuthActionError(
          'recovery_expired',
          'Your recovery session is no longer valid. Request a new password reset link.',
        )
      }
      const { error } = await getClient().auth.updateUser({ password })
      if (error) {
        const expired =
          ['session_not_found', 'session_expired', 'bad_jwt', 'refresh_token_not_found'].includes(
            error.code ?? '',
          ) || error.status === 401
        throw new AuthActionError(
          expired ? 'recovery_expired' : (error.code ?? 'password_update_failed'),
          expired
            ? 'Your recovery session expired. Request a new password reset link.'
            : error.message,
        )
      }
    },
    async signOut() {
      const { error } = await getClient().auth.signOut({ scope: 'local' })
      if (error) throw new Error(error.message)
    },
  }
}

export const supabaseAuth = createAuthAdapter()

export async function getAuthAdapter() {
  return supabaseAuth
}

export const SIGNUP_NOTICE = 'New accounts require email confirmation before sign-in.'
export const RECOVERY_NOTICE =
  'If this address has an eligible account, check your inbox for a password reset link. Check your spam folder too.'
export const CONFIRMATION_NOTICE = 'Confirmation request submitted.'

export class AuthActionError extends Error {
  code: string

  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

export function createEmailCooldown(now = Date.now) {
  const deadlines = new Map<string, number>()
  const key = (kind: string, email: string) => `${kind}:${email.trim().toLowerCase()}`
  return {
    remaining(kind: string, email: string) {
      return Math.max(0, Math.ceil(((deadlines.get(key(kind, email)) ?? 0) - now()) / 1000))
    },
    start(kind: string, email: string) {
      deadlines.set(key(kind, email), now() + 60000)
    },
  }
}

export type EmailAction = 'confirmation' | 'recovery'

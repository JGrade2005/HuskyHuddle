import { type SubmitEvent, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { CONFIRMATION_NOTICE, SIGNUP_NOTICE } from '../auth/authFeedback'
import AuthLayout from '../components/layout/AuthLayout'
import Field from '../components/ui/Field'
import Notice from '../components/ui/Notice'
import { useAuthEmailCooldown } from '../hooks/useAuthEmailCooldown'
import type { RoutePath } from '../routing/routes'

export default function VerificationPage({ returnTo }: { returnTo: RoutePath }) {
  const {
    pendingEmail: email,
    confirmationContext,
    resendVerification,
    initializationError,
  } = useAuth()
  const cooldown = useAuthEmailCooldown('confirmation', email)
  const [pending, setPending] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [failed, setFailed] = useState(false)

  async function resend(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || cooldown || !confirmationContext) return
    setPending(true)
    setFeedback('')
    try {
      await resendVerification(email)
      setFailed(false)
      setFeedback(CONFIRMATION_NOTICE)
    } catch (error) {
      setFailed(true)
      setFeedback(error instanceof Error ? error.message : 'Could not request an email. Try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout>
      <div className="hh-auth-content">
        <section className="hh-card hh-auth-card" aria-labelledby="verification-heading">
          <h1 id="verification-heading">
            {confirmationContext === 'unconfirmed'
              ? 'Confirm your email'
              : 'Continue to Husky Huddle'}
          </h1>
          <Notice>
            {confirmationContext === 'signup'
              ? SIGNUP_NOTICE
              : confirmationContext === 'unconfirmed'
                ? 'Confirm your email before signing in.'
                : 'Sign up or sign in to continue email confirmation.'}
          </Notice>
          {initializationError && <Notice kind="error">{initializationError}</Notice>}
          {feedback && <Notice kind={failed ? 'error' : 'success'}>{feedback}</Notice>}
          <div className="hh-actions">
            <a className="hh-button" href={`#/sign-in?returnTo=${encodeURIComponent(returnTo)}`}>
              Sign in
            </a>
            <a
              className="hh-button hh-button-secondary"
              href={`#/forgot-password?returnTo=${encodeURIComponent(returnTo)}`}
            >
              Reset password
            </a>
          </div>
          {confirmationContext && email && (
            <form className="hh-form" onSubmit={resend} aria-busy={pending}>
              <Field
                id="verification-email"
                label="UConn email"
                type="email"
                required
                autoComplete="email"
                value={email}
                disabled={pending}
                readOnly
              />
              <button type="submit" className="hh-button" disabled={pending || cooldown > 0}>
                {pending
                  ? 'Requesting email…'
                  : cooldown
                    ? `Resend available in ${cooldown}s`
                    : 'Resend confirmation email'}
              </button>
            </form>
          )}
        </section>
      </div>
    </AuthLayout>
  )
}

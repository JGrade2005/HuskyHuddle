import { type SubmitEvent, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { RECOVERY_NOTICE } from '../auth/authFeedback'
import AuthLayout from '../components/layout/AuthLayout'
import Field from '../components/ui/Field'
import Notice from '../components/ui/Notice'
import { useAuthEmailCooldown } from '../hooks/useAuthEmailCooldown'
import type { RoutePath } from '../routing/routes'
import { validateEmail } from '../services/accountValidation'

export default function ForgotPasswordPage({ returnTo }: { returnTo: RoutePath }) {
  const { pendingEmail, requestPasswordRecovery } = useAuth()
  const [email, setEmail] = useState(pendingEmail)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [failed, setFailed] = useState(false)
  const [pending, setPending] = useState(false)
  const cooldown = useAuthEmailCooldown('recovery', email)

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || cooldown) return
    const validation = validateEmail(email)
    setError(validation ?? '')
    if (validation) return
    setPending(true)
    setFeedback('')
    try {
      await requestPasswordRecovery(email)
      setFailed(false)
      setFeedback(RECOVERY_NOTICE)
    } catch (error) {
      setFailed(true)
      setFeedback(
        error instanceof Error
          ? error.message
          : 'Could not request a reset link. Please try again later.',
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout>
      <div className="hh-auth-content">
        <section className="hh-card hh-auth-card" aria-labelledby="recovery-heading">
          <h1 id="recovery-heading">Forgot your password?</h1>
          <p>Enter your UConn email to request a reset link. Open it in this browser.</p>
          {feedback && <Notice kind={failed ? 'error' : 'success'}>{feedback}</Notice>}
          <form className="hh-form" onSubmit={submit} noValidate aria-busy={pending}>
            <Field
              id="recovery-email"
              label="UConn email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              disabled={pending}
              value={email}
              error={error}
              onChange={(event) => {
                setEmail(event.target.value)
                setError('')
                setFeedback('')
              }}
            />
            <button type="submit" className="hh-button" disabled={pending || cooldown > 0}>
              {pending
                ? 'Requesting link…'
                : cooldown
                  ? `Try again in ${cooldown}s`
                  : 'Request password reset'}
            </button>
          </form>
          <p>
            <a href={`#/sign-in?returnTo=${encodeURIComponent(returnTo)}`}>Back to sign in</a>
          </p>
        </section>
      </div>
    </AuthLayout>
  )
}

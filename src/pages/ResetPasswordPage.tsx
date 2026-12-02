import { type SubmitEvent, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import AuthLayout from '../components/layout/AuthLayout'
import Field from '../components/ui/Field'
import Notice from '../components/ui/Notice'
import { hasErrors, validatePasswordFields } from '../services/accountValidation'

export default function ResetPasswordPage() {
  const { recoveryActive, passwordUpdated, updatePassword, initializationError, signOut } =
    useAuth()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [errors, setErrors] = useState<{ password?: string; confirmPassword?: string }>({})
  const [feedback, setFeedback] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || !recoveryActive) return
    const validation = validatePasswordFields(password, confirmation)
    setErrors(validation)
    if (hasErrors(validation)) return
    setPending(true)
    setFeedback('')
    try {
      await updatePassword(password)
    } catch (error) {
      setFeedback(
        error instanceof Error
          ? error.message
          : 'Could not update your password. Please try again.',
      )
    } finally {
      setPassword('')
      setConfirmation('')
      setPending(false)
    }
  }

  return (
    <AuthLayout>
      <div className="hh-auth-content">
        <section className="hh-card hh-auth-card" aria-labelledby="reset-heading">
          <h1 id="reset-heading">Reset your password</h1>
          {feedback && <Notice kind="error">{feedback}</Notice>}
          {passwordUpdated ? (
            <>
              <Notice kind="success">
                Your password was updated. You are signed in and can continue.
              </Notice>
              <a className="hh-button" href="#/discover">
                Continue to Husky Huddle
              </a>
            </>
          ) : !recoveryActive ? (
            <>
              <Notice kind="error">
                {initializationError ||
                  'A valid password recovery session is required. The link may have expired or already been used.'}
              </Notice>
              <p>
                <a href="#/forgot-password">Request a new reset link</a>
              </p>
              <a href="#/sign-in">Back to sign in</a>
            </>
          ) : (
            <>
              <p>Choose a new password with at least 10 characters.</p>
              <form className="hh-form" onSubmit={submit} noValidate aria-busy={pending}>
                <Field
                  id="reset-password"
                  label="New password"
                  type="password"
                  autoComplete="new-password"
                  required
                  disabled={pending}
                  value={password}
                  error={errors.password}
                  onChange={(event) => {
                    setPassword(event.target.value)
                    setErrors({})
                    setFeedback('')
                  }}
                />
                <Field
                  id="reset-confirm-password"
                  label="Confirm new password"
                  type="password"
                  autoComplete="new-password"
                  required
                  disabled={pending}
                  value={confirmation}
                  error={errors.confirmPassword}
                  onChange={(event) => {
                    setConfirmation(event.target.value)
                    setErrors({})
                    setFeedback('')
                  }}
                />
                <button type="submit" className="hh-button" disabled={pending}>
                  {pending ? 'Updating password…' : 'Save new password'}
                </button>
              </form>
              <button
                type="button"
                className="hh-text-button"
                disabled={pending}
                onClick={() => {
                  void signOut().catch(() => setFeedback('Could not sign out. Please try again.'))
                }}
              >
                Cancel and sign out
              </button>
            </>
          )}
        </section>
      </div>
    </AuthLayout>
  )
}

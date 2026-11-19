import { type SubmitEvent, useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { PAGE_TITLES, type RoutePath } from '../../routing/routes'
import { hasErrors, validateEmail, validateGraduationYear } from '../../services/accountValidation'
import Field from '../ui/Field'
import Notice from '../ui/Notice'

interface AuthFormProps {
  mode: 'sign-in' | 'sign-up'
  returnTo: RoutePath
  showReturnNote: boolean
}

export default function AuthForm({ mode, returnTo, showReturnNote }: AuthFormProps) {
  const { signIn, signUp, startDevelopmentSession, initializationError } = useAuth()
  const registering = mode === 'sign-up'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [graduationYear, setGraduationYear] = useState('')
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [feedback, setFeedback] = useState('')
  const [pending, setPending] = useState<'form' | 'mock' | null>(null)
  const returnQuery = showReturnNote ? `?returnTo=${encodeURIComponent(returnTo)}` : ''

  function clearFieldError(field: string) {
    setErrors((current) => ({ ...current, [field]: undefined }))
    setFeedback('')
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const validation: Record<string, string | undefined> = {
      email: validateEmail(email),
      password: !password.trim()
        ? 'Enter your password.'
        : registering && password.length < 10
          ? 'Use at least 10 characters.'
          : undefined,
      confirmPassword: registering
        ? !confirmPassword
          ? 'Confirm your password.'
          : password !== confirmPassword
            ? 'The passwords do not match.'
            : undefined
        : undefined,
      graduationYear: registering ? validateGraduationYear(Number(graduationYear)) : undefined,
    }
    setErrors(validation)
    if (hasErrors(validation)) {
      setFeedback('Please correct the highlighted fields and try again.')
      requestAnimationFrame(() =>
        form.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus(),
      )
      return
    }
    setFeedback('')
    setPending('form')
    try {
      const credentials = { email: email.trim().toLowerCase(), password }
      if (registering) await signUp({ ...credentials, graduationYear: Number(graduationYear) })
      else await signIn(credentials)
    } catch (error) {
      setFeedback(
        error instanceof Error ? error.message : 'Something went wrong. Please try again.',
      )
    } finally {
      setPassword('')
      setConfirmPassword('')
      setPending(null)
    }
  }

  async function enterMock() {
    if (pending) return
    setFeedback('')
    setPending('mock')
    try {
      await startDevelopmentSession()
    } catch (error) {
      setFeedback(
        error instanceof Error ? error.message : 'Could not start the development session.',
      )
    } finally {
      setPending(null)
    }
  }

  return (
    <div className="hh-auth-content">
      {showReturnNote && (
        <Notice>
          Sign in to continue. You will return to{' '}
          <strong>{PAGE_TITLES[returnTo].toLowerCase()}</strong> after signing in.
        </Notice>
      )}
      <section className="hh-card hh-auth-card" aria-labelledby="auth-heading">
        <nav className="hh-auth-tabs" aria-label="Account access">
          <a href={`#/sign-in${returnQuery}`} aria-current={!registering ? 'page' : undefined}>
            Sign in
          </a>
          <a href={`#/sign-up${returnQuery}`} aria-current={registering ? 'page' : undefined}>
            Create account
          </a>
        </nav>
        <h1 id="auth-heading">{registering ? 'Create your account' : 'Welcome back'}</h1>
        {initializationError && <Notice kind="error">{initializationError}</Notice>}
        {feedback && <Notice kind="error">{feedback}</Notice>}
        <form onSubmit={submit} noValidate aria-busy={pending === 'form'} className="hh-form">
          <Field
            id="auth-email"
            name="email"
            type="email"
            label="UConn email"
            autoComplete="email"
            inputMode="email"
            required
            maxLength={254}
            value={email}
            disabled={Boolean(pending)}
            error={errors.email}
            hint="Ends in @uconn.edu. Never shown to other students."
            onChange={(event) => {
              setEmail(event.target.value)
              clearFieldError('email')
            }}
          />
          <Field
            id="auth-password"
            name="password"
            type="password"
            label="Password"
            autoComplete={registering ? 'new-password' : 'current-password'}
            required
            value={password}
            disabled={Boolean(pending)}
            error={errors.password}
            hint={
              registering
                ? 'Use at least 10 characters. Do not enter a real password in this prototype.'
                : 'Authentication is not connected. Do not enter real credentials.'
            }
            onChange={(event) => {
              setPassword(event.target.value)
              clearFieldError('password')
            }}
          />
          {registering && (
            <>
              <Field
                id="auth-confirm-password"
                name="confirmPassword"
                type="password"
                label="Confirm password"
                autoComplete="new-password"
                required
                value={confirmPassword}
                disabled={Boolean(pending)}
                error={errors.confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value)
                  clearFieldError('confirmPassword')
                }}
              />
              <Field
                id="auth-graduation-year"
                name="graduationYear"
                type="number"
                label="Expected graduation year"
                inputMode="numeric"
                min={new Date().getFullYear()}
                max={new Date().getFullYear() + 10}
                step={1}
                required
                value={graduationYear}
                disabled={Boolean(pending)}
                error={errors.graduationYear}
                placeholder="2027"
                onChange={(event) => {
                  setGraduationYear(event.target.value)
                  clearFieldError('graduationYear')
                }}
              />
            </>
          )}
          <button className="hh-button" type="submit" disabled={Boolean(pending)}>
            {pending === 'form'
              ? registering
                ? 'Checking registration…'
                : 'Checking sign-in…'
              : registering
                ? 'Create account'
                : 'Sign in'}
          </button>
        </form>
        <p className="hh-hint">
          Frontend preview only. Account creation, email confirmation, and password recovery will be
          available after authentication is connected.
        </p>
      </section>
      {import.meta.env.DEV && (
        <section className="hh-dev-access" aria-labelledby="dev-access-heading">
          <h2 id="dev-access-heading">Developing a feature?</h2>
          <p>Use Alex Chen, a fictional student account, to preview protected pages.</p>
          <button
            className="hh-button hh-button-secondary"
            type="button"
            disabled={Boolean(pending)}
            onClick={enterMock}
          >
            {pending === 'mock' ? 'Opening development account…' : 'Continue as Alex Chen'}
          </button>
          <p className="hh-hint">
            Development only. This option is removed from production builds.
          </p>
        </section>
      )}
      <p className="hh-hint">
        Official UConn NetID sign-in is planned if university access is approved.
      </p>
    </div>
  )
}

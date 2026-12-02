import { type SubmitEvent, useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { navigate, type RoutePath } from '../../routing/routes'
import {
  hasErrors,
  validateEmail,
  validatePasswordFields,
  validateProfileEdits,
} from '../../services/accountValidation'
import Field from '../ui/Field'
import Notice from '../ui/Notice'

interface AuthFormProps {
  mode: 'sign-in' | 'sign-up'
  returnTo: RoutePath
  showReturnNote: boolean
}

export default function AuthForm({ mode, returnTo, showReturnNote }: AuthFormProps) {
  const { signIn, signUp, initializationError, pendingEmail, confirmationContext } = useAuth()
  const registering = mode === 'sign-up'
  const [email, setEmail] = useState(() => (registering ? '' : pendingEmail))
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [major, setMajor] = useState('')
  const [graduationYear, setGraduationYear] = useState('')
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [feedback, setFeedback] = useState('')
  const [pending, setPending] = useState(false)
  const returnQuery = showReturnNote ? `?returnTo=${encodeURIComponent(returnTo)}` : ''

  function clearFieldError(field: string) {
    setErrors((current) => ({ ...current, [field]: undefined }))
    setFeedback('')
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const profile = { displayName, major, graduationYear: Number(graduationYear) }
    const validation: Record<string, string | undefined> = {
      email: validateEmail(email),
      password: !password ? 'Enter your password.' : undefined,
      ...(registering
        ? {
            ...validateProfileEdits(profile),
            ...validatePasswordFields(password, confirmPassword),
          }
        : {}),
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
    setPending(true)
    try {
      const normalizedEmail = email.trim().toLowerCase()
      if (registering) {
        await signUp({ email: normalizedEmail, password, ...profile })
        navigate(`/verify?returnTo=${encodeURIComponent(returnTo)}`)
      } else {
        await signIn({ email: normalizedEmail, password })
      }
    } catch (error) {
      setFeedback(
        error instanceof Error ? error.message : 'Something went wrong. Please try again.',
      )
    } finally {
      setPassword('')
      setConfirmPassword('')
      setPending(false)
    }
  }

  return (
    <div className="hh-auth-content">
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
        <form onSubmit={submit} noValidate aria-busy={pending} className="hh-form">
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
            disabled={pending}
            error={errors.email}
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
            disabled={pending}
            error={errors.password}
            hint={registering ? 'Use at least 10 characters.' : undefined}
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
                disabled={pending}
                error={errors.confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value)
                  clearFieldError('confirmPassword')
                }}
              />
              <Field
                id="auth-display-name"
                name="displayName"
                label="Display name"
                autoComplete="nickname"
                required
                maxLength={40}
                value={displayName}
                disabled={pending}
                error={errors.displayName}
                onChange={(event) => {
                  setDisplayName(event.target.value)
                  clearFieldError('displayName')
                }}
              />
              <Field
                id="auth-major"
                name="major"
                label="Major"
                required
                maxLength={60}
                value={major}
                disabled={pending}
                error={errors.major}
                onChange={(event) => {
                  setMajor(event.target.value)
                  clearFieldError('major')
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
                disabled={pending}
                error={errors.graduationYear}
                placeholder={String(new Date().getFullYear() + 1)}
                onChange={(event) => {
                  setGraduationYear(event.target.value)
                  clearFieldError('graduationYear')
                }}
              />
            </>
          )}
          <button className="hh-button" type="submit" disabled={pending}>
            {pending
              ? registering
                ? 'Submitting signup…'
                : 'Signing in…'
              : registering
                ? 'Create account'
                : 'Sign In'}
          </button>
        </form>
        {!registering && (
          <p>
            <a href={`#/forgot-password${returnQuery}`}>Forgot password?</a>
          </p>
        )}
        {!registering && confirmationContext && email.trim().toLowerCase() === pendingEmail && (
          <p>
            <a href={`#/verify${returnQuery}`}>Resend confirmation email</a>
          </p>
        )}
        <p className="hh-hint">
          Sign in with your verified @uconn.edu email. Passwords are sent securely to Supabase Auth.
        </p>
      </section>
    </div>
  )
}

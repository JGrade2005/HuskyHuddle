import { type SubmitEvent, useEffect, useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { navigate, type RoutePath } from '../../routing/routes'
import { hasErrors, validateEmail, validateProfileEdits } from '../../services/accountValidation'
import Field from '../ui/Field'
import Notice from '../ui/Notice'

interface AuthFormProps {
  mode: 'sign-in' | 'sign-up'
  returnTo: RoutePath
  showReturnNote: boolean
}

export default function AuthForm({ mode, returnTo, showReturnNote }: AuthFormProps) {
  const { signIn, signUp, demoAccounts, initializationError, signInHandoff, clearSignInHandoff } =
    useAuth()
  const registering = mode === 'sign-up'
  const [email, setEmail] = useState(() => (registering ? '' : (signInHandoff?.email ?? '')))
  const [accountCreated, setAccountCreated] = useState(() => !registering && Boolean(signInHandoff))
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [major, setMajor] = useState('')
  const [graduationYear, setGraduationYear] = useState('')
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [feedback, setFeedback] = useState('')
  const [pending, setPending] = useState(false)
  const returnQuery = showReturnNote ? `?returnTo=${encodeURIComponent(returnTo)}` : ''
  const sampleAccounts = import.meta.env.DEV
    ? demoAccounts.filter(
        (account) => account.id.startsWith('sample-') && account.status === 'registered',
      )
    : []
  const pendingAccount = demoAccounts.find(
    (account) =>
      account.email === email.trim().toLowerCase() && account.status === 'pending-verification',
  )

  useEffect(() => {
    if (!registering) clearSignInHandoff()
  }, [registering, clearSignInHandoff])

  function clearFieldError(field: string) {
    setErrors((current) => ({ ...current, [field]: undefined }))
    setFeedback('')
    setAccountCreated(false)
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const profile = { displayName, major, graduationYear: Number(graduationYear) }
    const validation: Record<string, string | undefined> = {
      email: validateEmail(email),
      ...(registering
        ? {
            ...validateProfileEdits(profile),
            password: !password.trim()
              ? 'Enter a demonstration password.'
              : password.length < 10
                ? 'Use at least 10 characters.'
                : undefined,
            confirmPassword: !confirmPassword
              ? 'Confirm your demonstration password.'
              : password !== confirmPassword
                ? 'The passwords do not match.'
                : undefined,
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
        // Passwords never leave this form or enter the account adapter.
        const result = await signUp({ email: normalizedEmail, ...profile })
        navigate(
          `/verify?accountId=${encodeURIComponent(result.accountId)}&returnTo=${encodeURIComponent(returnTo)}`,
        )
      } else {
        await signIn({ email: normalizedEmail })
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
        {accountCreated && <Notice kind="success">Account created! You can now sign in.</Notice>}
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
            required={registering}
            value={password}
            disabled={pending}
            error={errors.password}
            hint={registering ? 'Use a sample password with at least 10 characters.' : undefined}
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
                ? 'Creating local account…'
                : 'Opening demo session…'
              : registering
                ? 'Create account'
                : 'Sign In'}
          </button>
        </form>
        {pendingAccount && feedback && (
          <p className="hh-hint">
            This email has an unfinished registration.{' '}
            <a
              href={`#/verify?accountId=${encodeURIComponent(pendingAccount.id)}&returnTo=${encodeURIComponent(returnTo)}`}
            >
              Resume demo verification
            </a>
          </p>
        )}
        {!registering && sampleAccounts.length > 0 && (
          <div className="hh-sample-accounts">
            <p className="hh-hint">Fictional sample accounts. Choose one to fill in its email:</p>
            <ul>
              {sampleAccounts.map((account) => (
                <li key={account.id}>
                  <button
                    type="button"
                    className="hh-text-button"
                    disabled={pending}
                    onClick={() => {
                      setEmail(account.email)
                      clearFieldError('email')
                    }}
                  >
                    {account.displayName}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="hh-hint">
          {import.meta.env.DEV
            ? 'Simulated authentication: passwords are not checked and email ownership is not verified.'
            : 'Local demo authentication is unavailable in production.'}
        </p>
      </section>
    </div>
  )
}

import { useAuth } from '../auth/AuthContext'
import VerificationForm from '../components/auth/VerificationForm'
import AuthLayout from '../components/layout/AuthLayout'
import Notice from '../components/ui/Notice'
import { navigate, type RoutePath } from '../routing/routes'

export default function VerificationPage({
  accountId,
  returnTo,
}: {
  accountId: string
  returnTo: RoutePath
}) {
  const { demoAccounts, verifyRegistration, initializationError, prepareSignIn } = useAuth()
  const account = demoAccounts.find((account) => account.id === accountId)
  const completed = account?.status === 'registered'
  const signInHref = `#/sign-in?returnTo=${encodeURIComponent(returnTo)}`

  function finishVerification() {
    if (!account) return
    prepareSignIn(account.email)
    navigate(`/sign-in?returnTo=${encodeURIComponent(returnTo)}`, true)
  }

  return (
    <AuthLayout>
      <div className="hh-auth-content">
        <section className="hh-card hh-auth-card" aria-labelledby="verification-heading">
          <h1 id="verification-heading">
            {completed ? 'Demo account registered' : 'Demo email verification'}
          </h1>
          <Notice>
            This simulates the future email confirmation step. No real email is sent, and this does
            not prove email ownership.
          </Notice>
          {initializationError && <Notice kind="error">{initializationError}</Notice>}
          {!import.meta.env.DEV ? (
            <Notice kind="error">
              Local demo verification is disabled in production. Real authentication is not
              connected yet.
            </Notice>
          ) : !account ? (
            <>
              <Notice kind="error">
                This local registration could not be found. Use the Sign In page to resume a pending
                registration, or create an account.
              </Notice>
              <a href="#/sign-up">Create an account</a>
            </>
          ) : completed ? (
            <Notice kind="success">
              {account.email} is registered for this browser demo. Sign in to open its profile. You
              have not been signed in automatically.
            </Notice>
          ) : (
            <>
              <p>
                Complete the simulated confirmation for{' '}
                <strong className="hh-wrap">{account.email}</strong>.
              </p>
              <VerificationForm
                key={account.id}
                onVerify={(code) => verifyRegistration(account.id, code)}
                onVerified={finishVerification}
              />
            </>
          )}
          {completed ? (
            <button type="button" className="hh-button" onClick={finishVerification}>
              Continue to sign in
            </button>
          ) : (
            <a href={signInHref}>Back to sign in</a>
          )}
        </section>
      </div>
    </AuthLayout>
  )
}

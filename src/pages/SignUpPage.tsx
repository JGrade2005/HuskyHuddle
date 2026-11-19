import AuthForm from '../components/auth/AuthForm'
import AuthLayout from '../components/layout/AuthLayout'
import type { RoutePath } from '../routing/routes'

export default function SignUpPage({
  returnTo,
  showReturnNote,
}: {
  returnTo: RoutePath
  showReturnNote: boolean
}) {
  return (
    <AuthLayout>
      <AuthForm mode="sign-up" returnTo={returnTo} showReturnNote={showReturnNote} />
    </AuthLayout>
  )
}

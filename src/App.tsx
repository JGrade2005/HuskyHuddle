import { useEffect } from 'react'
import { useAuth } from './auth/AuthContext'
import AppShell from './components/layout/AppShell'
import Notice from './components/ui/Notice'
import { useRoute } from './hooks/useRoute'
import DiscoverGroupsPage from './pages/DiscoverGroupsPage'
import EditProfilePage from './pages/EditProfilePage'
import FloorPlanPage from './pages/FloorPlanPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import GroupDetailsPage from './pages/GroupDetailsPage'
import GroupEditorPage from './pages/GroupEditorPage'
import MyGroupsPage from './pages/MyGroupsPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import SettingsPage from './pages/SettingsPage'
import SignInPage from './pages/SignInPage'
import SignUpPage from './pages/SignUpPage'
import StudentProfilePage from './pages/StudentProfilePage'
import VerificationPage from './pages/VerificationPage'
import {
  authenticationRedirect,
  isGroupPath,
  navigate,
  PAGE_TITLES,
  profileRedirect,
} from './routing/routes'

export default function App() {
  const route = useRoute()
  const { user, loading, profile, profileStatus, recoveryActive } = useAuth()
  const redirect =
    authenticationRedirect(route, Boolean(user), recoveryActive) ??
    profileRedirect(route, profileStatus === 'missing')
  const redirecting = !loading && Boolean(redirect)

  useEffect(() => {
    if (loading) return
    if (redirect) navigate(redirect, true)
  }, [loading, redirect])

  useEffect(() => {
    if (loading || redirecting) return
    document.title = `${PAGE_TITLES[route.path]} | Husky Huddle`
    window.scrollTo(0, 0)
    const frame = requestAnimationFrame(() => document.getElementById('main')?.focus())
    return () => cancelAnimationFrame(frame)
  }, [route.path, loading, redirecting])

  if (loading || redirecting) {
    return (
      <main id="main" tabIndex={-1} className="hh-container hh-page">
        <Notice>Loading your session…</Notice>
      </main>
    )
  }
  const showReturnNote = new URLSearchParams(window.location.hash.split('?')[1]).has('returnTo')
  if (route.path === '/sign-in')
    return <SignInPage returnTo={route.returnTo} showReturnNote={showReturnNote} />
  if (route.path === '/sign-up')
    return <SignUpPage returnTo={route.returnTo} showReturnNote={showReturnNote} />
  if (route.path === '/verify') return <VerificationPage returnTo={route.returnTo} />
  if (route.path === '/forgot-password') return <ForgotPasswordPage returnTo={route.returnTo} />
  if (route.path === '/reset-password') return <ResetPasswordPage />

  if (route.path === '/not-found') {
    const content = (
      <>
        <h1>Page not found</h1>
        <p>That page does not exist.</p>
        <a className="hh-button" href={user ? '#/discover' : '#/sign-in'}>
          Return to {user ? 'Discover' : 'sign in'}
        </a>
      </>
    )
    return user ? (
      <AppShell path={route.path}>{content}</AppShell>
    ) : (
      <main id="main" tabIndex={-1} className="hh-container hh-page">
        {content}
      </main>
    )
  }
  if (!user) return null
  // Wait for the first profile check, so group requests do not fail before the redirect.
  if (profileStatus === 'loading' && !profile && isGroupPath(route.path)) {
    return (
      <AppShell path={route.path}>
        <Notice>Loading your profile…</Notice>
      </AppShell>
    )
  }

  return (
    <AppShell path={route.path}>
      {route.path === '/profile' ? (
        <StudentProfilePage />
      ) : route.path === '/profile/edit' ? (
        profileStatus === 'loading' ? (
          <Notice>Loading your profile…</Notice>
        ) : (
          <EditProfilePage key={user.id} returnTo={route.returnTo} />
        )
      ) : route.path === '/settings' ? (
        <SettingsPage />
      ) : route.path === '/discover' ? (
        <DiscoverGroupsPage key="discover" />
      ) : route.path === '/my-groups' ? (
        <MyGroupsPage />
      ) : route.path === '/indoor' ? (
        <FloorPlanPage key={window.location.hash} />
      ) : route.path === '/groups/details' ? (
        <GroupDetailsPage key={route.groupId} groupId={route.groupId} notice={route.groupNotice} />
      ) : route.path === '/groups/new' ? (
        <GroupEditorPage key="new-group" />
      ) : route.path === '/groups/edit' ? (
        <GroupEditorPage key={route.groupId} groupId={route.groupId} />
      ) : (
        <DiscoverGroupsPage key="map" mapMode />
      )}
    </AppShell>
  )
}

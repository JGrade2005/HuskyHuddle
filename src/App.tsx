import { useEffect } from 'react'
import { useAuth } from './auth/AuthContext'
import AppShell from './components/layout/AppShell'
import Notice from './components/ui/Notice'
import { useRoute } from './hooks/useRoute'
import DiscoverGroupsPage from './pages/DiscoverGroupsPage'
import EditProfilePage from './pages/EditProfilePage'
import GroupDetailsPage from './pages/GroupDetailsPage'
import GroupEditorPage from './pages/GroupEditorPage'
import MyGroupsPage from './pages/MyGroupsPage'
import SignInPage from './pages/SignInPage'
import SignUpPage from './pages/SignUpPage'
import StudentProfilePage from './pages/StudentProfilePage'
import VerificationPage from './pages/VerificationPage'
import { navigate, PAGE_TITLES, PROTECTED_PATHS } from './routing/routes'

export default function App() {
  const route = useRoute()
  const { user, loading } = useAuth()
  const protectedPage = PROTECTED_PATHS.includes(route.path)
  const authPage =
    route.path === '/sign-in' || route.path === '/sign-up' || route.path === '/verify'
  const redirecting = !loading && ((!user && protectedPage) || (Boolean(user) && authPage))

  useEffect(() => {
    if (loading) return
    if (!user && protectedPage) {
      navigate(`/sign-in?returnTo=${encodeURIComponent(route.requestedPath)}`, true)
    } else if (user && authPage) {
      navigate(route.returnTo, true)
    }
  }, [loading, user, protectedPage, authPage, route.requestedPath, route.returnTo])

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
  if (route.path === '/verify')
    return <VerificationPage accountId={route.accountId} returnTo={route.returnTo} />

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

  return (
    <AppShell path={route.path}>
      {route.path === '/profile' ? (
        <StudentProfilePage />
      ) : route.path === '/profile/edit' ? (
        <EditProfilePage />
      ) : route.path === '/discover' ? (
        <DiscoverGroupsPage key="discover" />
      ) : route.path === '/my-groups' ? (
        <MyGroupsPage />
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

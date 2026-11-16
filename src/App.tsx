import { useEffect, useState } from 'react'
import { useStudyGroups } from './hooks/useStudyGroups'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import ProfilePage from './pages/ProfilePage'
import { loadDemoSession, loadProfile, saveDemoSession, saveProfile } from './services/demoProfile'
import { DEMO_STUDENT } from './services/studyGroups'
import type { StudentProfile } from './types/profile'

export default function App() {
  const [profileState, setProfileState] = useState(loadProfile)
  const [signedIn, setSignedIn] = useState(loadDemoSession)
  const [page, setPage] = useState<'discover' | 'profile'>('discover')
  const [sessionWarning, setSessionWarning] = useState('')
  const studyGroups = useStudyGroups(profileState.profile.name)
  const { profile, warning } = profileState

  useEffect(() => {
    document.title = `${!signedIn ? 'Demo login' : page === 'profile' ? 'My profile' : 'Campus groups'} | Husky Huddle`
    window.scrollTo(0, 0)
  }, [signedIn, page])

  function changeSession(active: boolean) {
    const saved = saveDemoSession(active)
    setSignedIn(active)
    setPage('discover')
    setSessionWarning(
      saved ? '' : 'The demo session could not be saved. Login state may reset after a refresh.',
    )
  }

  function updateProfile(next: StudentProfile) {
    const saved = saveProfile(next)
    setProfileState({
      profile: next,
      warning: saved
        ? ''
        : 'Profile updated for this session only. Browser storage is unavailable or full.',
    })
  }

  return (
    <>
      {sessionWarning && (
        <p className="error global-notice" role="alert">
          {sessionWarning}
        </p>
      )}
      {!signedIn ? (
        <LoginPage name={profile.name} onLogin={() => changeSession(true)} />
      ) : (
        <>
          <a className="skip-link" href="#main">
            Skip to content
          </a>
          <header className="site-header">
            <button type="button" className="brand" onClick={() => setPage('discover')}>
              Husky Huddle<span>UConn study groups</span>
            </button>
            <nav className="header-nav" aria-label="Main navigation">
              <button
                type="button"
                aria-current={page === 'discover' ? 'page' : undefined}
                onClick={() => setPage('discover')}
              >
                Explore campus
              </button>
              <button
                type="button"
                aria-current={page === 'profile' ? 'page' : undefined}
                onClick={() => setPage('profile')}
              >
                My profile
              </button>
              <button type="button" onClick={() => changeSession(false)}>
                Sign out
              </button>
            </nav>
            <span className="demo-badge">{profile.name} / Demo</span>
          </header>
          {warning && (
            <p className="error global-notice" role="alert">
              {warning}
            </p>
          )}
          {page === 'profile' ? (
            <ProfilePage
              profile={profile}
              onSave={updateProfile}
              groupCount={
                studyGroups.groups.filter((group) => group.memberIds.includes(DEMO_STUDENT.id))
                  .length
              }
            />
          ) : (
            <HomePage studyGroups={studyGroups} profileName={profile.name} />
          )}
        </>
      )}
    </>
  )
}

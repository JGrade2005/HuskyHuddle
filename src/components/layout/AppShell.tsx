import { type ReactNode, useRef, useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import type { RoutePath } from '../../routing/routes'
import Notice from '../ui/Notice'
import Brand from './Brand'

const navigation = [
  { path: '/discover', label: 'Home', mobileLabel: 'Discover', icon: 'search' },
  { path: '/map', label: 'Map', mobileLabel: 'Map', icon: 'map' },
  { path: '/groups/new', label: 'Create Group', mobileLabel: 'Create', icon: 'add' },
  { path: '/my-groups', label: 'My groups', mobileLabel: 'My groups', icon: 'groups' },
  { path: '/profile', label: 'My profile', mobileLabel: 'Profile', icon: 'profile' },
] as const

function NavigationIcon({ kind }: { kind: string }) {
  const paths: Record<string, string> = {
    search: 'M3 3h12v12H3z M15 15l6 6',
    map: 'M9 3 3 6v15l6-3 6 3 6-3V3l-6 3-6-3z M9 3v15 M15 6v15',
    add: 'M12 3v18 M3 12h18',
    groups: 'M3 3h6v6H3z M15 3h6v6h-6z M3 15h6v6H3z M15 15h6v6h-6z',
    profile: 'M8 3h8v8H8z M4 16h16v5H4z',
  }
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d={paths[kind]} />
    </svg>
  )
}

export default function AppShell({ path, children }: { path: RoutePath; children: ReactNode }) {
  const { user, signOut } = useAuth()
  const account = useRef<HTMLDetailsElement>(null)
  const [error, setError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const initials = user?.displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join('')
    .toUpperCase()
  const active = (target: string) =>
    path === target ||
    (target === '/profile' && (path === '/profile/edit' || path === '/settings')) ||
    (target === '/discover' && path === '/groups/details') ||
    (target === '/map' && path === '/indoor') ||
    (target === '/my-groups' && path === '/groups/edit')

  async function logout() {
    setError('')
    setSigningOut(true)
    try {
      await signOut()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not sign out. Please try again.')
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <div
      className={`hh-shell ${path === '/map' ? 'hh-map-route' : path === '/discover' ? 'hh-home-route' : ''} ${path === '/groups/new' || path === '/groups/edit' ? 'hh-create-route' : ''}`}
    >
      <button
        type="button"
        className="hh-skip"
        onClick={() => {
          document.getElementById('main')?.focus()
        }}
      >
        Skip to content
      </button>
      <header className="hh-header">
        <div className="hh-header-inner">
          <Brand />
          <nav className="hh-desktop-nav" aria-label="Main navigation">
            {navigation
              .filter((item) => ['Home', 'Map', 'My groups'].includes(item.label))
              .map((item) => (
                <a
                  key={item.path}
                  href={`#${item.path}`}
                  aria-current={active(item.path) ? 'page' : undefined}
                >
                  {item.label}
                </a>
              ))}
          </nav>
          <a
            className="hh-button hh-create-link"
            href="#/groups/new"
            aria-current={active('/groups/new') ? 'page' : undefined}
          >
            Create Group
          </a>
          <details
            key={path}
            className="hh-account"
            ref={account}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && account.current) {
                account.current.open = false
                account.current.querySelector('summary')?.focus()
              }
            }}
          >
            <summary
              aria-label={`Account options for ${user?.displayName}`}
              className={active('/profile') ? 'hh-account-active' : ''}
            >
              {initials}
            </summary>
            <div className="hh-account-panel">
              <p>
                Signed in as <strong>{user?.displayName}</strong>
                <span>{user?.email}</span>
              </p>
              <a href="#/profile" aria-current={path === '/profile' ? 'page' : undefined}>
                My profile
              </a>
              <a href="#/profile/edit" aria-current={path === '/profile/edit' ? 'page' : undefined}>
                Edit profile
              </a>
              <a href="#/my-groups">My groups</a>
              <a href="#/settings" aria-current={path === '/settings' ? 'page' : undefined}>
                Settings
              </a>
              <button type="button" onClick={logout} disabled={signingOut}>
                {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
            </div>
          </details>
        </div>
      </header>
      {error && (
        <div className="hh-container">
          <Notice kind="error">{error}</Notice>
        </div>
      )}
      <main id="main" tabIndex={-1} className="hh-container hh-page">
        {children}
      </main>
      <footer className="hh-footer hh-container">
        <span>Husky Huddle is a student project for CSE 4095.</span>
        <span>Not an official UConn service.</span>
      </footer>
      <nav className="hh-mobile-nav" aria-label="Mobile navigation">
        {navigation.map((item) => (
          <a
            key={item.path}
            href={`#${item.path}`}
            aria-current={active(item.path) ? 'page' : undefined}
            className={item.icon === 'add' ? 'hh-mobile-add' : ''}
          >
            <NavigationIcon kind={item.icon} />
            <span>{item.mobileLabel}</span>
          </a>
        ))}
      </nav>
    </div>
  )
}

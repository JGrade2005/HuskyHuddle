export const PAGE_TITLES = {
  '/sign-in': 'Sign in',
  '/sign-up': 'Create account',
  '/verify': 'Demo email verification',
  '/discover': 'Discover groups',
  '/map': 'Campus map',
  '/my-groups': 'My groups',
  '/groups/new': 'Create group',
  '/profile': 'My profile',
  '/profile/edit': 'Edit profile',
  '/not-found': 'Page not found',
} as const

export type RoutePath = keyof typeof PAGE_TITLES
export const PROTECTED_PATHS: RoutePath[] = [
  '/discover',
  '/map',
  '/my-groups',
  '/groups/new',
  '/profile',
  '/profile/edit',
]

export function readRoute() {
  const raw = window.location.hash.slice(1) || '/discover'
  const [rawPath, query = ''] = raw.split('?')
  const path: RoutePath = Object.hasOwn(PAGE_TITLES, rawPath)
    ? (rawPath as RoutePath)
    : '/not-found'
  const requested = new URLSearchParams(query).get('returnTo')
  const returnTo = PROTECTED_PATHS.find((candidate) => candidate === requested) ?? '/discover'
  return { path, returnTo, accountId: new URLSearchParams(query).get('accountId') ?? '' }
}

export function navigate(path: string, replace = false) {
  if (replace) {
    window.history.replaceState(null, '', `#${path}`)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  } else window.location.hash = path
}

export const PAGE_TITLES = {
  '/sign-in': 'Sign in',
  '/sign-up': 'Create account',
  '/verify': 'Demo email verification',
  '/discover': 'Discover groups',
  '/map': 'Campus map',
  '/my-groups': 'My groups',
  '/groups/new': 'Create group',
  '/groups/details': 'Group details',
  '/profile': 'My profile',
  '/profile/edit': 'Edit profile',
  '/not-found': 'Page not found',
} as const

export type RoutePath = keyof typeof PAGE_TITLES | `/groups/${string}`
export const PROTECTED_PATHS: RoutePath[] = [
  '/discover',
  '/map',
  '/my-groups',
  '/groups/new',
  '/groups/details',
  '/profile',
  '/profile/edit',
]

export function readRoute() {
  const raw = window.location.hash.slice(1) || '/discover'
  const [rawPath, query = ''] = raw.split('?')
  const match = /^\/groups\/([^/?#]+)$/.exec(rawPath)
  let groupId = ''
  try {
    groupId = match ? decodeURIComponent(match[1]) : ''
  } catch {
    /* Invalid URL is handled as not found. */
  }
  const path: keyof typeof PAGE_TITLES = Object.hasOwn(PAGE_TITLES, rawPath)
    ? (rawPath as keyof typeof PAGE_TITLES)
    : groupId
      ? '/groups/details'
      : '/not-found'
  const requested = new URLSearchParams(query).get('returnTo')
  const returnTo =
    PROTECTED_PATHS.find((candidate) => candidate === requested) ??
    (requested && /^\/groups\/[^/?#]+$/.test(requested) ? (requested as RoutePath) : '/discover')
  return {
    path,
    returnTo,
    groupId,
    requestedPath: rawPath,
    accountId: new URLSearchParams(query).get('accountId') ?? '',
  }
}

export function navigate(path: string, replace = false) {
  if (replace) {
    window.history.replaceState(null, '', `#${path}`)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  } else window.location.hash = path
}

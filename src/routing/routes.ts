export const PAGE_TITLES = {
  '/sign-in': 'Sign in',
  '/sign-up': 'Create account',
  '/verify': 'Email verification',
  '/forgot-password': 'Forgot password',
  '/reset-password': 'Reset password',
  '/discover': 'Discover groups',
  '/map': 'Campus map',
  '/indoor': 'Floor plans',
  '/my-groups': 'My groups',
  '/groups/new': 'Create group',
  '/groups/details': 'Group details',
  '/groups/edit': 'Edit group',
  '/profile': 'My profile',
  '/profile/edit': 'Edit profile',
  '/settings': 'Settings',
  '/not-found': 'Page not found',
} as const

export type RoutePath = keyof typeof PAGE_TITLES | `/groups/${string}`
export const PROTECTED_PATHS: RoutePath[] = [
  '/discover',
  '/map',
  '/indoor',
  '/my-groups',
  '/groups/new',
  '/groups/details',
  '/groups/edit',
  '/profile',
  '/profile/edit',
  '/settings',
]

// Account pages stay reachable without a profile.
const GROUP_PATHS = PROTECTED_PATHS.filter((path) => !/^\/(profile|settings)/.test(path))

export function isGroupPath(path: RoutePath): boolean {
  return GROUP_PATHS.includes(path)
}

export function readRoute() {
  const raw = window.location.hash.slice(1) || '/discover'
  const [rawPath, query = ''] = raw.split('?')
  const match = /^\/groups\/([^/?#]+)(\/edit)?$/.exec(rawPath)
  let groupId = ''
  try {
    groupId = match ? decodeURIComponent(match[1]) : ''
  } catch {
    /* Invalid URL is handled as not found. */
  }
  const path: keyof typeof PAGE_TITLES = Object.hasOwn(PAGE_TITLES, rawPath)
    ? (rawPath as keyof typeof PAGE_TITLES)
    : groupId
      ? match?.[2]
        ? '/groups/edit'
        : '/groups/details'
      : '/not-found'
  const requested = new URLSearchParams(query).get('returnTo')
  const returnTo =
    PROTECTED_PATHS.find((candidate) => candidate === requested) ??
    (requested && /^\/groups\/[^/?#]+(?:\/edit)?$/.test(requested)
      ? (requested as RoutePath)
      : '/discover')
  return {
    path,
    returnTo,
    groupId,
    groupNotice:
      query && new URLSearchParams(query).get('notice') === 'created'
        ? ('created' as const)
        : new URLSearchParams(query).get('notice') === 'updated'
          ? ('updated' as const)
          : ('' as const),
    requestedPath: rawPath,
  }
}

export function navigate(path: string, replace = false) {
  if (replace) {
    window.history.replaceState(null, '', `#${path}`)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  } else window.location.hash = path
}

export function authenticationRedirect(
  route: ReturnType<typeof readRoute>,
  signedIn: boolean,
  recovering: boolean,
): string | null {
  if (recovering && route.path !== '/reset-password') return '/reset-password'
  if (!signedIn && PROTECTED_PATHS.includes(route.path)) {
    return `/sign-in?returnTo=${encodeURIComponent(route.requestedPath)}`
  }
  if (signedIn && ['/sign-in', '/sign-up', '/verify'].includes(route.path)) return route.returnTo
  return null
}

// Group features need a saved profile, so new students finish theirs first.
export function profileRedirect(
  route: ReturnType<typeof readRoute>,
  profileMissing: boolean,
): string | null {
  if (!profileMissing || !isGroupPath(route.path)) return null
  return `/profile/edit?returnTo=${encodeURIComponent(route.requestedPath)}`
}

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

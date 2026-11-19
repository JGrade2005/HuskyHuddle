import type {
  Credentials,
  DemoAccountSummary,
  ProfileEdits,
  Registration,
  RegistrationResult,
  UserProfile,
} from '../types/user'

export interface AuthAdapter {
  restoreSession: () => Promise<UserProfile | null>
  signIn: (credentials: Credentials) => Promise<void>
  signUp: (registration: Registration) => Promise<RegistrationResult>
  verifyRegistration: (accountId: string, code: string) => Promise<void>
  listAccounts: () => Promise<DemoAccountSummary[]>
  signOut: () => Promise<void>
  updateProfile: (profile: ProfileEdits, expectedUserId: string) => Promise<UserProfile>
}

// A short UI-only response lets developers inspect pending states. No network request is made.
export const previewResponse = () => new Promise<void>((resolve) => window.setTimeout(resolve, 350))

export const unavailableAuth: AuthAdapter = {
  restoreSession: async () => null,
  listAccounts: async () => [],
  signIn: async () => {
    await previewResponse()
    throw new Error(
      'Sign-in is not connected yet. No credentials were sent. Please try again after authentication is configured.',
    )
  },
  signUp: async () => {
    await previewResponse()
    throw new Error(
      'Your form is valid, but registration is not connected yet. No account was created or verification email sent.',
    )
  },
  verifyRegistration: async () => {
    throw new Error(
      'Demo verification is unavailable in production. Real authentication is not connected yet.',
    )
  },
  signOut: async () => {},
  updateProfile: async () => {
    throw new Error('Profile saving requires authentication.')
  },
}

let adapter: Promise<AuthAdapter> | undefined

export function getAuthAdapter(): Promise<AuthAdapter> {
  if (!adapter) {
    if (import.meta.env.DEV) {
      adapter = import('./localDemoAuth').then((module) => module.localDemoAuth)
    } else {
      adapter = Promise.resolve(unavailableAuth)
    }
  }
  return adapter
}

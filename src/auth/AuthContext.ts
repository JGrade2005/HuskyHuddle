import { createContext, useContext } from 'react'
import type {
  Credentials,
  DemoAccountSummary,
  ProfileEdits,
  Registration,
  RegistrationResult,
  UserProfile,
} from '../types/user'

export interface AuthState {
  user: UserProfile | null
  loading: boolean
  initializationError: string
  demoAccounts: DemoAccountSummary[]
  sessionKind: 'local-demo' | null
  signInHandoff: { email: string } | null
  prepareSignIn: (email: string) => void
  clearSignInHandoff: () => void
  signIn: (credentials: Credentials) => Promise<void>
  signUp: (registration: Registration) => Promise<RegistrationResult>
  verifyRegistration: (accountId: string, code: string) => Promise<void>
  signOut: () => Promise<void>
  updateProfile: (edits: ProfileEdits) => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider.')
  return context
}

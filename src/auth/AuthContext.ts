import type { Session } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'
import type {
  Credentials,
  ProfileEdits,
  Registration,
  RegistrationResult,
  UserProfile,
} from '../types/user'
import type { EmailAction } from './authFeedback'

export interface AuthUser {
  id: string
  email: string
  displayName: string
}

export interface AuthState {
  user: AuthUser | null
  session: Session | null
  loading: boolean
  initializationError: string
  sessionKind: 'supabase' | null
  profile: UserProfile | null
  profileStatus: 'loading' | 'missing' | 'ready' | 'unavailable' | 'signed-out'
  profileError: string
  refreshProfile: () => Promise<void>
  profileDraft: ProfileEdits | null
  pendingEmail: string
  confirmationContext: 'signup' | 'unconfirmed' | null
  recoveryActive: boolean
  passwordUpdated: boolean
  emailCooldown: (kind: EmailAction, email: string) => number
  signIn: (credentials: Credentials) => Promise<void>
  signUp: (registration: Registration) => Promise<RegistrationResult>
  resendVerification: (email: string) => Promise<void>
  requestPasswordRecovery: (email: string) => Promise<void>
  updatePassword: (password: string) => Promise<void>
  signOut: () => Promise<void>
  updateProfile: (edits: ProfileEdits) => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider.')
  return context
}

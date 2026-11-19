import { createContext, useContext } from 'react'
import type { Credentials, ProfileEdits, Registration, UserProfile } from '../types/user'

export interface AuthState {
  user: UserProfile | null
  loading: boolean
  initializationError: string
  signIn: (credentials: Credentials) => Promise<void>
  signUp: (registration: Registration) => Promise<void>
  startDevelopmentSession: () => Promise<void>
  signOut: () => Promise<void>
  updateProfile: (edits: ProfileEdits) => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider.')
  return context
}

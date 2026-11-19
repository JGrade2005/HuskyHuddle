import { type ReactNode, useEffect, useState } from 'react'
import type { UserProfile } from '../types/user'
import { AuthContext, type AuthState } from './AuthContext'
import { getAuthAdapter } from './authAdapter'

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [initializationError, setInitializationError] = useState('')

  useEffect(() => {
    let active = true
    getAuthAdapter()
      .then((adapter) => adapter.restoreSession())
      .then((session) => {
        if (active) setUser(session)
      })
      .catch(() => {
        if (active) setInitializationError('Could not restore your session. Please sign in again.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const value: AuthState = {
    user,
    loading,
    initializationError,
    signIn: async (credentials) => {
      const adapter = await getAuthAdapter()
      await adapter.signIn(credentials)
      setUser(await adapter.restoreSession())
    },
    signUp: async (registration) => {
      await (await getAuthAdapter()).signUp(registration)
    },
    startDevelopmentSession: async () => {
      if (!import.meta.env.DEV) throw new Error('Development accounts are unavailable.')
      setUser(await (await getAuthAdapter()).startDevelopmentSession())
    },
    signOut: async () => {
      await (await getAuthAdapter()).signOut()
      setUser(null)
    },
    updateProfile: async (edits) => {
      if (!user) throw new Error('Sign in before updating your profile.')
      setUser(await (await getAuthAdapter()).updateProfile(edits))
    },
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

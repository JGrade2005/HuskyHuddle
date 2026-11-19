import { type ReactNode, useCallback, useEffect, useState } from 'react'
import type { DemoAccountSummary, UserProfile } from '../types/user'
import { AuthContext, type AuthState } from './AuthContext'
import { getAuthAdapter } from './authAdapter'

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [initializationError, setInitializationError] = useState('')
  const [demoAccounts, setDemoAccounts] = useState<DemoAccountSummary[]>([])
  // A one-use UI handoff, not credentials, URL state, or persistent account data.
  const [signInHandoff, setSignInHandoff] = useState<{ email: string } | null>(null)
  const prepareSignIn = useCallback((email: string) => setSignInHandoff({ email }), [])
  const clearSignInHandoff = useCallback(() => setSignInHandoff(null), [])

  useEffect(() => {
    let active = true
    getAuthAdapter()
      .then(async (adapter) => ({
        user: await adapter.restoreSession(),
        accounts: await adapter.listAccounts(),
      }))
      .then((state) => {
        if (active) {
          setUser(state.user)
          setDemoAccounts(state.accounts)
        }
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
    demoAccounts,
    sessionKind: user && import.meta.env.DEV ? 'local-demo' : null,
    signInHandoff,
    prepareSignIn,
    clearSignInHandoff,
    signIn: async (credentials) => {
      const adapter = await getAuthAdapter()
      await adapter.signIn(credentials)
      setUser(await adapter.restoreSession())
      setInitializationError('')
    },
    signUp: async (registration) => {
      const adapter = await getAuthAdapter()
      const result = await adapter.signUp(registration)
      setDemoAccounts(await adapter.listAccounts())
      setInitializationError('')
      return result
    },
    verifyRegistration: async (accountId, code) => {
      const adapter = await getAuthAdapter()
      await adapter.verifyRegistration(accountId, code)
      setDemoAccounts(await adapter.listAccounts())
    },
    signOut: async () => {
      await (await getAuthAdapter()).signOut()
      setUser(null)
      clearSignInHandoff()
    },
    updateProfile: async (edits) => {
      if (!user) throw new Error('Sign in before updating your profile.')
      setUser(await (await getAuthAdapter()).updateProfile(edits, user.id))
      setDemoAccounts(await (await getAuthAdapter()).listAccounts())
    },
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

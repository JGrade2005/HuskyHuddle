import type { Session } from '@supabase/supabase-js'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { profileService } from '../services/profiles'
import type { UserProfile } from '../types/user'
import { AuthContext, type AuthState } from './AuthContext'
import { eligibleSession, profileDraft, supabaseAuth } from './authAdapter'
import { AuthActionError } from './authFeedback'
import { setProfileSnapshot } from './profileSnapshot'
import {
  clearRecovery,
  type RecoverySession,
  rememberRecovery,
  restoreRecovery,
} from './recoverySession'
import { completeAuthCallback, getSupabaseClient } from './supabaseClient'

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [initializationError, setInitializationError] = useState('')
  const [pendingEmail, setPendingEmail] = useState('')
  const [confirmationContext, setConfirmationContext] =
    useState<AuthState['confirmationContext']>(null)
  const [recovery, setRecovery] = useState<RecoverySession | null>(null)
  const [passwordUpdated, setPasswordUpdated] = useState(false)
  const sessionRef = useRef<Session | null>(null)
  const profileRequest = useRef(0)
  const [profileState, setProfileState] = useState<{
    ownerId: string
    profile: UserProfile | null
    status: AuthState['profileStatus']
    error: string
  }>({ ownerId: '', profile: null, status: 'signed-out', error: '' })

  const applySession = useCallback((next: Session | null) => {
    const eligible = eligibleSession(next)
    if (sessionRef.current?.user.id !== eligible?.user.id) {
      profileRequest.current++
      setProfileSnapshot(null)
      setRecovery(null)
      setPasswordUpdated(false)
    }
    sessionRef.current = eligible
    setSession(eligible)
    if (!eligible) {
      clearRecovery(window.sessionStorage)
      setRecovery(null)
      setPasswordUpdated(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    let unsubscribe = () => {}
    let revision = 0
    async function initialize() {
      try {
        const client = getSupabaseClient()
        const { data } = client.auth.onAuthStateChange((event, next) => {
          if (!active) return
          revision++
          applySession(next)
          const eligible = eligibleSession(next)
          if (eligible && event === 'PASSWORD_RECOVERY') {
            setRecovery(rememberRecovery(eligible, window.sessionStorage))
            setPasswordUpdated(false)
          } else if (eligible && (event === 'INITIAL_SESSION' || event === 'SIGNED_IN')) {
            setRecovery(restoreRecovery(eligible, window.sessionStorage))
          }
          if (next && !eligibleSession(next))
            setInitializationError('Confirm your @uconn.edu email before continuing.')
        })
        unsubscribe = () => data.subscription.unsubscribe()
        const callbackKind = await completeAuthCallback()
        const current = revision
        const { data: restored, error } = await client.auth.getSession()
        if (error) throw error
        if (active && current === revision) {
          applySession(restored.session)
          const eligible = eligibleSession(restored.session)
          if (eligible)
            setRecovery(
              callbackKind === 'recovery'
                ? rememberRecovery(eligible, window.sessionStorage)
                : restoreRecovery(eligible, window.sessionStorage),
            )
        }
      } catch (error) {
        if (active) {
          clearRecovery(window.sessionStorage)
          setRecovery(null)
          setInitializationError(
            error instanceof Error
              ? error.message
              : 'Could not restore your session. Please sign in again.',
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void initialize()
    return () => {
      active = false
      profileRequest.current++
      unsubscribe()
    }
  }, [applySession])

  useEffect(() => {
    if (!recovery) return
    const timer = window.setTimeout(
      () => {
        clearRecovery(window.sessionStorage)
        setRecovery(null)
      },
      Math.max(0, recovery.expiresAt - Date.now()),
    )
    return () => window.clearTimeout(timer)
  }, [recovery])

  const userId = session?.user.id
  const refreshProfile = useCallback(async () => {
    if (!userId) return
    const request = ++profileRequest.current
    setProfileState((previous) => ({
      ownerId: userId,
      profile: previous.ownerId === userId ? previous.profile : null,
      status: 'loading',
      error: '',
    }))
    try {
      const profile = await profileService.get(userId)
      if (request !== profileRequest.current || sessionRef.current?.user.id !== userId) return
      setProfileSnapshot(profile)
      setProfileState({
        ownerId: userId,
        profile,
        status: profile ? 'ready' : 'missing',
        error: '',
      })
    } catch (error) {
      if (request !== profileRequest.current || sessionRef.current?.user.id !== userId) return
      setProfileState((previous) => ({
        ...previous,
        status: 'unavailable',
        error:
          error instanceof Error ? error.message : 'Could not load your profile. Please try again.',
      }))
    }
  }, [userId])

  useEffect(() => {
    if (userId) void refreshProfile()
    return () => {
      profileRequest.current++
    }
  }, [userId, refreshProfile])

  const draft = session ? profileDraft(session) : null
  const currentProfile = profileState.ownerId === userId ? profileState.profile : null
  const value: AuthState = {
    session,
    user: session
      ? {
          id: session.user.id,
          email: session.user.email ?? '',
          displayName: currentProfile?.displayName ?? draft?.displayName ?? 'UConn student',
        }
      : null,
    loading,
    initializationError,
    sessionKind: session ? 'supabase' : null,
    profile: currentProfile,
    profileStatus: !session
      ? 'signed-out'
      : profileState.ownerId === userId
        ? profileState.status
        : 'loading',
    profileError: profileState.ownerId === userId ? profileState.error : '',
    refreshProfile,
    profileDraft: draft,
    pendingEmail,
    confirmationContext,
    recoveryActive: Boolean(
      recovery && recovery.userId === userId && recovery.expiresAt > Date.now(),
    ),
    passwordUpdated,
    emailCooldown: supabaseAuth.emailCooldown,
    signIn: async (credentials) => {
      try {
        await supabaseAuth.signIn(credentials)
      } catch (error) {
        if (error instanceof AuthActionError && error.code === 'email_not_confirmed') {
          setPendingEmail(credentials.email.trim().toLowerCase())
          setConfirmationContext('unconfirmed')
        }
        throw error
      }
      setConfirmationContext(null)
      setPasswordUpdated(false)
      setInitializationError('')
    },
    signUp: async (registration) => {
      const result = await supabaseAuth.signUp(registration)
      setPendingEmail(result.email)
      setConfirmationContext('signup')
      setInitializationError('')
      return result
    },
    resendVerification: async (email) => {
      if (!confirmationContext || email.trim().toLowerCase() !== pendingEmail)
        throw new Error('Sign up or try signing in before requesting confirmation.')
      await supabaseAuth.resendVerification(email)
    },
    requestPasswordRecovery: supabaseAuth.requestPasswordRecovery,
    updatePassword: async (password) => {
      const actorId = sessionRef.current?.user.id
      if (
        !actorId ||
        !recovery ||
        recovery.userId !== actorId ||
        recovery.expiresAt <= Date.now()
      ) {
        throw new AuthActionError(
          'recovery_expired',
          'Request a new password reset link before continuing.',
        )
      }
      try {
        await supabaseAuth.updatePassword(password, actorId)
      } catch (error) {
        if (error instanceof AuthActionError && error.code === 'recovery_expired') {
          clearRecovery(window.sessionStorage)
          setRecovery(null)
        }
        throw error
      }
      if (sessionRef.current?.user.id !== actorId)
        throw new Error('Your account changed. Request a new password reset link.')
      clearRecovery(window.sessionStorage)
      setRecovery(null)
      setPasswordUpdated(true)
    },
    signOut: async () => {
      await supabaseAuth.signOut()
      applySession(null)
      setProfileState({ ownerId: '', profile: null, status: 'signed-out', error: '' })
      setPendingEmail('')
      setConfirmationContext(null)
      setPasswordUpdated(false)
      setInitializationError('')
    },
    updateProfile: async (edits) => {
      const actorId = sessionRef.current?.user.id
      if (!actorId) throw new Error('Sign in before updating your profile.')
      const request = ++profileRequest.current
      const profile = await profileService.patch(actorId, edits)
      if (request !== profileRequest.current || sessionRef.current?.user.id !== actorId) {
        throw new Error('Your account changed. Reopen your profile before continuing.')
      }
      setProfileSnapshot(profile)
      setProfileState({ ownerId: actorId, profile, status: 'ready', error: '' })
    },
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

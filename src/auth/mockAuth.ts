import { hasErrors, validateProfileEdits } from '../services/accountValidation'
import type { ProfileEdits, UserProfile } from '../types/user'
import { type AuthAdapter, previewResponse, unavailableAuth } from './authAdapter'

const SESSION_KEY = 'husky-huddle.dev-session.v1'
const PROFILE_KEY = 'husky-huddle.dev-profile.v1'
const MOCK_USER: UserProfile = {
  id: 'development-alex-chen',
  displayName: 'Alex Chen',
  email: 'alex.chen@uconn.edu',
  major: 'Computer Science',
  graduationYear: 2027,
}

function assertDevelopment() {
  if (!import.meta.env.DEV) throw new Error('Mock authentication is disabled.')
}

function readProfile(): UserProfile {
  const saved = localStorage.getItem(PROFILE_KEY)
  if (!saved) return { ...MOCK_USER }
  try {
    const value: unknown = JSON.parse(saved)
    if (!value || typeof value !== 'object') return { ...MOCK_USER }
    const fields = value as Record<string, unknown>
    if (
      typeof fields.displayName !== 'string' ||
      typeof fields.major !== 'string' ||
      typeof fields.graduationYear !== 'number'
    )
      return { ...MOCK_USER }
    const edits: ProfileEdits = {
      displayName: fields.displayName,
      major: fields.major,
      graduationYear: fields.graduationYear,
    }
    return hasErrors(validateProfileEdits(edits)) ? { ...MOCK_USER } : { ...MOCK_USER, ...edits }
  } catch {
    return { ...MOCK_USER }
  }
}

export const mockAuth: AuthAdapter = {
  ...unavailableAuth,
  restoreSession: async () => {
    assertDevelopment()
    try {
      return sessionStorage.getItem(SESSION_KEY) === 'active' ? readProfile() : null
    } catch {
      return null
    }
  },
  startDevelopmentSession: async () => {
    assertDevelopment()
    await previewResponse()
    try {
      const profile = readProfile()
      sessionStorage.setItem(SESSION_KEY, 'active')
      return profile
    } catch {
      throw new Error(
        'Browser storage is unavailable. Allow storage for this site to use the development account.',
      )
    }
  },
  signOut: async () => {
    assertDevelopment()
    try {
      sessionStorage.removeItem(SESSION_KEY)
    } catch {
      throw new Error('Could not clear the development session. Please try signing out again.')
    }
  },
  updateProfile: async (edits) => {
    assertDevelopment()
    await previewResponse()
    if (sessionStorage.getItem(SESSION_KEY) !== 'active')
      throw new Error('Sign in before saving your profile.')
    if (hasErrors(validateProfileEdits(edits)))
      throw new Error('Please check the highlighted profile fields.')
    const profile = {
      ...MOCK_USER,
      ...edits,
      displayName: edits.displayName.trim(),
      major: edits.major.trim(),
    }
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(profile))
    } catch {
      throw new Error(
        'Could not save your profile. Your edits are still here. Allow browser storage and select Save again.',
      )
    }
    return profile
  },
}

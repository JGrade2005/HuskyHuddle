import type { StudentProfile } from '../types/profile'
import { ACADEMIC_YEARS } from '../types/profile'

const PROFILE_KEY = 'husky-huddle.profile.v1'
const SESSION_KEY = 'husky-huddle.demo-session.v1'

export const DEFAULT_PROFILE: StudentProfile = {
  name: 'Demo student',
  major: 'Computer Science',
  year: 'Junior',
  bio: 'Looking for a friendly group to study and work through practice problems together.',
}

export function validateProfile(profile: StudentProfile): string | null {
  if (!profile.name.trim() || profile.name.trim().length > 60)
    return 'Enter a name between 1 and 60 characters.'
  if (!profile.major.trim() || profile.major.trim().length > 80)
    return 'Enter a major between 1 and 80 characters.'
  if (!ACADEMIC_YEARS.includes(profile.year)) return 'Choose an academic year.'
  if (profile.bio.length > 300) return 'Keep your bio to 300 characters.'
  return null
}

export function loadProfile(): { profile: StudentProfile; warning: string } {
  try {
    const saved = localStorage.getItem(PROFILE_KEY)
    if (!saved) return { profile: DEFAULT_PROFILE, warning: '' }
    const parsed: unknown = JSON.parse(saved)
    if (!parsed || typeof parsed !== 'object') throw new Error('Invalid profile')
    const value = parsed as Record<string, unknown>
    if (
      typeof value.name !== 'string' ||
      typeof value.major !== 'string' ||
      typeof value.year !== 'string' ||
      typeof value.bio !== 'string'
    )
      throw new Error('Invalid profile')
    const profile = value as unknown as StudentProfile
    if (validateProfile(profile)) throw new Error('Invalid profile')
    return { profile, warning: '' }
  } catch {
    return {
      profile: DEFAULT_PROFILE,
      warning: 'Saved profile could not be read. A sample profile is shown.',
    }
  }
}

export function saveProfile(profile: StudentProfile): boolean {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile))
    return true
  } catch {
    return false
  }
}

export function loadDemoSession(): boolean {
  try {
    return sessionStorage.getItem(SESSION_KEY) === 'active'
  } catch {
    return false
  }
}

export function saveDemoSession(active: boolean): boolean {
  try {
    if (active) sessionStorage.setItem(SESSION_KEY, 'active')
    else sessionStorage.removeItem(SESSION_KEY)
    return true
  } catch {
    return false
  }
}

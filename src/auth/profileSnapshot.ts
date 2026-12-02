import type { UserProfile } from '../types/user'

// In-memory display data for existing group presenters. Never used for authorization.
let snapshot: UserProfile | null = null

export function setProfileSnapshot(profile: UserProfile | null) {
  snapshot = profile
}

export function getProfileSnapshot(userId: string): UserProfile | null {
  return snapshot?.id === userId ? snapshot : null
}

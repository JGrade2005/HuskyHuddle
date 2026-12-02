import type { ProfileEdits, UserProfile } from '../types/user'
import { authenticatedFetch } from './api.ts'

interface ProfileResponse {
  email?: unknown
  displayName?: unknown
  major?: unknown
  graduationYear?: unknown
  error?: { code?: string; message?: string; fields?: Partial<Record<keyof ProfileEdits, string>> }
}

export class ProfileApiError extends Error {
  code: string
  fields: Partial<Record<keyof ProfileEdits, string>>

  constructor(code: string, message: string, fields = {}) {
    super(message)
    this.code = code
    this.fields = fields
  }
}

export function createProfileService(request = authenticatedFetch) {
  async function read(response: Response, userId: string): Promise<UserProfile> {
    let body: ProfileResponse
    try {
      body = await response.json()
      if (!body || typeof body !== 'object') throw new Error()
    } catch {
      throw new ProfileApiError(
        'profile_unavailable',
        'The profile service could not respond. Please try again.',
      )
    }
    if (!response.ok) {
      throw new ProfileApiError(
        body.error?.code ?? 'profile_unavailable',
        body.error?.message ?? 'Could not load your profile.',
        body.error?.fields,
      )
    }
    if (
      typeof body.email !== 'string' ||
      typeof body.displayName !== 'string' ||
      typeof body.major !== 'string' ||
      typeof body.graduationYear !== 'number' ||
      !Number.isInteger(body.graduationYear)
    ) {
      throw new ProfileApiError(
        'profile_unavailable',
        'The profile service returned incomplete details. Please try again.',
      )
    }
    return {
      id: userId,
      email: body.email,
      displayName: body.displayName,
      major: body.major,
      graduationYear: body.graduationYear,
    }
  }
  return {
    async get(userId: string): Promise<UserProfile | null> {
      try {
        return await read(await request('/api/profile', {}, userId), userId)
      } catch (error) {
        if (error instanceof ProfileApiError && error.code === 'profile_missing') return null
        throw error
      }
    },
    async patch(userId: string, edits: Partial<ProfileEdits>): Promise<UserProfile> {
      const response = await request(
        '/api/profile',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(edits),
        },
        userId,
      )
      return read(response, userId)
    },
  }
}

export const profileService = createProfileService()

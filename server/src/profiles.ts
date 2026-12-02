import type { Pool } from 'pg'

export interface ProfileFields {
  displayName: string
  major: string
  graduationYear: number
}

interface ProfileRow {
  display_name: string
  major: string
  graduation_year: number
}

export interface ProfileRepository {
  get: (actorId: string) => Promise<ProfileFields | null>
  patch: (actorId: string, edits: Partial<ProfileFields>) => Promise<ProfileFields>
}

export class ProfileValidationError extends Error {
  fields: Record<string, string>

  constructor(fields: Record<string, string>) {
    super('Some profile fields are invalid.')
    this.fields = fields
  }
}

export function validateProfilePatch(body: unknown, complete = false): Partial<ProfileFields> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ProfileValidationError({ body: 'Send a JSON object with profile fields.' })
  }
  const input = body as Record<string, unknown>
  const fields: Record<string, string> = {}
  const result: Partial<ProfileFields> = {}
  const allowed = ['displayName', 'major', 'graduationYear']
  if (Object.keys(input).some((key) => !allowed.includes(key))) {
    fields.body = 'Only displayName, major, and graduationYear may be changed.'
  }
  if (!Object.keys(input).length) fields.body = 'Provide at least one profile field.'
  for (const [key, limit] of [
    ['displayName', 40],
    ['major', 60],
  ] as const) {
    if (!Object.hasOwn(input, key) && !complete) continue
    const value = input[key]
    if (typeof value !== 'string' || !value.trim() || value.trim().length > limit) {
      fields[key] = `Enter between 1 and ${limit} characters.`
    } else result[key] = value.trim()
  }
  if (Object.hasOwn(input, 'graduationYear') || complete) {
    const value = input.graduationYear
    const year = new Date().getFullYear()
    if (
      typeof value !== 'number' ||
      !Number.isInteger(value) ||
      value < year ||
      value > year + 10
    ) {
      fields.graduationYear = `Choose a whole year from ${year} to ${year + 10}.`
    } else result.graduationYear = value
  }
  if (Object.keys(fields).length) throw new ProfileValidationError(fields)
  return result
}

function fromRow(row: ProfileRow): ProfileFields {
  return { displayName: row.display_name, major: row.major, graduationYear: row.graduation_year }
}

export function createProfileRepository(pool: Pool): ProfileRepository {
  return {
    async get(actorId) {
      const result = await pool.query<ProfileRow>(
        'select display_name, major, graduation_year from public.profiles where id = $1',
        [actorId],
      )
      return result.rows[0] ? fromRow(result.rows[0]) : null
    },
    async patch(actorId, edits) {
      const client = await pool.connect()
      let discardConnection = false
      try {
        await client.query('begin')
        // Serialize partial edits of an existing profile so omitted fields cannot be lost.
        const existing = await client.query<ProfileRow>(
          'select display_name, major, graduation_year from public.profiles where id = $1 for update',
          [actorId],
        )
        const merged = { ...(existing.rows[0] ? fromRow(existing.rows[0]) : {}), ...edits }
        const valid = validateProfilePatch(merged, true) as ProfileFields
        // Only the existing server function writes profiles. Actor comes from verified middleware.
        const saved = await client.query<ProfileRow>(
          'select display_name, major, graduation_year from public.upsert_profile($1::uuid, $2::text, $3::text, $4::integer)',
          [actorId, valid.displayName, valid.major, valid.graduationYear],
        )
        if (!saved.rows[0]) throw new Error('Profile update returned no row.')
        await client.query('commit')
        return fromRow(saved.rows[0])
      } catch (error) {
        try {
          await client.query('rollback')
        } catch {
          discardConnection = true
        }
        throw error
      } finally {
        client.release(discardConnection)
      }
    },
  }
}

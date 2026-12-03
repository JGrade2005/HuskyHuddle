import type { NextFunction, Request, Response } from 'express'
import express from 'express'
import { createTokenVerifier, requireAuth, type TokenVerifier } from './auth.ts'
import { sendError } from './errors.ts'
import {
  type GroupApiError,
  type GroupRepository,
  type GroupResponse,
  GroupValidationError,
  groupErrorResponse,
  parseCreateGroup,
  parseGroupEdits,
  parseGroupFilters,
} from './groups.ts'
import type { LocationRepository } from './locations.ts'
import { type ProfileRepository, ProfileValidationError, validateProfilePatch } from './profiles.ts'

export function createApp(
  options: {
    verifyToken?: TokenVerifier
    clientOrigin?: string
    profiles?: ProfileRepository
    locations?: LocationRepository
    groups?: GroupRepository
  } = {},
) {
  const app = express()
  app.disable('x-powered-by')
  app.use('/api', (req, res, next) => {
    const origin = req.get('origin')
    res.vary('Origin')
    if (origin && origin === options.clientOrigin) {
      res.set('Access-Control-Allow-Origin', origin)
      res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
      res.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS')
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(204)
      return
    }
    next()
  })

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' })
  })

  app.use('/api', requireAuth(options.verifyToken ?? createTokenVerifier()))
  app.use(express.json({ limit: '10kb' }))

  app.get('/api/auth/session', (_req, res) => {
    res.json({ authenticated: true })
  })

  app.get('/api/locations', async (_req, res) => {
    try {
      const locations = options.locations
      if (!locations) throw new Error('Location repository unavailable.')
      const list = await locations.list()
      // Locations rarely change. Private because the response needs a signed-in student.
      res.set('Cache-Control', 'private, max-age=300')
      res.json(list)
    } catch {
      // Never forward database error text, which can include connection details.
      sendError(
        res,
        503,
        'database_unavailable',
        'Campus locations are temporarily unavailable. Please try again.',
      )
    }
  })

  const groupsUnavailable = (res: Response) =>
    sendError(
      res,
      503,
      'database_unavailable',
      'Study groups are temporarily unavailable. Please try again.',
    )

  const sendGroupError = (res: Response, error: GroupApiError) =>
    res.status(error.status).json({
      error: {
        code: error.code,
        message: error.message,
        ...(error.fields ? { fields: error.fields } : {}),
      },
    })

  // Returns the parsed value, or sends a 400 with field errors and returns undefined.
  function parseOr400<T>(res: Response, parse: () => T): T | undefined {
    try {
      return parse()
    } catch (error) {
      if (!(error instanceof GroupValidationError)) throw error
      sendGroupError(res, {
        status: 400,
        code: 'validation_error',
        message: error.message,
        fields: error.fields,
      })
      return undefined
    }
  }

  // Group responses depend on who is asking (membership, roster), so never cache them.
  app.use('/api/groups', (_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (!options.groups) {
      groupsUnavailable(res)
      return
    }
    next()
  })

  app.get('/api/groups', async (req, res) => {
    const filters = parseOr400(res, () => parseGroupFilters(req.query))
    if (!filters) return
    try {
      const groups = options.groups
      if (!groups) throw new Error('Group repository unavailable.')
      const viewerId: string = res.locals.auth.userId
      if (!(await groups.hasProfile(viewerId))) {
        sendError(res, 403, 'profile_required', 'Complete your profile first.')
        return
      }
      res.json(await groups.list(viewerId, filters))
    } catch {
      groupsUnavailable(res)
    }
  })

  app.get('/api/groups/:id', async (req, res) => {
    try {
      const groups = options.groups
      if (!groups) throw new Error('Group repository unavailable.')
      const viewerId: string = res.locals.auth.userId
      if (!(await groups.hasProfile(viewerId))) {
        sendError(res, 403, 'profile_required', 'Complete your profile first.')
        return
      }
      const group = await groups.get(viewerId, req.params.id)
      if (!group) {
        // Same answer for missing and hidden groups, so hidden groups are not confirmed to exist.
        sendError(res, 404, 'not_found', 'This group does not exist.')
        return
      }
      res.json(group)
    } catch {
      groupsUnavailable(res)
    }
  })

  // Shared by all group writes: profile check, then the write, then error mapping.
  async function writeGroup(
    res: Response,
    status: number,
    write: (groups: GroupRepository, viewerId: string) => Promise<GroupResponse | null>,
  ) {
    try {
      const groups = options.groups
      if (!groups) throw new Error('Group repository unavailable.')
      const viewerId: string = res.locals.auth.userId
      if (!(await groups.hasProfile(viewerId))) {
        sendError(res, 403, 'profile_required', 'Complete your profile first.')
        return
      }
      const group = await write(groups, viewerId)
      if (!group) {
        sendError(res, 404, 'not_found', 'This group does not exist.')
        return
      }
      res.status(status).json(group)
    } catch (error) {
      const mapped = groupErrorResponse(error)
      if (mapped) sendGroupError(res, mapped)
      else groupsUnavailable(res)
    }
  }

  app.post('/api/groups', async (req, res) => {
    const input = parseOr400(res, () => parseCreateGroup(req.body))
    if (!input) return
    await writeGroup(res, 201, (groups, viewerId) => groups.create(viewerId, input))
  })

  app.patch('/api/groups/:id', async (req, res) => {
    const edits = parseOr400(res, () => parseGroupEdits(req.body))
    if (!edits) return
    await writeGroup(res, 200, (groups, viewerId) => groups.update(viewerId, req.params.id, edits))
  })

  app.post('/api/groups/:id/cancel', async (req, res) => {
    await writeGroup(res, 200, (groups, viewerId) => groups.cancel(viewerId, req.params.id))
  })

  app.post('/api/groups/:id/join', async (req, res) => {
    await writeGroup(res, 200, (groups, viewerId) => groups.join(viewerId, req.params.id))
  })

  app.post('/api/groups/:id/leave', async (req, res) => {
    await writeGroup(res, 200, (groups, viewerId) => groups.leave(viewerId, req.params.id))
  })

  app.use('/api/profile', (_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (!options.profiles) {
      sendError(
        res,
        503,
        'database_unavailable',
        'Profiles are temporarily unavailable. Please try again.',
      )
      return
    }
    next()
  })

  app.get('/api/profile', async (_req, res) => {
    try {
      const profiles = options.profiles
      if (!profiles) throw new Error('Profile repository unavailable.')
      const profile = await profiles.get(res.locals.auth.userId)
      if (!profile) {
        sendError(res, 404, 'profile_missing', 'Complete your profile to get started.')
        return
      }
      res.json({ ...profile, email: res.locals.auth.email })
    } catch {
      sendError(
        res,
        503,
        'database_unavailable',
        'Profiles are temporarily unavailable. Please try again.',
      )
    }
  })

  app.patch('/api/profile', async (req, res) => {
    try {
      const edits = validateProfilePatch(req.body)
      const profiles = options.profiles
      if (!profiles) throw new Error('Profile repository unavailable.')
      const profile = await profiles.patch(res.locals.auth.userId, edits)
      res.json({ ...profile, email: res.locals.auth.email })
    } catch (error) {
      if (error instanceof ProfileValidationError) {
        res.status(400).json({
          error: { code: 'validation_error', message: error.message, fields: error.fields },
        })
        return
      }
      sendError(res, 503, 'database_unavailable', 'Could not save your profile. Please try again.')
    }
  })

  app.use((_req, res) => sendError(res, 404, 'not_found', 'This route does not exist.'))

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError) {
      sendError(res, 400, 'invalid_json', 'The request body is not valid JSON.')
      return
    }
    if (err && typeof err === 'object' && 'status' in err && err.status === 413) {
      sendError(res, 413, 'payload_too_large', 'The request body is too large.')
      return
    }
    // Do not log request bodies, headers, tokens, or raw upstream errors.
    console.error('Unhandled API error')
    sendError(res, 500, 'internal_error', 'Something went wrong. Please try again.')
  })

  return app
}

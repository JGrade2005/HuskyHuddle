import type { NextFunction, Request, Response } from 'express'
import express from 'express'

// Every error response uses this shape. See docs/planning/API.md.
function sendError(res: Response, status: number, code: string, message: string) {
  res.status(status).json({ error: { code, message } })
}

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '10kb' }))

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' })
  })

  app.use((_req, res) => sendError(res, 404, 'not_found', 'This route does not exist.'))

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError) {
      sendError(res, 400, 'invalid_json', 'The request body is not valid JSON.')
      return
    }
    console.error(err)
    sendError(res, 500, 'internal_error', 'Something went wrong. Please try again.')
  })

  return app
}

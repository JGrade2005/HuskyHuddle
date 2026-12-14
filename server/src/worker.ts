// Cloudflare Workers entry for the Express API. The same Worker serves the React build from dist/,
// and wrangler.jsonc sends only /api/* here. src/index.ts is still the Node entry for local
// development and CI. Setup steps: docs/deployment/CLOUDFLARE.md
import { httpServerHandler } from 'cloudflare:node'
import { env } from 'cloudflare:workers'
import express from 'express'
import { Pool } from 'pg'
import { createApp } from './app.ts'
import { createTokenVerifier } from './auth.ts'
import { createGroupRepository } from './groups.ts'
import { createLocationRepository } from './locations.ts'
import { createProfileRepository } from './profiles.ts'

// Worker vars (wrangler.jsonc) and secrets are available on process.env with nodejs_compat.
const verifyToken = createTokenVerifier(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY)

const worker = express()
worker.disable('x-powered-by')
worker.use((req, res, next) => {
  // Cloudflare's guidance is a new database client per request: Hyperdrive keeps the real
  // connection pool to Supabase and handles TLS, so database.ts and its CA file are not used here.
  const pool = new Pool({ connectionString: env.HYPERDRIVE.connectionString, max: 1 })
  res.on('close', () => {
    void pool.end()
  })
  createApp({
    clientOrigin: process.env.CLIENT_ORIGIN,
    verifyToken,
    profiles: createProfileRepository(pool),
    locations: createLocationRepository(pool),
    groups: createGroupRepository(pool),
  })(req, res, next)
})

// The port is a routing key inside the Worker, not a real network port.
worker.listen(3000)
export default httpServerHandler({ port: 3000 })

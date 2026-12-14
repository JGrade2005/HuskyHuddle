import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import react from '@vitejs/plugin-react'
import express from 'express'
import { Pool } from 'pg'
import { createServer } from 'vite'
import { createApp } from '../../server/src/app.ts'
import { createTokenVerifier } from '../../server/src/auth.ts'
import { createGroupRepository } from '../../server/src/groups.ts'
import { createLocationRepository } from '../../server/src/locations.ts'
import { createProfileRepository } from '../../server/src/profiles.ts'

export async function startGroupTestApp() {
  const databaseUrl = process.env.GROUP_TEST_DATABASE_URL
  assert.ok(databaseUrl, 'A migrated local GROUP_TEST_DATABASE_URL is required.')
  const url = new URL(databaseUrl)
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname), 'Local database required.')
  assert.match(url.pathname, /_(test|review)$/)
  const pool = new Pool({ connectionString: databaseUrl })
  const actors = ['Host', 'Member', 'New student'].map((name) => {
    const id = randomUUID()
    const user = {
      id,
      email: `${id}@uconn.edu`,
      role: 'authenticated',
      aud: 'authenticated',
      email_confirmed_at: new Date().toISOString(),
      user_metadata: {
        displayName: `Browser ${name}`,
        major: 'Computer Science',
        graduationYear: 2028,
      },
      app_metadata: { provider: 'email', providers: ['email'] },
      created_at: new Date().toISOString(),
      identities: [],
    }
    // Synthetic credentials accepted only by the local provider below. Never
    // read real sessions, credentials, server/.env, or a hosted Auth project.
    const payload = Buffer.from(
      JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600 }),
    ).toString('base64url')
    return {
      user,
      password: 'local-browser-test-only',
      accessToken: `eyJhbGciOiJIUzI1NiJ9.${payload}.local-test`,
    }
  })
  let server
  let vite
  try {
    for (const [index, actor] of actors.entries()) {
      await pool.query('insert into auth.users (id,email) values ($1,$2)', [
        actor.user.id,
        actor.user.email,
      ])
      if (index < 2)
        await pool.query('select public.upsert_profile($1,$2,$3,$4)', [
          actor.user.id,
          actor.user.user_metadata.displayName,
          'Computer Science',
          2028,
        ])
    }
    const outer = express()
    outer.use(express.json())
    outer.post('/auth/v1/token', (req, res) => {
      const actor = actors.find(
        (entry) => entry.user.email === req.body.email && entry.password === req.body.password,
      )
      if (!actor)
        return res
          .status(400)
          .json({ code: 'invalid_credentials', msg: 'Invalid test credentials' })
      res.json({
        access_token: actor.accessToken,
        token_type: 'bearer',
        refresh_token: 'local-test-refresh',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: actor.user,
      })
    })
    outer.get('/auth/v1/user', (req, res) => {
      const actor = actors.find(
        (entry) => req.get('authorization') === `Bearer ${entry.accessToken}`,
      )
      if (!actor) return res.status(401).json({ message: 'Invalid test session' })
      res.json(actor.user)
    })
    outer.post('/auth/v1/logout', (_req, res) => res.sendStatus(204))
    server = outer.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const base = `http://127.0.0.1:${server.address().port}`
    const api = createApp({
      verifyToken: createTokenVerifier(base, 'local-test-public-key'),
      profiles: createProfileRepository(pool),
      groups: createGroupRepository(pool),
      locations: createLocationRepository(pool),
    })
    outer.use((req, res, next) => (req.path.startsWith('/api/') ? api(req, res, next) : next()))
    vite = await createServer({
      configFile: false,
      plugins: [react()],
      appType: 'spa',
      server: { middlewareMode: true, hmr: false },
      define: {
        'import.meta.env.VITE_GROUPS_SOURCE': JSON.stringify('api'),
        'import.meta.env.VITE_API_BASE_URL': JSON.stringify(''),
        'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(base),
        'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify('local-test-public-key'),
      },
    })
    outer.use(vite.middlewares)
    return { base, actors, close }
  } catch (error) {
    await close()
    throw error
  }
  async function close() {
    await vite?.close()
    if (server) {
      server.closeAllConnections()
      await new Promise((resolve) => server.close(resolve))
    }
    await pool.query('delete from auth.users where id = any($1::uuid[])', [
      actors.map((actor) => actor.user.id),
    ])
    await pool.end()
  }
}

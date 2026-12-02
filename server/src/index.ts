import { createApp } from './app.ts'
import { createTokenVerifier } from './auth.ts'
import { loadConfig } from './config.ts'
import { createDatabasePool } from './database.ts'
import { createGroupRepository } from './groups.ts'
import { createLocationRepository } from './locations.ts'
import { createProfileRepository } from './profiles.ts'

const config = loadConfig()
const pool = createDatabasePool(config.databaseUrl, config.databaseCaFile)

createApp({
  clientOrigin: config.clientOrigin,
  verifyToken: createTokenVerifier(config.supabaseUrl, config.supabasePublicKey),
  profiles: pool ? createProfileRepository(pool) : undefined,
  locations: pool ? createLocationRepository(pool) : undefined,
  groups: pool ? createGroupRepository(pool) : undefined,
}).listen(config.port, () => {
  console.log(`Husky Huddle API listening on http://localhost:${config.port}`)
})

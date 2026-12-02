import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { rootCertificates } from 'node:tls'
import { fileURLToPath } from 'node:url'
import { Pool, type PoolConfig } from 'pg'

export function databaseOptions(databaseUrl: string, caFile?: string): PoolConfig {
  let url: URL
  try {
    url = new URL(databaseUrl)
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error()
  } catch {
    // URL parser errors can include credentials. Never propagate them.
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.')
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  const serverDirectory = fileURLToPath(new URL('../', import.meta.url))
  const certificatePath = caFile
    ? resolve(serverDirectory, caFile)
    : resolve(serverDirectory, 'certs/prod-ca-2021.crt')
  const certificate = existsSync(certificatePath)
    ? readFileSync(certificatePath, 'utf8')
    : undefined
  if (caFile && !certificate) throw new Error('DATABASE_SSL_CA_FILE could not be read.')
  // URL SSL options would override pg's verified TLS object. Configure TLS here only.
  for (const key of ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'uselibpqcompat']) {
    url.searchParams.delete(key)
  }
  return {
    connectionString: url.toString(),
    ssl: local
      ? false
      : {
          rejectUnauthorized: true,
          ca: certificate ? [...rootCertificates, certificate] : undefined,
        },
    max: 5,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000,
    query_timeout: 10000,
    statement_timeout: 10000,
  }
}

export function createDatabasePool(databaseUrl?: string, caFile?: string): Pool | undefined {
  if (!databaseUrl) return undefined
  const pool = new Pool(databaseOptions(databaseUrl, caFile))
  pool.on('error', () => console.error('Idle database connection failed.'))
  return pool
}

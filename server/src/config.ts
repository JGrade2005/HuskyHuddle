export interface ServerConfig {
  port: number
  clientOrigin: string
  supabaseUrl?: string
  supabasePublicKey?: string
  databaseUrl?: string
  databaseCaFile?: string
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const port = Number(env.PORT ?? 3000)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be a whole number between 1 and 65535, got "${env.PORT}".`)
  }
  return {
    port,
    clientOrigin: env.CLIENT_ORIGIN ?? 'http://localhost:5173',
    supabaseUrl: env.SUPABASE_URL?.trim() || undefined,
    supabasePublicKey: env.SUPABASE_ANON_KEY?.trim() || undefined,
    databaseUrl: env.DATABASE_URL?.trim() || undefined,
    databaseCaFile: env.DATABASE_SSL_CA_FILE?.trim() || undefined,
  }
}

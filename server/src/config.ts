export interface ServerConfig {
  port: number
  clientOrigin: string
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const port = Number(env.PORT ?? 3000)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be a whole number between 1 and 65535, got "${env.PORT}".`)
  }
  return {
    port,
    clientOrigin: env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  }
}

// Types for the two Cloudflare runtime modules that src/worker.ts uses, so `npm run typecheck:server`
// passes without pulling the full Workers runtime types into the Node server build.

declare module 'cloudflare:node' {
  import type { Server } from 'node:http'
  export function httpServerHandler(options: { port: number } | Server): {
    fetch(request: Request): Promise<Response>
  }
}

declare module 'cloudflare:workers' {
  export const env: {
    // Hyperdrive binding from wrangler.jsonc.
    HYPERDRIVE: { connectionString: string }
  }
}

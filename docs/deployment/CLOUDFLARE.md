# Hosting on Cloudflare Workers

**Branch:** `feature/cloudflare-api` (from `dev`)  
**Status:** Code and Hyperdrive in place. The dashboard and Supabase steps below are still to do.

## How it fits together

One Worker, `husky-huddle`, serves the whole site:

| Request | Handled by |
|---|---|
| `/api/*` | The Express API, through `server/src/worker.ts` |
| Everything else | The React build in `dist/`. Unknown paths get `index.html`. |

- Express runs unchanged on Workers through Cloudflare's `httpServerHandler`, with the `nodejs_compat` flag.
- The database connection goes through **Hyperdrive**, which pools connections to Supabase and handles TLS. The Worker creates a small `pg` pool per request, as Cloudflare recommends. `server/src/database.ts` and its CA file are only used by the Node server.
- The site and the API share one origin, so no CORS settings or `VITE_API_BASE_URL` are needed.
- `server/src/index.ts` is still the Node entry, so `npm run dev:server`, the tests, and CI are unchanged.

## Configuration

`wrangler.jsonc` holds the public values: the Supabase project URL and its publishable (`sb_publishable_`) key. The publishable key ships in the frontend bundle anyway. Never put a `sb_secret_` key, a database password, or `DATABASE_URL` in this file. Secrets go in Worker secrets (`npx wrangler secret put NAME`) or in a local `.dev.vars` file, which git ignores.

## Remaining setup

### 1. Create the Hyperdrive connection (done 2026-12-02)

`husky-huddle-db` (id in `wrangler.jsonc`) connects through Supabase's **Session pooler**, with caching disabled. To recreate it:

1. In Supabase, open **Connect → Connection String** and choose **Session pooler**. The direct connection (`db.<ref>.supabase.co`) is IPv6 only, and Hyperdrive fails on it with "DNS lookup failed".
2. Sign in to Cloudflare: `npx wrangler login`
3. Create the connection with separate options, so the password needs no URL encoding. A leading space keeps the command out of shell history:
   ` npx wrangler hyperdrive create husky-huddle-db --origin-host=aws-0-us-east-2.pooler.supabase.com --origin-port=5432 --database=postgres --origin-user=postgres.gpuoriwruxtmkzsdvczw --origin-password='PASSWORD' --caching-disabled`
4. Put the printed id in `wrangler.jsonc`. The password stays in Cloudflare.

Keep caching disabled: Hyperdrive does not clear cached reads after writes, so profile edits and group joins would look stale for up to a minute. If the database password changes, update the connection with `npx wrangler hyperdrive update <id> --origin-password='NEW_PASSWORD'`.

### 2. Update the Worker's build settings

In the Cloudflare dashboard, open the `husky-huddle` Worker:

- **Settings → Build:** production branch `feature/cloudflare-api` (or `dev` once merged), build command `npm run build`, deploy command `npx wrangler deploy`.
- **Settings → Build → Variables and secrets** (used while the frontend builds):
  - `VITE_SUPABASE_URL` = `https://gpuoriwruxtmkzsdvczw.supabase.co` (the project URL, not the dashboard URL)
  - `VITE_SUPABASE_ANON_KEY` = the publishable key from `wrangler.jsonc`

`VITE_GROUPS_SOURCE=api` comes from `.env.production`, so it needs no dashboard setting. If it is set in the dashboard, that value wins. It is read while the frontend builds, so `vars` in `wrangler.jsonc` cannot set it.

### 3. Update Supabase Auth

Under **Authentication → URL Configuration**, add the Worker address (`https://husky-huddle.<subdomain>.workers.dev`) as the Site URL and as a redirect URL, so confirmation emails link back to the hosted site.

### 4. Check it

- Locally: `npm run db:start`, then `npm run preview:worker`. Wrangler uses `localConnectionString` (the local Supabase database on port 55322) instead of Hyperdrive. This checks the Worker and its routes. Test sign-in on the hosted Worker instead: a production frontend build only accepts the hosted Supabase project, while the local preview's API reads the local database.
- Hosted: push the branch, wait for the build, then open `/api/health` on the Worker address. It should return `{"status":"ok"}`. Then sign in and check that campus locations load.
- Groups and campus locations come from the shared database. Before deploying the API that saves floors and pins, apply migration `20261203180000_group_floor_pins.sql`: without its columns, every group request fails. The currently deployed API keeps working after it is applied.

## Notes

- `compatibility_date` must not be newer than the runtime in the pinned Wrangler version (4.170.0). Raise both together.
- The earlier demo branch, `feature/cloudflare-demo-hosting`, served a browser-only demo from `main`. This branch replaces it for the real app.

Sources: [Express on Workers](https://developers.cloudflare.com/workers/tutorials/deploy-an-express-app/), [Hyperdrive with node-postgres](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-drivers-and-libraries/node-postgres/), [Hyperdrive with Supabase](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-database-providers/supabase/), [SPA routing with a Worker](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/).

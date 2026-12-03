# Hosting on Cloudflare Workers

**Branch:** `feature/cloudflare-api` (from `dev`)  
**Status:** Shared group integration is locally validated. Production database, Auth, build settings,
and the live two-account smoke test still need an administrator's verification.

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

`VITE_GROUPS_SOURCE=api` comes from `.env.production`. Production code also forces the API source,
so a stale `local` build variable cannot silently restore browser-only groups. Local fixtures
remain available in development. `VITE_*` values are read while the frontend builds, so runtime
`vars` in `wrangler.jsonc` cannot set them.

### 3. Update Supabase Auth

Under **Authentication → URL Configuration**, verify `https://huskyhuddlect.com` is the Site URL
and allow the app's callback URLs, including `https://huskyhuddlect.com/?auth_callback=1` and
`https://huskyhuddlect.com/?auth_callback=recovery`. Retain required preview URLs explicitly.

Commit `51dca17` removed application checks of `email_confirmed_at`; local Auth also disables
signup confirmation. The API still verifies tokens with Supabase and checks the exact UConn
domain. Those checks alone do not prove ownership of the email address. This integration preserves
that behavior. Before calling the service verified-student-only, the team and Auth administrator
must confirm how hosted signup and email changes establish ownership. No hosted setting was
read or changed during local validation.

### 4. Check it

- Locally: `npm run db:start`, then `npm run preview:worker`. Wrangler uses `localConnectionString` (the local Supabase database on port 55322) instead of Hyperdrive. This checks the Worker and its routes. Test sign-in on the hosted Worker instead: a production frontend build only accepts the hosted Supabase project, while the local preview's API reads the local database.
- Hosted: push the branch, wait for the build, then open `/api/health` on the Worker address. It should return `{"status":"ok"}`. Then sign in and check that campus locations load.
- Groups and campus locations come from the shared database. Before deploying the API that saves floors and pins, apply migration `20261203180000_group_floor_pins.sql`: without its columns, every group request fails. The currently deployed API keeps working after it is applied.

### Production release order (administrator actions, not run by local tests)

1. Review the diff and passing CI on `feature/cloudflare-api`; commit/push only after approval.
   A push may trigger Cloudflare's existing deployment automation, so coordinate the next step first.
2. Back up the production database and inspect migration history. Apply only missing repository
   migrations in timestamp order, before deploying the new API. Do not reset the database or load
   `supabase/seed.sql` into production. The floor-pin migration requires `btree_gist`, adds table
   exclusion locking, and **backfills existing groups to free tables while replacing their spot
   descriptions**. Review that data conversion against existing meetings before applying it.
   It is not a schema-only migration; no production migration was applied during this task.
3. From a trusted administrator environment, run `npm run db:check` with the production database
   connection supplied privately. It is read-only and checks migration history, group columns,
   function existence/execution grants, table privileges, and RLS metadata without printing records
   or connection credentials. `sharedGroupsReady: true` is a preflight, not a substitute for live writes.
4. Verify the Worker's Hyperdrive binding targets that database, the server role has the intended
   table/function privileges and RLS access, and Hyperdrive caching is disabled. Preserve browser-role
   restrictions. The Worker Auth URL and frontend Auth URL must identify the same Supabase project.
5. In Cloudflare, select the approved branch (`feature/cloudflare-api` for this release), build with
   `npm ci && npm run build`, and deploy with `npx wrangler deploy`. Verify the public Supabase build
   variables and custom-domain binding for `huskyhuddlect.com`. Do not put database secrets in Vite
   variables. A fresh frontend build is required; changing Worker runtime variables does not rebuild it.
6. Confirm `/api/health` responds, then use two real accounts to create, discover, join, leave,
   edit, and cancel a future group. Check reloads, a second device, map/list/indoor-pin capacity,
   duplicate/full cases and profile setup. Check Auth callbacks and password recovery separately.
   Health and anonymous 401 responses do not verify database connectivity.

### Repeatable local validation

Use an **empty disposable local PostgreSQL database** whose name ends in `_test` or `_review`.
Supply its URL as `GROUP_TEST_DATABASE_URL`; the preparation command refuses other hosts/names
and refuses to reset an existing app schema. It never reads `server/.env`. For example, start a
local PostgreSQL 17 container on an available loopback port, create `husky_huddle_groups_test`, then:

```text
npm ci
npm run db:prepare-group-tests
npm run test:groups:integration
npx playwright install chromium
npm run test:browser
```

Also set `DATABASE_URL` to that same disposable URL when running
`node --test --test-concurrency=1 tests/*.test.mjs`, so the existing database tests run too.
Do not use a hosted connection for these tests. On Windows, `PLAYWRIGHT_CHANNEL=msedge` can use
installed Edge instead of downloading Chromium.

The browser suite launches the real React pages and Express repositories against the migrated
database. A local-only Auth stand-in supplies synthetic sessions, and external browser requests
are blocked. It checks desktop/mobile workflows, profile return navigation, map/indoor capacity,
cross-session persistence and organizer operations. Real Supabase email delivery and hosted
permissions remain live release checks. CI runs these suites against its own PostgreSQL service.

## Notes

- `compatibility_date` must not be newer than the runtime in the pinned Wrangler version (4.170.0). Raise both together.
- The earlier demo branch, `feature/cloudflare-demo-hosting`, served a browser-only demo from `main`. This branch replaces it for the real app.

Sources: [Express on Workers](https://developers.cloudflare.com/workers/tutorials/deploy-an-express-app/), [Hyperdrive with node-postgres](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-drivers-and-libraries/node-postgres/), [Hyperdrive with Supabase](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-database-providers/supabase/), [SPA routing with a Worker](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/).

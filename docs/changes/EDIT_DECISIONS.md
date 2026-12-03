# Edit Decisions

Records code edits that affect files owned by other team members, and why they were made. Add a new dated section for each change set.

## 2026-11-16: Repository scaffold, linting, and formatting

**Branch:** `feature/architecture-scaffold`  
**Trello card:** Draft the architecture and initialize the repository  
**Status:** Applied on the branch, awaiting team review

### Summary

- Fixed the lockfile so `npm ci` works on Linux and in CI.
- Added an Express backend workspace in `server/`.
- Added Biome for linting and formatting, with environment templates and a Node version file.
- Applied Biome's lint fixes and formatting to the existing frontend in `src/`.

No feature behavior changed. `npm run build`, the server type check, and `npm run check` all pass.

### 1. Lockfile fix

**Changed:** `package-lock.json`

`npm ci` failed on Linux because the lockfile was missing `@emnapi/core` and `@emnapi/runtime`, which Vite's bundler needs on that platform. The lockfile was likely generated on Windows. Running `npm install` added only those entries. The README setup step and CI depend on `npm ci`, so this was required.

### 2. Backend workspace

**Added:** `server/` (`package.json`, `tsconfig.json`, `.env.example`, `src/index.ts`, `src/app.ts`, `src/config.ts`)  
**Changed:** root `package.json` (`workspaces`, new scripts), `vite.config.ts` (dev proxy)

- Follows `docs/planning/TECH_STACK_DECISIONS.md`: Node.js, Express, TypeScript.
- **npm workspace:** the frontend stays at the repository root so no existing `src/` files moved. One `npm ci` installs both parts with a single lockfile.
- **No build step:** Node 24 runs TypeScript files directly by removing type annotations. `tsc --noEmit` still type-checks. Consequence: the server must use only syntax that can be removed, such as no `enum` (enforced by `erasableSyntaxOnly`).
- **Initial routes:** `GET /api/health` returns `{ "status": "ok" }`. Unknown routes and invalid JSON return the shared error shape `{ "error": { "code", "message" } }`.
- **Dev proxy:** Vite forwards `/api` to `http://localhost:3000`, so the frontend needs no CORS setup in development.

New scripts:

| Script | Purpose |
|---|---|
| `npm run dev:server` | Start the API with auto-restart |
| `npm run typecheck:server` | Type-check the API |
| `npm run check` | Lint, format check, and import order (Biome) |
| `npm run format` | Apply Biome fixes and formatting |

### 3. Environment templates and Node version

**Added:** `.env.example`, `server/.env.example`, `.nvmrc`

- Templates contain placeholders only. Real values go in `.env.local` and `server/.env`, which `.gitignore` already excludes.
- Supabase variables are listed but not used yet.
- The service role key is only in the server template, because it bypasses database security rules. Every `VITE_` variable is visible in the browser.
- `.nvmrc` pins Node 24 to match `engines` in `package.json`. Run `nvm use` in the project folder.

### 4. Biome instead of ESLint and Prettier

**Added:** `biome.json`, `@biomejs/biome` (exact version 2.6.8)

ESLint needs `typescript-eslint` to understand TypeScript. That package supports TypeScript up to 6.0, and this project uses TypeScript 7, which has no JavaScript API for linters to use. Biome does not depend on the TypeScript package and handles linting, formatting, and import sorting in one tool.

Configuration choices:

- **Matches the existing code style:** 2 spaces, single quotes, no semicolons, trailing commas, 100 character lines.
- **Markdown excluded:** Biome does not reformat documentation, including `TODO.md` and teammates' docs.
- **`resources/` and `agenticLibrary/` excluded:** not source code.
- **Rule turned off: `a11y/useSemanticElements`.** It asks to replace `<div role="group">` and `<div role="region">` with `<fieldset>` and `<section>`. The current markup is valid and accessible. Switching to `<fieldset>` adds browser default borders and padding, which would change the layout.

### 5. Lint fixes in existing frontend code

**Missing `type="button"` (13 buttons):** `App.tsx` (3), `CampusMap.tsx` (2), `GroupCard.tsx` (3), `HomePage.tsx` (4), `LoginPage.tsx` (1).  
A `<button>` without a type defaults to `submit` and would submit any form it ends up inside. None of these buttons are inside a form today, so behavior is unchanged.

**Brand link changed to a button:** `App.tsx`, `global.css`  
The header "Husky Huddle" was `<a href="#main" onClick=...>`, which screen readers announce as a link but which acts as a button by switching to the Discover page. It is now `<button type="button">`. CSS resets for padding, border, background, and text alignment keep it looking the same.

- **Behavior difference:** the old link also jumped to `#main`. The button only switches pages, and the existing page-change effect scrolls to the top.
- **For the owner:** confirm the header looks and behaves as intended.

**Left as warnings (3):** `noDescendingSpecificity` in `demo.css` line 121 and `global.css` lines 59 and 62. A less specific CSS selector appears after a more specific one for the same elements. These do not fail CI. Whoever owns the styles should review them.

### 6. Formatting and import order

**Changed:** all 15 TypeScript and CSS files in `src/`, plus `vite.config.ts`

- Biome reformatted long single-line JSX and CSS rules (76 lines were over 100 characters) and sorted `import` statements alphabetically.
- These are whitespace and ordering changes only. This accounts for most of the roughly 2,300-line diff.
- **Merge impact:** teammates with open branches that edit `src/` may see conflicts. To resolve, merge or rebase onto this branch, keep their own changes, then run `npm run format` to reapply formatting.

### Open questions for the team

- Is reformatting all of `src/` in one change acceptable, or should it wait until open branches are merged?
- Brand element: keep it as a button, or return to a link without the click handler?
- Should the three CSS specificity warnings be fixed, or the rule turned off?
- Should CI enforce `npm run check`? Once enabled, unformatted code will fail CI.

## 2026-11-16: Continuous integration

**Branch:** `feature/ci-workflow`  
**Trello card:** Draft the architecture and initialize the repository  
**Status:** Applied on the branch, awaiting team review

### Summary

**Added:** `.github/workflows/ci.yml`

GitHub Actions now checks every push and pull request to `dev` and `main`. No application code changed.

### Steps

1. Install with `npm ci` on Node 24 (read from `.nvmrc`). This catches lockfile problems like the one fixed above.
2. Lint, format, and import order with `npx biome ci .`. Warnings, such as the three CSS specificity warnings, do not fail the run.
3. Type-check and build the frontend with `npm run build`.
4. Type-check the server with `npm run typecheck:server`.
5. Smoke test: start the API and confirm `GET /api/health` returns `{"status":"ok"}` within 10 seconds.

### Decisions

- **CI enforces formatting.** This answers the open question above: unformatted code fails CI. Run `npm run format` before pushing.
- **Read-only permissions:** the workflow can read the repository but not change it.
- **Cancel outdated runs:** a new push to the same branch cancels the older run.
- **10 minute timeout:** a stuck run cannot use unlimited CI minutes.
- **Action versions:** `actions/checkout@v7` and `actions/setup-node@v7`, the latest major versions at the time of writing.

### Not covered

- **Requiring CI to pass before merging** is a repository setting (branch protection), not a file. A repository admin can enable it under Settings, Branches after the first successful run.
- **No automated tests yet.** Add a test step when the team adds tests.
- **No deployment.** Hosting is still being decided in `docs/planning/TECH_STACK_DECISIONS.md`.

## 2026-11-16: CI merge rule (team rule instead of branch protection)

**Branch:** `feature/ci-workflow`  
**Status:** Applied, merge into `dev` through a follow-up pull request

### Problem

CI reports a pass or fail check, but GitHub only blocks merging on a failing check when branch protection or a ruleset requires it. On GitHub Free, those settings are only enforced on public repositories. This repository is private and owned by a free personal account, so required checks are not available.

### Options considered

1. **Free GitHub Pro through the GitHub Student Developer Pack.** Enables branch protection on private repositories. The repository owner must apply, since protection depends on the owner's plan.
2. **Make the repository public.** Branch protection then works for free. Requires checking course policy and that no private material, such as real environment values or restricted floor plans, is committed.
3. **Team rule without enforcement.** CI still runs and shows results, and the team agrees not to merge failing pull requests.

### Decision

**Option 3.** It costs nothing and does not wait on approvals or policy checks.

The rule: **never merge a pull request into `main` while its CI check is failing.** Avoid merging failing pull requests into `dev` too. If one is merged, fix `dev` before it goes into `main`.

The middle-ground setup was considered as the target once enforcement is available: require a pull request and a passing `check` on `main` only, and keep `dev` flexible.

### Where it is recorded

- `README.md`, "Working together": the rule and the commands to run before opening a pull request (`npm run format`, `npm run check`, `npm run build`). The file keeps its existing UTF-16 encoding.
- `agenticLibrary/AGENTS.md`, new "Verification and Merging" section: the same rule for AI assistants, which must not merge or recommend merging a failing pull request into `main`.

### Follow-up

- The repository owner may apply for the Student Developer Pack. If approved, add a branch protection rule for `main` (Settings, Branches): require a pull request and the `check` status, then update this record.

### Process note

The README and AGENTS.md commit was pushed after the CI pull request had already been merged, so it stayed on `feature/ci-workflow` and did not reach `dev`. A merged pull request does not pick up later pushes. It needs a second pull request into `dev`. Push all commits before merging, or start a new branch for follow-up changes.

## 2026-11-19: Run group tests in CI

**Branch:** `phase1/align-with-phase2`  
**Changed:** `.github/workflows/ci.yml`

### Why

Phase 2 added 24 tests in `tests/group-discovery-membership.test.mjs`, run with `npm run test:groups`. CI did not run them, so a pull request could break membership, capacity, or privacy rules and still show a passing check.

### Change

- New CI step **Group tests** runs `npm run test:groups` after the server type check and before the smoke test.
- The tests use Node 24's built-in test runner, so no dependency was added.
- This replaces the "No automated tests yet" note in the continuous integration section above.

### Note for test authors

When new test files are added, either add them to the `test:groups` script or add a general `test` script (for example `node --test tests/`) and switch CI to it.

## 2026-11-19: Demo design port: themes, map time bar, floor plans, site icon

*Moved from `feature/cloudflare-demo-hosting`. Rebuilt on `dev`'s frontend on 2026-12-02, see "Demo UI rebuilt on the current frontend".*

**Branch:** `feature/cloudflare-demo-hosting`  
**Changed:** `index.html`, `src/App.tsx`, `src/main.tsx`, `src/routing/routes.ts`, `src/components/CampusMap.tsx`, `src/components/CreateGroupForm.tsx`, `src/components/groups/DiscoveryGroupCard.tsx`, `src/components/groups/GroupLocation.tsx`, `src/components/layout/AppShell.tsx`, `src/pages/DiscoverGroupsPage.tsx`, `src/pages/GroupDetailsPage.tsx`, `src/pages/GroupEditorPage.tsx`, `src/pages/StudentProfilePage.tsx`, `src/services/groupDiscovery.ts`, `src/services/localGroupStore.ts`, `src/services/studyGroups.ts`, `src/types/groupDiscovery.ts`, `src/types/studyGroup.ts`, and the four loaded stylesheets (Xin Sun's files)  
**Removed:** `src/components/groups/GroupTimeline.tsx` and its `.hh-timeline` styles (replaced by the map time bar)  
**Added:** `public/` site icons, `src/theme/theme.ts`, `src/components/ui/ThemePicker.tsx`, `src/components/groups/MapTimeBar.tsx`, `src/hooks/useTimeBar.ts`, `src/pages/FloorPlanPage.tsx`, `src/services/floorPlans.ts`, `src/services/floorPlanData.ts`, `src/styles/themes.css`, `src/styles/floorplans.css`  
**Status:** Applied on the branch, awaiting team review

### Why

The hosted demo had no site icon, and the React app was missing parts of the approved design canvas: the style variants, the map's day and time bar, and the indoor floor plans for Homer Babbidge Library and the Student Union.

### Change

- **Site icon.** The pixel husky head as an SVG icon, a 32 px PNG, and an Apple touch icon, linked from `index.html`.
- **Themes.** Classic (default), Warm, Dark, Ultralight, and a new Pastel. The loaded stylesheets now use colour, border, and shadow variables (`--hh-*` in `application.css`) instead of literal colours, so each theme in `themes.css` only overrides variables. Marker colours stay fixed, so the marker tests are unchanged. The picker is on My profile and in the account menu. The choice is a per-browser preference in `localStorage` (`husky-huddle-theme`), applied by a short script in `index.html` before the page paints. All text colours pass WCAG AA in every theme. Map tiles get a CSS filter per theme so OpenStreetMap matches the blue and white look; the traced campus artwork from the canvas is not used, because it is copied from UConn's map.
- **Map time bar.** On the campus map, the day chips (with group counts) and the old schedule preview are replaced by the canvas time bar: a 7:00 AM to 11:45 PM slider in 15-minute steps, a now line, a cursor, and "Back to now". The map shows groups meeting at the chosen time or starting within two hours; the list shows the whole day. `CampusMap` now keeps a group on the map until it ends (it used to drop it at start time), and "soon" only applies before the start. The map page hides the date filter, since the bar picks the day. Because groups still expire at their start time (MVP rule), a group that has started is not listed at the current time; moving the bar forward shows groups running later.
- **Floor plans** at `#/indoor` for the Library (7 levels) and the Student Union (4 floors), ported from `resources/ui-demo/source/Library.dc.html`. The page has a building switch, the time bar, floor buttons with counts, pins, the selected group card, and a list of groups with no pin. Clicking the plan drops a draft pin. Stairs, stacks, staff areas, classrooms, and open-to-below space are blocked, and Student Union pins must be in a lounge, lobby, the Food Court, or a meeting room. "Set details" opens Create Group with the building, floor, spot, pin, and time filled in. Keyboard users get a link to create a group on that floor and describe the spot in words. The map sheet has "Open floor plans" for these two buildings, and group cards and the details page link to the plan.
- **Group fields.** Optional `roomSpot` (any building, up to 80 characters), plus `floor`, `pinX`, and `pinY` (percent of the plan) for buildings with a floor plan. `validateGroupInput` checks the floor and the pin against the plan, `createGroup` copies them, and stored groups are type-checked. Like the building and time, they stay fixed after creation, so `updateGroup` is unchanged.
- **Sample groups** now run tomorrow and the day after at different times (UConn time), with five indoor samples pinned on the plans, so the time bar has something to show.

### Verification

- `npm run check` (three existing warnings), `npm run build`, `npm run typecheck:server`, `npm run test:groups` (24 tests) pass.
- 48 browser checks on `npm run build:demo` through `wrangler dev`: the icon link, the time bar and its markers at several times, the map-to-floor-plan link, the plans for both buildings, blocked and allowed pins, the prefilled form, creating a pinned group and finding it on the plan, and all five themes.
- Screenshots at 1280 px and 390 px in Classic, Dark, Warm, and Pastel.

### For the planning docs

`SCHEMA.md` and `API.md` already list the optional `room_spot`. If the team keeps floor pins, they need `floor`, `pin_x`, and `pin_y` too, with the same rules: only for buildings with a floor plan, and fixed after creation.

## 2026-11-19: Settings page with map style and theme

*Moved from `feature/cloudflare-demo-hosting`. Rebuilt on `dev`'s frontend on 2026-12-02, see "Demo UI rebuilt on the current frontend".*

**Branch:** `feature/cloudflare-demo-hosting`  
**Changed:** `src/App.tsx`, `src/main.tsx`, `src/routing/routes.ts`, `src/components/CampusMap.tsx`, `src/components/layout/AppShell.tsx`, `src/pages/StudentProfilePage.tsx` (Xin Sun's files), `src/components/ui/ThemePicker.tsx`, `src/styles/application.css`, `src/styles/themes.css`, `index.html`, `docs/design/MAP.md`  
**Moved:** `src/theme/theme.ts` to `src/settings/preferences.ts`  
**Added:** `src/pages/SettingsPage.tsx`, `src/services/pixelMap.ts`, `src/services/pixelMapData.ts` (generated), `src/services/pixelMapProjection.ts`, `scripts/build-pixel-map.mjs`  
**Status:** Applied on the branch, awaiting team review

### Why

The team wanted the campus map in the canvas's pixel style as an option next to OpenStreetMap, and one place for display settings instead of a theme picker on the profile page and in the account menu.

### Change

- **Settings page** at `#/settings`, linked from the account menu (replacing the theme buttons there) and from My profile (replacing the theme section). It has the theme picker and a campus map choice with a small preview of each style. Both settings are per browser, in `localStorage`.
- **Pixel campus map**, the default map style. It is generated from OpenStreetMap data, not traced from UConn's campus map, following `docs/design/MAP.md`. Buildings, water, and lawns are 4 px cells with the canvas's drop shadow; roads and paths are lines. It is an inline SVG on a flat Leaflet map, so markers, stacking, keyboard use, the map sheet, and the time bar work the same as on the street map. Colours come from theme variables (`--hh-map-building`, `--hh-water`, `--hh-green`). It loads as a separate 55 KB (gzipped) file only when a map is on screen. Lakes and the six study locations are labelled.
- **OpenStreetMap** stays available as the other style, unchanged.
- `CampusMap` builds a new Leaflet map when the style changes, and the marker and pan effects follow it. If the pixel map file fails to load, the existing "could not load" notice appears and points to Settings.

### Verification

- `npm run check` (three existing warnings), `npm run build`, `npm run typecheck:server`, `npm run test:groups` (24 tests) pass.
- 58 browser checks on the demo build, including: pixel map by default with labels and OSM attribution, the Settings page, all five themes, switching to OpenStreetMap tiles and back, the Home mini-map following the setting, and no theme picker left on the profile page or in the account menu.
- Screenshots of the pixel map in Classic, Dark, and Pastel at 1280 px and 390 px.

## 2026-11-19: Floor plan markers and the spot picker

*Moved from `feature/cloudflare-demo-hosting`. Rebuilt on `dev`'s frontend on 2026-12-02, see "Demo UI rebuilt on the current frontend".*

**Branch:** `feature/cloudflare-demo-hosting`  
**Changed:** `src/components/CreateGroupForm.tsx`, `src/services/localGroupStore.ts` (Xin Sun's files), `src/pages/FloorPlanPage.tsx`, `src/components/groups/MapTimeBar.tsx`, `src/services/floorPlans.ts`, `src/styles/floorplans.css`  
**Added:** `src/components/floorplans/FloorPlanDrawing.tsx` (plan drawing and pins, moved out of the floor plan page), `src/components/floorplans/FloorSpotPicker.tsx`  
**Status:** Applied on the branch, awaiting team review

### Why

The floor plans showed no markers. Pins only appeared for groups meeting at the chosen time or starting within two hours, the page opened on "now", and every sample group was tomorrow or later. Sample copies saved before samples had pins also had no spot, because loading samples again skipped them. Organizers could only place a pin by going to the floor plan page first.

### Change

- **Floor plan pins show the whole day.** The plan shows every group left on the chosen day: solid pins for groups meeting at the chosen time, dashed pins with a start time for later ones. Floor counts and the building switch count the same groups.
- **The plan opens where the groups are.** If nothing is left on the chosen day, the page moves to the next day with groups and to a floor that has pins. In the demo, a building with no pins offers "Load sample groups" on the page.
- **Older sample copies get their spots.** "Load sample groups" now copies the sample's floor, pin, and spot onto saved copies of the same sample that have none. Only sample organizers' groups are changed, and the 24 group tests still pass.
- **Spot picker in Create Group.** For the Library and the Student Union, the form shows the floor plan. Organizers click a spot, or choose a study space from a list (which also works from the keyboard). Blocked areas are refused with the reason. The spot description fills in from the pin and can be edited. The form opens on the building's main floor.
- **New groups in those buildings need a spot.** The form requires one. The store still treats the pin as optional, so older groups stay valid and editable, and the tests that create Student Union groups without a pin still pass. A real backend should decide whether to require it.
- `checkPin` now names multi-part Student Union rooms (for example the Food Court), and "Mtg" reads as "Small meeting room" in text.

### Verification

- `npm run check` (three existing warnings), `npm run build`, `npm run typecheck:server`, `npm run test:groups` (24 tests) pass.
- 75 browser checks on the demo build, including: old-style samples regain their pins without duplicates, both floor plans open with pins, the Plaza count includes the 9:15 PM group, the form refuses a group without a spot, the study space list and a click both place the pin, a click on stairs is refused, and the new group appears on the plan with its YOU tag.

## 2026-12-01: Campus locations from the API (Task 3, PR 1)

**Branch:** `feature/group-endpoints`  
**Trello card:** Task 3, "Group endpoints" (Locations Endpoint)  
**Status:** In progress on the branch, not yet pushed or reviewed

### Why

The frontend hard-coded six buildings in `STUDY_LOCATIONS` and `LOCATION_COORDINATES`. The database supports two, Homer Babbidge Library and the Student Union (decided 2026-12-01 in `docs/design/LOCATIONS.md`). Once groups go through the API, choosing any of the other four would fail. The location list now comes from one place, `GET /api/locations`.

### The `VITE_GROUPS_SOURCE` switch

Groups still live in browser storage until the group endpoints land (Task 3 PR 4, plus join and leave from Task 4). Saved demo groups use buildings the database does not have, so switching every screen to two buildings now would break local demo data.

- `VITE_GROUPS_SOURCE=local` (default): the built-in six-building list, exactly as before.
- `VITE_GROUPS_SOURCE=api`: locations from `GET /api/locations`.
- Groups move behind the same switch in PR 4. The team then changes the default to `api`.

**Nothing changes for anyone who does not set the switch.**

### Edits to teammates' files

All four files were written by Xin Sun. My earlier commits only touched `CampusMap` and `CreateGroupForm` for Biome formatting and `type="button"` fixes. The changes below only replace where the location list comes from; layout, styling, and other behavior are unchanged.

| File | Change |
|---|---|
| `src/components/groups/GroupLocation.tsx` | Coordinates come from `useLocations()` instead of `LOCATION_COORDINATES`. A building missing from the current list shows its name without a map link instead of crashing. The `location` prop type widened from `StudyLocation` to `string`. |
| `src/components/CampusMap.tsx` | Map pins and the location buttons come from `useLocations()`. Panning to the selected building uses the loaded coordinates. Adds a loading hint and an error notice with Retry. |
| `src/components/CreateGroupForm.tsx` | The building dropdown and its validation use `useLocations()`. A new group defaults to the first listed building. While locations load, the dropdown shows "Loading locations…" and submit is disabled. On an error, a notice with Retry appears and submit stays disabled. When editing, the group's own building stays valid even if it is not in the list, because the building cannot change after creation. |
| `src/pages/DiscoverGroupsPage.tsx` | Both location filter dropdowns use `useLocations()`. |

### Left unchanged on purpose

- `src/services/groupDiscovery.ts`: the browser-local group store keeps the full built-in list until PR 4.
- `src/services/studyGroups.ts` and `src/pages/HomePage.tsx`: the earlier prototype, no longer mounted by the app.
- `locationLabel()`: still shows "Susan V. Herbst Hall (formerly Oak Hall)".
- `STUDY_LOCATIONS` and `LOCATION_COORDINATES` stay exported for the local store and the old prototype.

### Coordination

Member C's Cloudflare UI port also edits `DiscoverGroupsPage`, `CreateGroupForm`, and the map. As of the 2026-12-01 23:18 fetch, none of that work was on GitHub, and Member C said they were done. This change went ahead first. If their UI work is pushed later, whoever merges second resolves the overlap. The location changes above are small and limited to where the list comes from, so a rebase should be straightforward.

### Verification

- `npm run check`, `npm run build`, `npm run typecheck:server`, every `npm run test:*` suite, and `npm run db:test` pass.
- Browser check of both `local` and `api` modes is listed in the PR checklist before opening the pull request.

## 2026-12-01: Allow the local Supabase stack in development sign-in

**Branch:** `feature/group-endpoints`  
**Changed:** `src/auth/supabaseClient.ts` (Xin Sun), `tests/authentication.test.mjs` (Xin Sun), `.env.example`

### Problem

`getSupabaseClient()` only accepted `https://<ref>.supabase.co`, the shared hosted project. With the local Supabase stack that `README.md` documents for development (`npm run db:start`, `http://127.0.0.1:55321`), the browser stopped with "VITE_SUPABASE_URL must point to the shared hosted Supabase project."

Pointing sign-in at the hosted project while the API uses the local database does not work either. Hosted account ids do not exist in the local `auth.users` table, so profile saves fail on the `profiles` foreign key. It would also mean developing against production accounts.

### Change

- New `isAllowedSupabaseUrl(url, development)`:
  - `https://<ref>.supabase.co` is always allowed.
  - `http://127.0.0.1:<port>` or `http://localhost:<port>` is allowed **only in development** (`import.meta.env.DEV`, which is true for `npm run dev` and false for every production build).
  - Anything else is rejected, including other hosts, paths, and plain `http` for `supabase.co`.
- The development error message now mentions both accepted forms.
- `.env.example` explains the local option and that the frontend, server, and database must use the same stack.
- One new test in `tests/authentication.test.mjs` covers allowed and rejected URLs in both modes.

**Production behavior is unchanged:** production builds still require the hosted project.

### For Xin to confirm

The original rule may have been intentional. If the team prefers everyone to develop against the hosted project, the server's `DATABASE_URL` and `SUPABASE_URL` must point there too, and the local stack in `README.md` would no longer be the development setup. One of the two should be documented as the standard.

## 2026-12-02: Express API on Cloudflare Workers

**Branch:** `feature/cloudflare-api` (from `dev`)  
**Changed:** `package.json` (Wrangler 4.170.0 dev dependency, `preview:worker` script), `package-lock.json`, `.gitignore` (`.wrangler/`, `.dev.vars*`), `agenticLibrary/AGENTS.md`  
**Added:** `server/src/worker.ts`, `server/src/cloudflare.d.ts`, `wrangler.jsonc`, `docs/deployment/CLOUDFLARE.md`  
**Status:** Applied on the branch, awaiting team review

### Why

The assignment needs the app hosted on Cloudflare with the Express API connected.

### Change

- **One Worker serves the site and the API.** `wrangler.jsonc` sends `/api/*` to Express and serves `dist/` for everything else.
- **Express is unchanged.** `server/src/worker.ts` builds the same `createApp` and hands it to Cloudflare's `httpServerHandler`. `server/src/index.ts` stays the Node entry, so local development, tests, and CI do not change.
- **Database through Hyperdrive.** The Worker creates a one-connection `pg` pool per request from the Hyperdrive binding, as Cloudflare recommends, and closes it when the response ends. Hyperdrive pools connections and handles TLS to Supabase, so `database.ts` and the CA file are not used on Workers.
- **Config.** Only public values are in `wrangler.jsonc`: the Supabase project URL and the publishable key. `CLIENT_ORIGIN` is not needed because the site and API share one origin. The Hyperdrive id is a placeholder until the connection is created (see `docs/deployment/CLOUDFLARE.md`). Local `wrangler dev` uses the local Supabase database on port 55322, from `supabase/config.jsonc`.
- **`AGENTS.md`** gains a Hosting section (two entry points, Hyperdrive in Worker code, no secrets in `wrangler.jsonc`, the Wrangler dry run, the compatibility date rule) and the team's commit message style: one line, no AI attribution trailers.

### Verification

- `npm run typecheck:server`, `npm run build`, `npm run check` (three existing warnings; the only errors are in an untracked local `.claude-flow/` folder), `npm run test:groups`, `test:auth`, `test:profiles`, `test:database` pass.
- `wrangler deploy --dry-run` bundles the Worker (about 490 KB gzipped).
- `wrangler dev`: `/api/health` returns 200, `/api/locations` without a token returns 401, and app routes return `index.html`.
- Not yet tested: queries through Hyperdrive and real Supabase tokens, which need the Hyperdrive connection.

## 2026-12-02: Demo UI rebuilt on the current frontend

**Branch:** `feature/cloudflare-api` (from `dev`)  
**Changed:** `index.html`, `src/App.tsx`, `src/main.tsx`, `src/routing/routes.ts`, `src/components/CampusMap.tsx`, `src/components/CreateGroupForm.tsx`, `src/components/groups/DiscoveryGroupCard.tsx`, `src/components/groups/GroupLocation.tsx`, `src/components/layout/AppShell.tsx`, `src/pages/DiscoverGroupsPage.tsx`, `src/pages/GroupDetailsPage.tsx`, `src/pages/GroupEditorPage.tsx`, `src/pages/StudentProfilePage.tsx`, `src/services/groupDiscovery.ts`, `src/services/localGroupStore.ts`, `src/types/groupDiscovery.ts`, `src/types/studyGroup.ts`, the four loaded stylesheets (Xin Sun's files), `src/services/demoFixtures.ts` (Paul's file), `docs/design/MAP.md`  
**Removed:** `src/components/groups/GroupTimeline.tsx` (replaced by the map time bar)  
**Added:** site icons in `public/`, `src/settings/preferences.ts`, `src/pages/SettingsPage.tsx`, `src/components/ui/ThemePicker.tsx`, `src/components/groups/MapTimeBar.tsx`, `src/hooks/useTimeBar.ts`, `src/pages/FloorPlanPage.tsx`, `src/components/floorplans/`, `src/services/floorPlans.ts`, `src/services/floorPlanData.ts`, `src/services/pixelMap.ts`, `src/services/pixelMapData.ts`, `src/services/pixelMapProjection.ts`, `scripts/build-pixel-map.mjs`, `src/styles/themes.css`, `src/styles/floorplans.css`  
**Status:** Applied on the branch, awaiting team review

### Why

The design work on `feature/cloudflare-demo-hosting` was built on `main` from Nov 19, before the frontend moved to Supabase sign-in and API locations. Merging that branch conflicts in 13 files, so the UI parts were applied to this branch instead. The branch's browser-only demo sign-in and dev login were left out, because `dev` now uses Supabase Auth.

### Change

- **Brought over unchanged:** the site icon, five themes (Classic, Warm, Dark, Ultralight, Pastel) with colour variables in the loaded stylesheets, the Settings page (theme and map style), the pixel campus map generated from OpenStreetMap data, the map time bar, the Library and Student Union floor plans at `#/indoor`, and the Create Group spot picker. Reasoning for each is in the three 2026-11-19 sections above, moved from that branch.
- **Adapted to `dev`:**
  - The map places markers from `useLocations()` coordinates, so it works with the built-in list and with `GET /api/locations`. On the pixel map, building labels follow the same list.
  - The create form keeps `dev`'s location list and loading states, and adds the spot picker for buildings with a floor plan.
  - Sample groups come from `demoFixtures.ts`. Five of its Library and Student Union samples now have a floor, spot, and pin. `studyGroups.ts` is unchanged.
  - The floor plan page's "Load sample groups" button uses `import.meta.env.DEV`, like the rest of `dev`.
  - The new `.hh-sample-accounts` box uses the theme border width.

### Known gap: floor and pin on the backend

`floor`, `pinX`, and `pinY` (plus the existing `roomSpot`) work in the browser-stored groups. `POST /api/groups` rejects unknown fields, so before Task 3 PR 4 moves groups to the API, the backend needs `floor_code`, `pin_x`, and `pin_y` columns on `study_groups`, a level list for the two buildings, and the same pin checks as `src/services/floorPlans.ts`. Until then the API path would need to drop those fields or fail.

### Verification

- `npm run check` (three existing warnings), `npm run build`, `npm run typecheck:server`, and every test script pass: groups 24, auth 34, profiles 14, database 5, locations 12, group API 24 (database tests skipped without `DATABASE_URL`).
- 22 browser checks on the Vite dev server, with the real Express app and a local stand-in for Supabase Auth: sign-in, sample groups, pixel map with labels and OSM credit, time bar, map-to-floor-plan link, pins on both plans, the spot picker (required spot, list, refused click on stairs), the created group's pin on the plan, Settings links, the Dark theme, and switching to OpenStreetMap tiles.

## 2026-12-02: Groups from the API behind `VITE_GROUPS_SOURCE` (Task 3, PR 4)

**Branch:** `feature/groups-frontend-api`  
**Status:** In progress on the branch, not yet pushed or reviewed

### Why

The group endpoints from Task 3 PRs 1 to 3 (`GET /api/groups`, `GET /api/groups/:id`, `POST /api/groups`, `PATCH /api/groups/:id`, `POST /api/groups/:id/cancel`) are merged. The frontend still read and wrote groups in browser storage, so students could not see each other's groups.

### Change

- **New `src/services/groupApi.ts`** (my file): an API client with the same methods and `GroupView` results as the existing `groupService`. It converts location names and ids, the UConn date filter, and API errors (to `GroupError` with form fields).
- **`VITE_GROUPS_SOURCE`** now covers groups as well as locations:
  - `local` (default): unchanged browser-local groups and demo data.
  - `api`: groups come from the Express API and the database.

**Nothing changes for anyone who does not set the switch.**

### Edits to teammates' files

Both files were written by Xin Sun. Paul Tran's redesign also touched `groupDiscovery.ts` (sample data), and my PR 1 changed the location dropdowns in `DiscoverGroupsPage.tsx`.

| File | Change |
|---|---|
| `src/services/groupDiscovery.ts` | The existing object is renamed `localGroupService` (contents unchanged). `groupService` is now `createGroupApiService()` when `VITE_GROUPS_SOURCE=api`, otherwise `localGroupService`. It is typed as `typeof localGroupService`, so TypeScript checks that both versions have the same methods and results. Pages and hooks keep importing `groupService` unchanged. |
| `src/pages/DiscoverGroupsPage.tsx` | "Load sample groups" is shown only in development **and** local mode. In API mode sample data comes from `supabase/seed.sql` (`npm run db:reset`). |

### Join and leave (Task 4)

The endpoints were added on 2026-12-03 on `feature/cloudflare-api`. They return the updated group, so the client works unchanged.

### Not changed

- Pages, components, `useGroupResults` (including the 30-second refresh), and the local store.
- The browser-local store still has floor, pin, course name, and topic data the API did not return (room spot, floor, and pin were connected on 2026-12-03); the UI already treats those as optional.

## 2026-12-03: Zoomable floor plans and table placement

**Branch:** `feature/cloudflare-api`  
**Changed:** `src/components/floorplans/FloorPlanDrawing.tsx`, `src/components/floorplans/FloorSpotPicker.tsx`, `src/pages/FloorPlanPage.tsx`, `src/services/floorPlans.ts`, `src/styles/floorplans.css`, `src/services/planTableData.ts` (Paul Tran's table data), `docs/design/MAP.md`  
**Added:** `src/components/floorplans/PlanViewport.tsx`  
**Status:** Applied on the branch, awaiting team review

### Why

- **Lobby outlines out of place:** Paul's change made the Student Union floor 1 lobbies `label` areas, which `unionSvg` draws in an SVG group with the class `hh-svg-label`. The room name spans already used that class for `position: absolute` and `transform: translate(-50%, -50%)`. On an SVG group the transform moves the shape by half the plan, so both lobby outlines landed over the Floor select.
- **Small and squeezed plans:** the plans scaled to the page width, so on phones the Student Union plan was about 120 px tall, with tables a few pixels wide and room names cut off.
- **Tables shut in:** groups meet only at tables, so a table in a room with no way in would invite groups to a spot nobody can reach.

### Change

- **Room name class:** room names are `hh-plan-label`. `hh-svg-label` now only means the SVG group for `label` areas.
- **`PlanViewport`** wraps the plan on the page and in the picker. It sizes and positions the plan in pixels from a zoom level and the plan point at the window's centre, so the plan never stretches and cannot be dragged off screen. Everything inside still uses percentages of the plan, so `placePin`, `checkPin`, the server checks, and saved pins are unchanged.
  - The zoom buttons sit under the plan, because Library tables fill every corner where floating buttons would go.
  - A drag of more than 5 px cancels the click that follows, so panning never drops a pin. Touch scrolling of the page still works until the plan is zoomed in.
  - Ctrl or Cmd with the wheel zooms; a plain wheel scrolls the page, as decided for the campus map in `MAP.md`.
- **`FloorPlan.maxZoom`** in `floorPlans.ts`: 4 for the Library, 6 for the Student Union.
- **Draft details** on the floor plan page moved from a callout beside the pin to a bar under the plan. With zoom, the window clips its contents, and the callout could be cut off. Escape still removes the draft.
- **Table 4-1 removed** from `planTableData.ts`, following the file's own rule (delete the line, never reuse the number). A one-off check found it was the only table that failed either rule: wholly inside one study space, and reachable from a walkway that joins stairs or elevators. The check was not added to the repository, because `AGENTS.md` asks for tests only on request.

### Verification

- `npm run check`, `npm run build`, `npm run typecheck:server`, and the test scripts.
- Browser checks on the Vite dev server with a local stand-in for Supabase Auth, at 1280 px and 390 px: nothing drawn outside the Union floor 1 plan; zoom buttons, `+` and `0` keys, Ctrl + wheel, and a plain wheel that leaves the zoom alone; dragging moves the plan and drops no pin; clicking a table while zoomed pins it in the picker and opens the draft bar on the page; no sideways page scroll on a phone.

## 2026-12-03: Open seating areas

**Branch:** `feature/cloudflare-api`  
**Changed:** `src/services/floorPlans.ts`, `src/services/floorPlanData.ts`, `src/services/planTableData.ts` (Paul Tran's table data), `src/services/localGroupStore.ts`, `server/src/groups.ts`, `src/components/floorplans/FloorSpotPicker.tsx`, `src/components/CreateGroupForm.tsx`, `src/pages/FloorPlanPage.tsx`, `src/styles/floorplans.css`, `docs/design/MAP.md`  
**Status:** Applied on the branch, awaiting team review

### Why

Placing a table for every seat in the Student Union food court and Bookworms Cafe is not practical, and students sit anywhere there. A table-only rule also made the food court, one of the busiest study spots, unusable.

### Change

- **Area kind `open`:** `checkPin` accepts it and marks the result `open`. `placePin` keeps an open seating pin where it was put, with no table. Tables whose middle falls in open seating are skipped, the same way as tables in blocked areas.
- **Data:** the three Food Court rectangles on Union floor 1 and "Bookworms Cafe · 24-hour study" on Library Plaza are `open`. Library tables P-1 to P-10 were in the cafe; their lines are removed and the numbers stay unused.
- **Holding tables:** an open seating pin has no table, so the `study_groups_table_free` exclusion constraint, which only covers rows with a `table_code`, does not apply. `takenTables` and `findFreeTable` are unchanged. `withTables` in the local store treats a group in open seating as placed, so it is not moved to a table.
- **Server:** `parsePin` returns `tableCode: null` for open seating instead of rejecting the pin.
- **Spot picker:** `openSpots` gives each open area one list entry, the open point nearest the middle of all its parts. The entry stays selected for any pin in that area.
- **Messages:** on floors with open seating, a refused pin says "Pick a table or a spot in open seating."

### Verification

- `npm run check`, `npm run build`, `npm run typecheck:server`, and the test scripts.
- `parseCreateGroup` called directly: food court and cafe pins pass with no table, a food court restroom and a Library level 1 stair and restroom block are refused, and booth P-15 and Library table 1-11 still return their tables.
- Browser checks with a local stand-in for Supabase Auth, at 1280 px and 390 px: clicking the food court opens "New group here" for "Floor 1, Food Court"; its restrooms are refused; two groups are created in the food court for the same hour, one from the plan and one from the list; the cafe accepts a pin, the booth still gives Table P-15, and no other tables are drawn in the cafe; no sideways scroll on a phone.

## 2026-12-03: Booked meeting rooms and room names that fit

**Branch:** `feature/cloudflare-api`  
**Changed:** `src/services/floorPlans.ts`, `src/services/floorPlanData.ts`, `src/services/planTableData.ts` (Paul Tran's table data), `src/pages/FloorPlanPage.tsx`, `src/styles/floorplans.css`, `src/components/floorplans/fitLabel.ts` (new), `src/components/floorplans/PlanViewport.tsx`, `src/components/floorplans/FloorPlanDrawing.tsx`, `docs/design/MAP.md`  
**Status:** Applied on the branch, awaiting team review

### Why

- The Student Union floor 3 meeting rooms have a booking screen at every door and are on the Student Union's reservation form. Pinning a group there sends people to a room that may be booked by someone else.
- On a phone the plan is about 350 px wide, so room names were squeezed into one letter per line or ran past the room's walls.
- On a phone the Create Group floor plan was wider than the screen and the page scrolled sideways.

### Change

- **Area kind `bookable`:** blocked like staff areas, with its own reason ("a meeting room that has to be booked ahead"), a room fill with a dotted muted edge, and a legend line. The three floor 3 meeting room shapes use it.
- **Data:** Union tables 3-1 to 3-12 were in those rooms; floor 3's list in `planTableData.ts` is now empty, with a note that the numbers stay unused.
- **Label fitting (`fitLabel.ts`):** measures each word once with a canvas in the plan's label font, then finds the largest size from 6 px up to the label's normal size (9, 10.5, or 12 px) at which the words wrap at spaces into the room's width and height. No fit at 6 px gives `display: none`. Vertical names swap width and height.
- **Plan size:** `PlanViewport` passes the drawn plan's size in pixels, which already changes with zoom and window size, through `PlanSizeContext`. It also clears the measured widths and measures again once `document.fonts.ready` resolves, because widths measured with the fallback font are wrong.
- **Drawing:** Union names get the fitted size as an inline style. Library names are wrapped in an inner span so the size accounts for the area's border and padding.
- **Spot picker width:** `.hh-plan` has an aspect ratio and, on phones, `min-height: 260px`. Together they give the plan a minimum width of about 770 px for the wide Union plan. The floor plan page avoids this with `min-width: 0` on its card. `.hh-spot-picker` now uses `grid-template-columns: minmax(0, 1fr)` for the same effect.

### Verification

- `npx biome ci`, `npm run build`, `npm run typecheck:server`, and the test scripts.
- Browser checks with a local stand-in for Supabase Auth at 390 px on every Union floor and Library level, and at 1440 px on Union floors 1 to 4 and Library levels 1, 2, P, and B: every shown name lies inside its room and is not clipped. Zooming Union floor 1 in twice shows 13 names instead of 6, all still inside their rooms. A click in a floor 3 meeting room is refused with the booking message, the legend lists "Meeting room (book ahead)", and floor 3 is disabled in Create Group as "(no tables)". The Create Group page is 390 px wide on a 390 px phone.

## 2026-12-03: Husky Pixel display font

**Branch:** `feature/cloudflare-api`  
**Changed:** `src/styles/application.css`, `.gitignore`, `src/assets/fonts/husky-pixel.woff2` (new), `src/assets/fonts/OFL.txt` (new), `scripts/build-husky-pixel-font.py` (new)  
**Status:** Applied on the branch, awaiting team review

### Why

- Pixelify Sans draws its 5 like its S, its B like its 8, its Z like its 2, and its 7 with the same hooked top as its 1. Library level B read as 8 in the level list.
- The earlier fix took the digits 1 to 9 from Handjet, a different pixel font. It was taller and thinner than Pixelify Sans, so numbers looked pasted in.

### Change

- **One font:** Pixelify Sans with the 5, 7, B and Z redrawn, renamed Husky Pixel. Pixelify Sans has no reserved font name under its SIL Open Font License, so a modified copy may be shipped; it keeps the original copyright with a note added, and `OFL.txt` sits next to it.
- **How the glyphs are drawn:** every Pixelify Sans glyph is a union of pixel squares that overlap slightly, and its single weight axis moves each square's edges to fixed bolder positions. The script draws the new glyphs from rows of `#` and `.`, traces the outline once, and writes it at weight 400 with its weight 700 offsets, keeping each glyph's width and width change. Before changing anything it redraws the font's own 0 and 7 from pixels and stops unless they match the font exactly at both weights.
- **CSS:** `@font-face` for Husky Pixel (weights 400 to 700, `font-display: swap`) loads the WOFF2 through Vite, which adds a hash to the file name. `--hh-display` is now `"Husky Pixel", "Inter", system-ui, sans-serif`. The Google Fonts import only asks for Inter.
- **`.gitignore`:** ignores `.venv/` and `__pycache__/`, since the script's setup steps make a `.venv`.

### Verification

- `npx biome ci`, `npm run build`, `npm run typecheck:server`.
- The script was run twice on the same Pixelify Sans file and gave the same WOFF2 both times. Glyph widths and outer bounds match the originals at weights 400, 550, and 700.
- `npm run build` emits `assets/husky-pixel-<hash>.woff2` and the built CSS points to it; the file is served as `font/woff2`.
- Browser check at 390 px with a local stand-in for Supabase Auth: Husky Pixel loads, the level list uses it, no Handjet or Pixelify Sans files are requested, and level B reads as B.

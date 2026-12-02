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

### Known gap: join and leave (Task 4)

Join and leave call `POST /api/groups/:id/join` and `/leave` from `API.md`. Those endpoints are Task 4 and were not on any branch as of 2026-12-02 00:19. Until they exist, the server's route-missing 404 is shown as "This action is not available on the shared server yet." When Task 4 adds the endpoints following `API.md` (returning the updated group), they work without frontend changes.

### Not changed

- Pages, components, `useGroupResults` (including the 30-second refresh), and the local store.
- The browser-local store still has room spot, course name, and topic data the API does not return; the UI already treats those as optional.

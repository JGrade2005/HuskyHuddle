# Project Log

Meaningful code and project updates, newest first. Detailed reasoning for edits to shared files is in `docs/changes/EDIT_DECISIONS.md`.

## 2026-12-03: One pixel font, with a redrawn 5, 7, B and Z

**By:** JGrade (with Claude Code), branch `feature/cloudflare-api`

- **Why:** mixing Handjet's digits into Pixelify Sans made the numbers taller and thinner than the letters around them. Pixelify Sans also has look-alike pairs: its 5 matches its S, its B matches its 8 (so Library "Level B" read as "Level 8"), its Z matches its 2, and its 7 has the same hooked top as its 1.
- **Change:** the display font is now Husky Pixel, a copy of Pixelify Sans with only the 5, 7, B and Z redrawn on the font's own pixel grid. The 5 has a flat top and straight left side, the 7 a flat top with no hook, the B a straight left side like the D, and the Z a diagonal. Every other character, including 0, is unchanged. Bold and the weights between still work, because each new glyph thickens the same way the originals do.
- **Self-hosted:** `src/assets/fonts/husky-pixel.woff2` (23 kB) with its license, `OFL.txt` (SIL Open Font License, as for Pixelify Sans). Google Fonts now only serves Inter; Handjet and Pixelify Sans are no longer loaded.
- **Rebuilding:** `scripts/build-husky-pixel-font.py` makes the font from the Pixelify Sans file, with the new characters drawn as rows of `#` and `.`. It needs Python with `fonttools` and `brotli`; the steps are at the top of the script. The same source always gives the same file.
- **Not changed:** the 0 still matches the O. A dot or slash inside made it look like an 8 at badge size, and the app never shows an O where a digit could be.

## 2026-12-03: Floor 3 meeting rooms blocked, and room names that fit on phones

**By:** JGrade (with Claude Code), branch `feature/cloudflare-api`

- **Meeting rooms:** the Student Union floor 3 meeting rooms (SU 3xx) are a new blocked area kind, `bookable`, drawn like a room with a dotted edge and listed in the legend as "Meeting room (book ahead)". A video of the corridor shows a booking screen at every door, and the Student Union lists these rooms on its reservation form, so a group cannot count on walking in. A pin there is refused with "That is a meeting room that has to be booked ahead."
- **Tables removed:** Union tables 3-1 to 3-12 were in those rooms. Their lines are gone from `planTableData.ts` and the numbers stay unused. Floor 3 now has no tables, so Create Group shows it as "(no tables)". Pins are only checked when a group is created, so a group already in one of those rooms keeps its pin until it ends.
- **Room names on phones:** names used to wrap one letter per line or run out of small rooms. Each name now gets the largest size, up to its normal size, at which it fits inside its room, wrapping only at spaces. A name that does not fit even at 6 px is hidden until the plan is zoomed in, and names grow back as the plan is zoomed. Sizes are measured with the plan's font and worked out again when the plan is resized or the font loads (`src/components/floorplans/fitLabel.ts`).
- **Create Group on phones:** the floor plan under the spot picker was 776 px wide on a 390 px phone and made the whole page scroll sideways. The picker now keeps it to the width of the form.

## 2026-12-03: Open seating in the Student Union food court and Bookworms Cafe

**By:** JGrade (with Claude Code), branch `feature/cloudflare-api`

- **Why:** mapping every table and bench by hand is too much work, and some spaces are full of seating. There a group should be able to meet anywhere.
- **New area kind `open`** (open seating) in `floorPlanData.ts`, drawn green, with the legend line "Open seating: meet anywhere". A pin can go anywhere in it and stays where it was put. Everywhere else pins still snap to a table.
- **No table is held** in open seating, so several groups can meet there at the same time. The pin is saved with `table_code` null, which the database already allowed, and the one group per table rule only covers groups with a table. No migration.
- **Open now:**
  - Student Union floor 1 Food Court, all three parts. Its restrooms and stair block stay blocked.
  - Library Plaza "Bookworms Cafe · 24-hour study". The booth there stays table P-15, and the small Cafe counter stays blocked.
- **Tables removed:** Library P-1 to P-10 were in Bookworms Cafe. Their lines are gone from `planTableData.ts` and the numbers stay unused. A group already at one keeps its pin, which is now in open seating. The Food Court had no tables.
- **Create Group:** on floors with open seating the list is "Table or open seating" and starts with the area, such as "Food Court: anywhere (open seating)", which pins the middle of it. A floor with open seating and no tables can be chosen.
- **Server:** `parsePin` in `server/src/groups.ts` accepts open seating pins and saves them with no table.
- **Meeting rooms:** the Student Union floor 3 meeting rooms were blocked the same day; see the entry above.

## 2026-12-03: Clearer digits in the pixel font

**By:** JGrade (with Claude Code), branch `feature/cloudflare-api`

- **Why:** in Pixelify Sans, the display font for times, dates, counts, floor codes, and pin tags, the 5 reads as an S and the 4 and 7 are hard to make out. "Sat, Dec 5" looked like "Dec S".
- **Change:** `--hh-display` in `src/styles/application.css` now starts with Handjet, loaded from Google Fonts with only the digits 1 to 9 (`text=123456789`, served with `unicode-range: U+31-39`). The browser takes 1 to 9 from Handjet and everything else, including 0, from Pixelify Sans. Handjet's own 0 has a dot inside and looks like an 8 at badge size.
- **Effect:** every place that uses `var(--hh-display)` gets the clearer digits; letters keep the pixel look. The extra download is a few kilobytes.
- **Replaced the same day** by Husky Pixel, one font with redrawn characters; see the entry above.

## 2026-12-03: Zoomable floor plans, and a Student Union floor 1 fix

**By:** JGrade (with Claude Code), branch `feature/cloudflare-api`

- **Fixed:** on Student Union floor 1, the outlines of the South and North Lobbies were drawn over the Floor select in Create Group. Room name labels used the class `hh-svg-label`, which is also the SVG class for `label` areas such as the lobbies, so the label CSS moved those shapes. Room names are now `hh-plan-label`.
- **Floor plans are a fixed map** (`src/components/floorplans/PlanViewport.tsx`), on the floor plan page and in the Create Group spot picker. Zoom with the buttons under the plan, a pinch, Ctrl or Cmd with the scroll wheel, or `+`, `-`, and `0`. Drag or use the arrow keys to move. A plain scroll still scrolls the page, and a drag never drops a pin.
  - Zooming makes the plan bigger, so walls, rooms, and tables grow while labels and pins keep their size. Clipped room names become readable.
  - Maximum zoom is set per building in `floorPlans.ts` (`maxZoom`): 4 times for the Library, 6 for the wide Student Union plan.
  - On phones the plan sits in a window at least 260 px tall, like the campus map.
  - On the floor plan page, the "New group here" details are now a bar under the plan instead of a box beside the pin, so zooming or a pin near the edge cannot hide them.
- **Tables behind blocked areas:** every table was checked on every floor. Each must lie wholly inside one study space, and that space must open onto a walkway that reaches stairs or elevators. Only Student Union table 4-1 failed: it was in the small meeting room inside Room 32, shut in by Room 32 and the open area below. Its line is removed from `planTableData.ts`, and the number stays unused. There are now 93 tables, 19 of them in the Union.
- **Not changed:** the migration's one-time table list still includes 4-1. It is only used if the Student Union's other tables are all taken when the migration runs. A group already at 4-1 keeps its pin and table.
- **Cosmetic, not fixed:** some floors have small walkway strips closed in by blocked areas, such as between the 24-hour quiet study and the restroom on Library Plaza, and the north corridor on Union floor 2. Groups cannot be placed there, because walkways have no tables.

## 2026-12-03: Sign-up without email confirmation

**By:** Paul Tran, branch `feature/cloudflare-api`

- **Sign-up signs students in right away.** The Verify page, resend, and confirmation checks are removed. The form and the API still require `@uconn.edu`.
- **Why:** UConn's mail filter removed emails from the project's Gmail sender. The repo had no SMTP code; those settings are only in the Supabase dashboard.
- **Trade-off for team review:** anyone can register a UConn address they do not own, so the MVP's "verified" rule is not met.
- **Dashboard:** turn Confirm email off in Supabase when this deploys. Password reset still needs email and will not reach students.
- Auth tests for the removed behavior were removed or changed.

## 2026-12-03: Placeholder tables on the floor plans

**By:** Paul Tran, branch `feature/cloudflare-api`

- **Tables** have fixed positions and numbers in `src/services/planTableData.ts`. They are placeholders, because the public maps show no furniture. Rooms and booths too small to draw one count as a single table. Never renumber or reuse a number.
- **Picking a table:** click one on the plan or choose it from the Create Group list. The pin moves to the table and its name fills in the spot description.
- **Shared floors, pins, and tables:** migration `20261203180000_group_floor_pins.sql` adds the columns. The API checks pins with the same code as the frontend, and shared groups now show on the floor plans.
- **Groups meet only at tables**, in study areas, lounges, group and meeting rooms, and booths. Walkways, open floor, the Union lobbies, and the Food Court are refused by the form, the API, and browser storage. Library Level A has no tables. There are 94 tables: 74 in the Library, 20 in the Union.
- **Existing groups get a free table** from the migration, which replaces their old spot text. The migration stops without changes if a building runs out of tables. Saved browser groups are placed when loaded.
- **One group per table at a time:** enforced by a database constraint (`409 table_taken`) and in browser storage. Taken tables are disabled in the form.
- **`TODO.md`** now matches the code: backend, persistence, and sign-in items are ticked, and the remaining launch steps are listed.
- **Status:** tested locally only. Not committed, pushed, or applied to production.
- **Apply the migration to production before deploying.** Without it, every group request fails. The deployed API keeps working once it is applied.
- **Fixed:** the filled-in spot description now follows the pin, and Student Union floor 2 includes the area under meeting room 17.

## 2026-12-03: Join and leave endpoints, and profile setup before groups

**By:** Paul Tran, branch `feature/cloudflare-api`

- **`POST /api/groups/:id/join`** and **`/leave`** call `join_study_group` and `leave_study_group`, then return the updated group. Repeating either is safe.
- **New students finish their profile first.** Group pages send a student with no saved profile to the prefilled Edit Profile page, then back to the page they wanted. Profile and Settings stay reachable.
- **Shared groups are connected:** merged `dev` for the group client (PR #33), and `.env.production` sets `VITE_GROUPS_SOURCE=api` for production builds. Development still defaults to `local`.
- **Spot descriptions** now save and load through the API.

## 2026-12-02: Demo UI rebuilt on the current frontend

**By:** JGrade, branch `feature/cloudflare-api`

- The site icon, five themes, the Settings page, the pixel campus map, the map time bar, the Library and Student Union floor plans (`#/indoor`), and the Create Group spot picker now run on `dev`'s frontend, with Supabase sign-in and `useLocations()`.
- Five sample groups in `demoFixtures.ts` have floor pins.
- **Backend follow-up:** floor and pin fields exist only in browser-stored groups. The group API needs matching columns and checks before Task 3 PR 4. Details in `docs/changes/EDIT_DECISIONS.md`.

## 2026-12-02: Express API on Cloudflare Workers

**By:** JGrade, branch `feature/cloudflare-api`

- One Cloudflare Worker now serves the React build and the Express API (`/api/*`). Express runs unchanged through Cloudflare's `httpServerHandler`.
- The database connects through Hyperdrive. The connection, dashboard build settings, and Supabase redirect URLs are still to set up: `docs/deployment/CLOUDFLARE.md`.
- `npm run preview:worker` runs the Worker locally against the local Supabase database (port 55322).
- `AGENTS.md` has a new Hosting section and the commit message rule: one short line, no AI attribution trailers.

## 2026-12-02: Frontend uses the group API (Task 3, PR 4)

**By:** zhaoh-li, branch `feature/groups-frontend-api`

- **`src/services/groupApi.ts`**: an API client with the same methods and `GroupView` results as `groupService`. It converts location names and ids, turns the UConn date filter into `from` and `to` (daylight saving safe), and maps API errors to `GroupError` with form field names.
- **`VITE_GROUPS_SOURCE=api`** now switches groups as well as locations: Discover, the map, My groups, group details, and create, edit, and cancel all use the Express API and the shared database. The default `local` mode is unchanged.
- **Pages and hooks did not change.** Only `groupDiscovery.ts` picks the implementation, and "Load sample groups" is hidden in API mode (sample data comes from `supabase/seed.sql`). Edits to Xin's files are recorded in `docs/changes/EDIT_DECISIONS.md`.
- **Join and leave (Task 4):** the client calls `POST /api/groups/:id/join` and `/leave` from `API.md`. Until Task 4 adds them, API mode shows "This action is not available on the shared server yet."
- **Tests:** 12 client tests in `tests/group-api-client.test.mjs`, now in CI. Also checked against the local API and in the browser with two sample accounts.
- **Setup note:** Docker Desktop must be running before `npm run db:start`. If sign-in shows "NetworkError", start Docker Desktop and run `npm run db:start` again.

## 2026-12-02: Creating, editing, and cancelling groups through the API (Task 3, PR 3)

**By:** zhaoh-li, branch `feature/group-write-endpoints`

- **`POST /api/groups`** creates a group with `create_study_group`, which adds the organizer's membership in the same step. Returns `201` with the group.
- **`PATCH /api/groups/:id`** edits title, course, description, capacity, or marker type with `update_study_group`. Meeting time, building, and room spot are fixed after creation.
- **`POST /api/groups/:id/cancel`** cancels an upcoming group with `cancel_study_group`. The group leaves discovery; members still see it as cancelled.
- **Validation** uses the same rules and messages as the frontend form. Unknown fields, such as `organizerId`, are rejected. The organizer always comes from the verified token.
- **Errors:** `groupErrorResponse` in `server/src/groups.ts` maps the database functions' codes to `400`, `403`, `404`, and `409` with readable messages; anything unexpected is `503` without details. Task 4 can reuse it for `group_full` and `organizer_cannot_leave`.
- **Server only.** The frontend still uses browser storage until Task 3 PR 4.
- **Tests:** `tests/group-api.test.mjs` now has 28 tests, already run in CI. Database tests use savepoints inside a rolled-back transaction so expected failures do not abort the test.

## 2026-12-01: Reading groups from the API (Task 3, PR 2)

**By:** zhaoh-li, branch `feature/group-read-endpoints`

- **`GET /api/groups`** lists groups from `study_group_summaries`, joined with location names, organizer display names, and the viewer's membership (`server/src/groups.ts`).
  - Discovery shows upcoming groups only, including full ones. `mine=true` returns the viewer's current groups, including cancelled and expired.
  - Filters: `q` (title, course, description; course codes ignore spaces; `%` and `_` literal), `location`, `from` and `to`, `timeOfDay` (UConn hours), `hasSpots`. Invalid values return `400 validation_error` with `fields`.
- **`GET /api/groups/:id`** returns one group. Cancelled and expired groups are visible to current members only; everyone else, including former members, gets `404`. Members get the roster from `group_roster()` as display names only.
- **Both:** sign-in required, `403 profile_required` without a profile, `Cache-Control: no-store`, `503 database_unavailable` without details. No emails or account ids in any response.
- **Server only.** The frontend still uses browser storage until Task 3 PR 4, so the app is unchanged.
- **Tests:** 14 in `tests/group-api.test.mjs`, now run in CI. The two local database tests create their own students and groups in a transaction that is rolled back, and are skipped when `DATABASE_URL` is not set.
- **Docs:** `API.md` marks both endpoints implemented and notes that search does not cover the frontend's sample-only course name and topic.

## 2026-12-01: Campus locations from the API (Task 3, PR 1)

**By:** zhaoh-li, branch `feature/group-endpoints`

- **`GET /api/locations`** returns active study locations from the database, sorted by name (`server/src/locations.ts`). It requires sign-in, returns `503 database_unavailable` without database details on failure, and is cached privately for five minutes.
- **Frontend:** a `CampusLocation` type, a location service that validates API responses, and a `useLocations` hook that loads the list once per session.
- **`VITE_GROUPS_SOURCE` switch:** `local` (default) keeps the built-in six-building list while groups live in browser storage; `api` loads the two database locations. Groups move behind the same switch in Task 3 PR 4.
- **Components** (`GroupLocation`, `CampusMap`, `CreateGroupForm`, `DiscoverGroupsPage`) read locations from the hook, with loading and Retry states. An unknown building shows its name without a map link instead of crashing. Details in `docs/changes/EDIT_DECISIONS.md`.
- **Tests:** 13 in `tests/locations.test.mjs` (route, repository, local database, service, loader), now run in CI. The database test is skipped when `DATABASE_URL` is not set.
- **Docs:** `API.md` Locations section and the `database_unavailable` error code.

## 2026-12-01: Supabase schema, permissions, and seed data

**By:** Paul Tran, branch `feature-supabase-schema`

- **Local Supabase** runs on ports 55320–55329 so it can run beside other local Supabase projects. `npm run db:test` runs the new database tests.
- **Three migrations** in `supabase/migrations/`:
  - `create_core_tables`: `profiles`, `study_locations`, `study_groups`, and `memberships` from `SCHEMA.md`, with keys, checks (capacity 2 to 50, end after start), indexes, and the `study_group_summaries` view for member counts, open spots, and upcoming, cancelled, or expired status.
  - `seed_study_locations`: the two MVP locations the team chose, Homer Babbidge Library and the Student Union, with details from `LOCATIONS.md`.
  - `group_functions`: `upsert_profile`, `create_study_group`, `update_study_group`, `cancel_study_group`, `join_study_group`, `leave_study_group`, and `group_roster`. The API calls them with the student's id from the verified token. They lock the group row and raise the `API.md` error codes.
- **Access:** RLS is on for every table with no policies, and the browser roles have no privileges on tables, the view, or functions, as `ARCHITECTURE.md` requires. Checked through the local REST API: the anon key and a signed-in token both get permission denied.
- **Tests:** 39 pgTAP tests with several students cover browser access, hidden emails, own-profile edits, organizer-only edits and cancels, join once, full groups, the organizer not leaving, rosters for members only, and cancelled groups. A manual check with two connections confirmed only one student gets the last spot.
- **Seed:** `supabase/seed.sql` adds four local sample accounts (password `password123`) and five sample groups covering open, full, cancelled, and expired states. Never loaded in production.
- **Design change for review:** `SCHEMA.md` placed the join transaction in the Express API. It now lives in database functions that the API calls, so the rules are enforced in one place. The backend owner should confirm this before building the endpoints.

## 2026-11-19: Floor plan markers and the spot picker

*Moved from `feature/cloudflare-demo-hosting`. Rebuilt on `dev`'s frontend on 2026-12-02, see "Demo UI rebuilt on the current frontend".*

**By:** JGrade

- **Floor plans show every group left on the chosen day** and open on a day and floor that has pins, so the plan is not empty.
- **Create Group** shows the floor plan for the Library and the Student Union. Click a spot or choose a study space from the list. New groups there need a spot.
- **"Load sample groups"** gives older sample copies their floor pins.
- Reasoning is in `docs/changes/EDIT_DECISIONS.md`.

## 2026-11-19: Settings page, pixel campus map

*Moved from `feature/cloudflare-demo-hosting`. Rebuilt on `dev`'s frontend on 2026-12-02, see "Demo UI rebuilt on the current frontend".*

**By:** JGrade

- **Settings** (`#/settings`, in the account menu) holds the theme picker and the campus map style. The theme buttons left My profile and the account menu.
- **Pixel campus map**, now the default map style, drawn from OpenStreetMap data in the pixel style. It is not traced from UConn's map. `scripts/build-pixel-map.mjs` regenerates it. OpenStreetMap tiles are the other option.
- Reasoning and the file list are in `docs/changes/EDIT_DECISIONS.md`.

## 2026-11-19: Demo design port: themes, map time bar, floor plans

*Moved from `feature/cloudflare-demo-hosting`. Rebuilt on `dev`'s frontend on 2026-12-02, see "Demo UI rebuilt on the current frontend".*

**By:** JGrade

- **Site icon:** the pixel husky head, as the browser tab icon and the phone home screen icon.
- **Themes:** Classic, Warm, Dark, Ultralight, and Pastel, chosen on My profile or in the account menu and saved in the browser. The stylesheets now use colour variables, and map tiles are tinted to match each theme.
- **Map time bar:** pick a day and drag the time slider. The map shows groups meeting then or starting within two hours, and the list shows the whole day.
- **Floor plans** (`#/indoor`) for Homer Babbidge Library and the Student Union: floor buttons, group pins, and click-to-place pins that open Create Group with the floor and spot filled in. Union pins only go in public study spaces.
- **New optional group fields:** room spot, floor, and pin position. Sample groups now run at different times, and some have floor pins.
- Reasoning and the full file list are in `docs/changes/EDIT_DECISIONS.md`.

## 2026-11-19: Demo-ready sample data for the redesign

**By:** Paul Tran, branch `feature-web-redesign`

- The Classic redesign from the UI demo was already in place on `dev`; this branch adds no app features. The only UI change is a development-only sample account list on Sign In.
- New `src/services/demoFixtures.ts` holds the fictional demo data, based on the hosts and sessions in the UI demo:
  - eight registered sample accounts, seeded only when a browser has no saved accounts
  - 11 upcoming groups over the next six days, covering all four marker types, every campus location, and full, one-spot-left, joined, and hosted states
- The Sign In page lists the sample accounts in development; choosing one fills in its email.
- Existing saved accounts and groups are never replaced. Clear the two demo storage keys for a fresh demo.

## 2026-11-19: Phase 1 planning aligned with card 3 and Phase 2

**By:** zhaoh-li, Trello card "Draft the architecture and initialize the repository"

- **CI** now runs `npm run test:groups`, so the 24 Phase 2 group tests run on every push and pull request.
- **`SCHEMA.md` and `API.md`** match the Phase 2 frontend types and the card 3 decisions:
  - profile fields are display name (1 to 40), major (1 to 60), and graduation year
  - new group fields `marker_type` and the optional `room_spot`
  - group status values `scheduled` and `cancelled`
  - locations seeded from `docs/design/LOCATIONS.md`, with Herbst Hall and an hours link
  - meeting time and building are fixed after creation, so editing covers title, course, description, capacity, and marker type
  - discovery filters add time of day and open spots
- **`ARCHITECTURE.md`** maps the Phase 2 service boundaries (`authAdapter.ts`, `groupService`) to their Supabase and API replacements and notes that the refresh strategy is already implemented.
- **Resolved open questions:** end time stays required, group editing stays in the MVP, profile fields follow the frontend. Remaining questions: ITE, the Herbst Hall slug, course name and topic storage, and whether `roomSpot` is editable.

## 2026-11-17: Wireframes, study locations, and map decisions

**By:** JGrade, Trello card 3 "Draft the desktop and mobile experience and prepare the first set of campus study locations"

- **Wireframes** for every MVP screen plus phone layouts, as a clickable single-file demo (`resources/ui-demo/index.html`), PNG exports (`docs/design/wireframes/`), and an editable design canvas. Navigation, layout, flow, and accessibility review in `docs/design/WIREFRAMES.md`.
- **Study locations** in `docs/design/LOCATIONS.md`: the six prototype buildings checked against OpenStreetMap, with details and sources. Oak Hall is now Susan V. Herbst Hall; its pin is about 36 m off and should move. "Laurel Hall" is McHugh Hall's old name, not a new building.
- **Map decision** in `docs/design/MAP.md`: keep Leaflet with OpenStreetMap tiles for the MVP, with the tile-policy checklist. Proposed: make the tile URL configurable.
- **Floor plans** for Homer Babbidge Library (7 levels) and the Student Union (4 floors, rooms from its public legend). Union markers only go on public study spaces.
- **Style variants:** Classic, Warm, Dark, and Ultralight, all on the blue and white look, each contrast-checked against WCAG AA.
- **Student view** (`resources/ui-demo/site.html`): the site as a student sees it, with sign-in first, no demo bar, and every link and button working. Test login `dev@uconn.edu` / `0123456789` is for the static prototype only and must not carry into the real app.
- **Open questions for the team:** expiry at start time versus the wireframes' late-join and 2-hour default, end time or duration, marker types, group editing scope, and adding ITE as a seventh location.
- Docs and static prototypes only (`docs/design/`, `resources/ui-demo/`). No app code in `src/` or `server/` changed.

## 2026-11-16: Planning docs aligned with MVP requirements

**By:** zhaoh-li

- Merged `main` into the `dev` line so `docs/mvp-requirements/mvp.md` (card 1, pushed directly to `main`) is included.
- Updated `ARCHITECTURE.md`, `SCHEMA.md`, and `API.md` to follow its rules:
  - groups expire at their start time
  - joining or leaving twice is safe, with no error
  - only upcoming groups can be cancelled
  - members see a roster, and no account ids are sent to other students
  - cancelled and expired groups are visible only to current members
  - description is optional, and times display in UConn local time
- New open questions: group end time, group editing, and required profile fields, where `mvp.md` and `TODO.md` differ.

## 2026-11-16: Architecture plan, repository scaffold, and CI

**By:** zhaoh-li, Trello card "Draft the architecture and initialize the repository"

- **Architecture, schema, and API drafts** added in `docs/planning/` (`ARCHITECTURE.md`, `SCHEMA.md`, `API.md`) for team review. Parts that depend on group rules (card 1) and locations (card 3) are marked as pending.
- **Backend scaffold:** Express and TypeScript API in `server/` as an npm workspace, with `GET /api/health`. Run it with `npm run dev:server`.
- **Tooling:** Biome for linting and formatting (`npm run check`, `npm run format`), `.env.example` templates, and `.nvmrc` for Node 24.
- **Lockfile fix:** `npm ci` now works on Linux and in CI.
- **Frontend:** formatted with Biome, `type="button"` added to 13 buttons, and the header brand changed from a link to a button. No feature changes.
- **CI:** GitHub Actions runs install, lint and format checks, build, server type check, and a health check on every push and pull request to `dev` and `main`.
- **Team rule:** never merge a pull request into `main` while CI is failing (recorded in `README.md` and `agenticLibrary/AGENTS.md`).

## 2026-11-18: Application layout, account UI, and profile foundation

- Followed the Classic sign-in, profile, and mobile wireframes. Reused the paw and sleeping-husky artwork.
- Added shared layout, accessible fields/notices, hash routes, protected-return navigation, and account controls.
- Added sign-in/up validation, password confirmation, and expected graduation year; real authentication remains disconnected.
- Added a development-only Alex Chen session and profile editor behind an auth adapter/context. Production omits the mock adapter and ignores mock storage.
- Kept group pages as placeholders and preserved earlier prototype files and saved data without editing group business logic.
- Added docs/features/application-auth-profiles.md and updated README/TODO. No Supabase, database, API, branch, commit, or push actions.

## Local account registration and verification prototype

- Removed the fixed development account and shortcut login. Added pending/registered local accounts with generated IDs and duplicate-email checks.
- Added reusable code verification UI; any six digits simulate confirmation, with no email sent or ownership claim.
- Sign-in now selects/enters a registered email without verifying passwords. Registration passwords stay only in form memory and never enter the data adapter.
- Preserved the auth context, Classic shell, group placeholders, and group business logic; profiles now persist per account.
- Production builds exclude the demo storage adapter and reject local sessions. No Supabase, migrations, or backend authorization changes.
- Updated the account feature guide, README, and TODO with setup, storage behavior, and remaining real authentication requirements.

Verification: full two-account browser flow, pending/duplicate rejection, malformed inputs,
password-free storage, storage failures, account isolation, keyboard controls, mobile layouts,
and forged-session production rejection passed. Format/lint/build/server type checks pass;
three existing CSS specificity warnings remain. No application test runner is configured.

## Local sign-in UI refinement

- Removed the registered-account picker/list and repetitive form disclaimers. Sign In uses email, an optional ignored demonstration password, and one short simulation notice.
- Successful six-digit verification automatically returns to Sign In with the registration email, an empty password, and a one-use success notice. The email handoff stays in React memory, never in URL parameters or new storage keys.
- Preserved existing local accounts, per-account profiles, protected routing, and production restrictions. No data-layer or group business logic changes.
- Browser checks passed for registration/verification/prefill, explicit sign-in, refresh, sign-out/back-in, unknown/non-UConn emails, profile edits/isolation, 320/390px layouts, and keyboard tab order.

## Group Discovery and Membership

- Added Classic Discover, My Groups, and protected group-detail routes, reusing the existing local accounts and group model/seeds.
- Added current-account join/leave services, derived counts, idempotent retries, start-time cutoff, member-only roster DTOs, and loading/error/success states.
- Preserved the legacy creator/map/services and saved groups. Added scoped discovery styles and sample course/topic metadata; no organizer management or Supabase/backend implementation.
- Added dependency-free Node tests and browser verification for account isolation, persistence, capacity/error handling, filters, privacy, and mobile/keyboard layouts.
- Added docs/features/group-discovery-membership.md and linked it from README/TODO.

## Discovery sample-data recovery

- Added a development-only Load sample groups action for expired or empty saved fixture lists.
- Fresh meetings get new IDs; existing dates, groups, accounts, and memberships remain unchanged. Repeating the action skips samples already upcoming and clears discovery filters.
- Ten group tests and the production build pass. Browser verification reproduced expired samples, then confirmed six upcoming cards, preserved old memberships, duplicate prevention, and mobile layout.

## Group Organizer and Management, Phase 1

- Reused the existing creator form and shared local group store for current-account creation, organizer-only editing, and confirmation-based cancellation. Added Classic preview/form styling and a protected edit route.
- Preserved membership/discovery logic, IDs, existing records, and auth. Meeting time/building stay fixed in the editor per Classic wireframes; cancellation preserves member history per MVP.
- Added validation, pending/error/success states, fresh capacity checks, UConn input-time conversion, and keyboard-accessible cancellation dialog. No Supabase, backend, dependency, or branch changes.
- Seventeen group tests pass, including ownership bypass attempts, archival, failed writes, and DST. Browser checks pass for two-account creation/discovery/edit/persistence/membership/cancellation, direct edit restrictions, invalid IDs, signed-out guards, 320/390px forms, and keyboard focus/dismissal.
- Added docs/features/group-organizer-management.md and updated README/TODO.
- Final format/check, frontend type-check/build, server type-check, and all 17 tests pass. Biome reports three pre-existing specificity warnings in legacy demo/global CSS; no new errors.

## Classic design fidelity restoration

- Reviewed all supplied wireframe PNGs, local Classic board source and runnable prototype; recorded the initial discrepancy checklist in docs/design/CLASSIC-FIDELITY.md before UI edits.
- Reused CampusMap/Leaflet and the existing group service response for Discover mini-map and Campus Map. Restored original square pixel glyphs, spot tags, full/soon/selected/own/stacked states, building picker, close/focus behavior, and phone sheet. Preserved OSM attribution and tile failure fallback.
- Added reusable capacity squares driven by existing member counts, Classic discovery rows, gridded hero/search, marker guide, host detail actions/roster, profile group summaries, form sections/stepper/marker preview, and Create Group terminology.
- Preserved the existing account adapter, group store, ownership, capacity, expiry, and cancellation rules. No Supabase, dependency, backend, branch, commit, or push changes. Unsupported type selection, indoor placement, and live browsing remain documented rather than inventing data.
- Captured original/app desktop and phone comparisons in docs/design/review. Browser checks covered map membership synchronization, multiple accounts, signup/verification/sign-in, profile edits, organizer create/edit/cancel, 50-seat rendering, responsive widths, and keyboard focus.

- Final checks pass: format/check, frontend TypeScript/build, server TypeScript, and 17 group tests. Only three existing legacy CSS warnings remain; there is no server test command. Browser checks additionally confirmed marker Enter activation, sheet Escape/focus restoration, mobile attribution, and blocked-tile fallback. Full screen-reader and physical touch testing remain pending.

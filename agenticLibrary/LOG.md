# Project Log

Meaningful code and project updates, newest first. Detailed reasoning for edits to shared files is in `docs/changes/EDIT_DECISIONS.md`.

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

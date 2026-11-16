# Project Log

Meaningful code and project updates, newest first. Detailed reasoning for edits to shared files is in `docs/changes/EDIT_DECISIONS.md`.

## 2026-11-16: Architecture plan, repository scaffold, and CI

**By:** zhaoh-li, Trello card "Draft the architecture and initialize the repository"

- **Architecture, schema, and API drafts** added in `docs/planning/` (`ARCHITECTURE.md`, `SCHEMA.md`, `API.md`) for team review. Parts that depend on group rules (card 1) and locations (card 3) are marked as pending.
- **Backend scaffold:** Express and TypeScript API in `server/` as an npm workspace, with `GET /api/health`. Run it with `npm run dev:server`.
- **Tooling:** Biome for linting and formatting (`npm run check`, `npm run format`), `.env.example` templates, and `.nvmrc` for Node 24.
- **Lockfile fix:** `npm ci` now works on Linux and in CI.
- **Frontend:** formatted with Biome, `type="button"` added to 13 buttons, and the header brand changed from a link to a button. No feature changes.
- **CI:** GitHub Actions runs install, lint and format checks, build, server type check, and a health check on every push and pull request to `dev` and `main`.
- **Team rule:** never merge a pull request into `main` while CI is failing (recorded in `README.md` and `agenticLibrary/AGENTS.md`).

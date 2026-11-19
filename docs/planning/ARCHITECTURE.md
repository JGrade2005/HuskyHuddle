# Husky Huddle: Architecture

**Status:** Draft for team review  
**Trello card:** Draft the architecture and initialize the repository  
**Related:** `TECH_STACK_DECISIONS.md`, `SCHEMA.md`, `API.md`, `docs/mvp-requirements/mvp.md`, `docs/design/`, `docs/features/`

This document describes how the MVP fits together once the browser-only prototype moves to a shared backend. Group rules and visibility follow `docs/mvp-requirements/mvp.md` (card 1). Screens, locations, and map rules follow `docs/design/` (card 3). The Phase 2 frontend in `docs/features/` already implements most screens against local browser storage, behind replaceable service boundaries (section 7).

## 1. System overview

```mermaid
flowchart LR
  subgraph Browser
    UI[React app<br/>Vite build]
  end
  subgraph Cloudflare Pages
    Static[Static files]
  end
  subgraph Backend host TBD
    API[Express API<br/>Node 24 + TypeScript]
  end
  subgraph Supabase
    Auth[Supabase Auth]
    DB[(PostgreSQL)]
  end
  Map[OpenStreetMap tiles]

  Static -->|serves| UI
  UI -->|sign up, sign in| Auth
  UI -->|"/api requests + access token"| API
  API -->|verify token| Auth
  API -->|SQL over DATABASE_URL| DB
  UI -->|map tiles| Map
```

| Part | Responsibility | Technology |
|---|---|---|
| Frontend | Screens, forms, map, client-side validation for fast feedback | React, TypeScript, Vite, Leaflet |
| Auth | Accounts, email confirmation, sessions, `@uconn.edu` restriction | Supabase Auth |
| API | All reads and writes of app data, validation, permissions, business rules | Express, TypeScript |
| Database | Profiles, locations, groups, memberships | Supabase PostgreSQL |

## 2. Key decisions

**The browser never reads or writes app tables directly.** All app data goes through the Express API. The browser only talks to Supabase for sign-in.

- **Why:** permission rules live in one place (TypeScript in `server/`), which is easier for the team to read, review, and test than database policies.
- **Trade-off:** an extra service to host and maintain. The alternative is the browser calling Supabase directly with Row Level Security policies, which removes the API but moves every rule into SQL policies. The team chose Express in `TECH_STACK_DECISIONS.md`; this document confirms that choice. **Team should confirm.**
- **Required safeguard:** the Supabase anon key is public, and Supabase exposes tables through its own REST interface. **Enable Row Level Security on every app table with no policies**, so the anon key cannot read or change them. The API connects with server credentials, which are not limited by those policies.

**The API connects to Postgres directly** (`DATABASE_URL`, using the `pg` library) rather than through the Supabase JavaScript client. Joining a group needs a database transaction with a row lock (see section 4), which the Supabase client does not provide.

**The API verifies Supabase access tokens itself** using the project's public signing keys (JWKS), for example with the `jose` library. This avoids a network call to Supabase on every request. Projects that still use the legacy shared secret can verify with that secret instead.

## 3. Authentication flow

```mermaid
sequenceDiagram
  participant U as Student
  participant FE as React app
  participant SA as Supabase Auth
  participant API as Express API
  participant DB as PostgreSQL

  U->>FE: Sign up with @uconn.edu email
  FE->>SA: signUp(email, password)
  SA-->>U: Confirmation email
  U->>FE: Sign in after confirming
  FE->>SA: signInWithPassword
  SA-->>FE: Session (access token)
  FE->>API: GET /api/me/profile<br/>Authorization: Bearer token
  API->>API: Verify token signature, expiry, email domain
  API->>DB: Load profile by user id
  API-->>FE: 404 profile_missing (first visit)
  FE->>API: PUT /api/me/profile (display name, major, graduation year)
  API-->>FE: 200 profile
```

- **Domain restriction:** enforced twice. Supabase blocks sign-up for non-`@uconn.edu` emails (a "before user created" auth hook or equivalent setting), and the API rejects tokens whose email does not end in `@uconn.edu`.
- **First sign-in:** no profile exists yet. The registration form already collects display name, major, and graduation year, so the frontend sends them with `PUT /api/me/profile` after the first sign-in.
- **Protected pages:** a signed-out student who opens a protected page sees the sign-in prompt, then returns to that page after signing in (`mvp.md`, Sign in). The frontend already does this with hash routes (`#/groups/:id`), so hosting needs no rewrite rules.
- **Replace the demo verification.** The frontend's "any six digits" step simulates email confirmation. Supabase's real confirmation link or code replaces it.
- **Sign-out:** handled by Supabase in the browser, from the account menu. The API keeps no sessions, so later requests need a new sign-in.
- **Official UConn SSO** (pending approval) would replace the email and password step only. The API flow stays the same because it still receives a token.

## 4. Main data flows

**Browse groups:** `GET /api/groups` with filters returns upcoming groups only, including full ones. Each group has its member count, remaining spots, and whether the current student is a member or the organizer. Members also get the roster of display names. The list and map are drawn from the same response, so they always agree.

**Meeting expiry:** a group expires at its start time, decided by the server's clock. It then leaves discovery and the map, and only current members can still open it. Times are shown in UConn local time (`America/New_York`) on every device.

**Create a group:** the frontend validates for quick feedback, then `POST /api/groups`. The API validates again, creates the group, and adds the organizer as the first member in one transaction, so a failure leaves neither record behind.

**Join a group without overfilling it:**

```mermaid
sequenceDiagram
  participant FE as React app
  participant API as Express API
  participant DB as PostgreSQL

  FE->>API: POST /api/groups/:id/join
  API->>DB: BEGIN
  API->>DB: SELECT group ... FOR UPDATE (locks this group row)
  alt cancelled or expired
    API->>DB: ROLLBACK
    API-->>FE: 409 group_cancelled / group_expired
  else already a member
    API->>DB: COMMIT (no change)
    API-->>FE: 200 group, still Joined
  else full
    API->>DB: ROLLBACK
    API-->>FE: 409 group_full
  else spot available
    API->>DB: INSERT membership
    API->>DB: COMMIT
    API-->>FE: 200 updated group
  end
```

The row lock makes two simultaneous joins for the last spot run one after the other, so exactly one succeeds and the other sees the group as full. Repeating a join returns the existing membership instead of an error, and the membership primary key blocks duplicates.

**Leave, edit, cancel:** same pattern. The API checks permissions and the group state, changes the data, and returns the updated group. Repeating a leave has no extra effect. See `API.md` for the rules.

## 5. Refresh strategy

Keep it simple for the MVP. No live connections. **Already implemented** in `src/hooks/useGroupResults.ts` against local storage, so it carries over unchanged when `groupService` calls the API.

1. **After the student's own action** (create, join, leave, edit, cancel): use the updated group returned by the API immediately, then reload the list.
2. **Every 30 seconds while the tab is visible:** reload the group list and map counts. Pause when the tab is hidden (`document.visibilityState`).
3. **When the student returns to the tab:** reload immediately.

- **Why:** a few seconds of delay is acceptable for study groups, and polling needs no extra infrastructure. At class-project scale the load is trivial.
- **Conflicts are safe:** if the list is out of date and a student tries to join a group that just filled, the API returns `409 group_full`. The frontend reports that the group is full and reloads the details (`mvp.md`, Join a group).
- **Expired groups** drop out of the list on the next refresh. A join attempt in between gets `409 group_expired`.
- **Later upgrade:** Supabase Realtime can push membership changes instead of polling, once the MVP works.

## 6. Code layout

```text
src/                     Frontend (unchanged location)
  auth/                  Auth adapter: local demo today, Supabase Auth in the MVP
  services/              groupService: local storage today, API calls in the MVP
  hooks/                 Data loading, pending actions, 30-second refresh
  pages/, components/    Screens from the Classic wireframes
  ...
tests/                   Node test runner tests (npm run test:groups)
server/
  src/
    index.ts             Starts the server
    app.ts               Express app, routes, error handler
    config.ts            Environment variables
    middleware/auth.ts   Verify access token, attach the student id
    routes/              One file per resource: profile, locations, groups
    services/            Business rules: capacity, permissions, state checks
    db/                  Connection pool and SQL queries
supabase/
  migrations/            Versioned SQL migrations (Supabase CLI)
  seed.sql               Study locations and labeled development data
```

- **Routes stay thin:** parse the request, call a service, send the response. Rules live in `services/` so they can be tested without HTTP.
- **Shared types:** the frontend and API both need the group and profile shapes. For the MVP, keep them in sync by hand in `src/types/` and `server/src/`. Move to a shared workspace if they start to drift.

## 7. Moving from the prototype

The Phase 2 frontend already follows the MVP rules (expiry at start, safe repeat join and leave, member-only roster, cancelled groups kept, UConn time, optional description, organizer editing). It runs on browser storage behind two replaceable boundaries:

| Phase 2 frontend today | MVP replacement |
|---|---|
| `src/auth/localDemoAuth.ts`, local demo accounts, any-six-digit verification | Supabase Auth behind the same `authAdapter.ts` interface: real sign-up, confirmation, sign-in, sign-out |
| `groupService` in `src/services/groupDiscovery.ts`, backed by `localGroupStore.ts` | Same `groupService` methods call the API (`listGroups`, `getGroupById`, `getMyGroups`, `joinGroup`, `leaveGroup`, plus create, edit, cancel) |
| `localStorage` keys for accounts and groups | Profiles, groups, and memberships in PostgreSQL |
| Rules checked in the browser, against the browser clock | Rules enforced by the API, against the server clock, with row locks for capacity |
| Account ids exist only in the browser | The student is identified by the verified token. Account ids are never sent to other students. |
| Locations hard-coded in `src/types/studyGroup.ts` and `src/services/locations.ts`, including "Oak Hall" | `study_locations` table seeded from `docs/design/LOCATIONS.md`, served by `GET /api/locations` |
| `GroupView` built in the browser | The API's group object, which follows `GroupView` (see `API.md`) |

The React pages, components, and `useGroupResults` hook can mostly stay as they are. The remaining frontend work is the Supabase adapter, the API client inside `groupService`, and loading locations from the API. The local store and its tests remain useful for development until the API is ready.

## 8. Not in the MVP

- Live updates (Supabase Realtime)
- Rate limiting beyond the hosting provider's defaults
- Background jobs, such as reminders
- Indoor floor plans and room availability (see `docs/ideas/`)

## 9. Open questions

- Confirm Express in the middle rather than browser-direct Supabase with Row Level Security.
- Which backend host? It must support a long-running Node 24 process and outbound connections to Supabase.
- Who owns the Supabase project, and how are production secrets shared and rotated?
- Is a 30-second refresh acceptable, or does the team want faster updates?
- **Cancellation notice:** status in My groups only, or also a notification (`mvp.md`, open questions)?
- **Locations:** add ITE, and choose the Herbst Hall slug (`docs/design/LOCATIONS.md`).
- **Map tiles:** who adds the configurable tile URL proposed in `docs/design/MAP.md`?

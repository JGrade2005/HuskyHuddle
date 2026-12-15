# Husky Huddle — Project TODO

**Team:** Alexander Grejdus, Paul Tran, Xin Sun, and Zhao Heng Li  
**Current phase:** Phase 4, Testing and Deployment (work on `feature/cloudflare-api`)  
**Goal:** Help UConn students find study partners and groups based on courses, interests, learning preferences, and availability.

Use unchecked boxes for pending work and checked boxes for completed work. Assign an owner when a task is picked up, link its issue or pull request, and update this file as the scope changes. Items below are planned work, not completed features.

## First Release Scope (MVP)

Build a responsive web application where a student can sign in, create a profile, discover study groups, and create, join, or leave a group at a predefined campus location.

- Student profile: name, major, and academic year.
- Group details: title, course or subject, description, meeting start and end time, location, organizer, and maximum capacity.
- Group discovery: list available groups and filter by course or subject, time, and location.
- Membership: join and leave groups; show remaining spots accurately.
- Group management: organizers can edit or cancel their groups.
- Campus map: show predefined study locations and markers for scheduled groups.
- Authentication: choose a feasible approach during planning; verify access requirements before committing to official UConn sign-in.

## Phase 1 — Planning and Setup

Reviewed against the repository on 2026-11-18. Checked planning tasks have supporting documentation or prototype code; draft documents still need team review and do not imply the corresponding MVP features are implemented.

### Requirements and scope

- [x] Review and approve the MVP as a team.
- [x] Define primary user stories and acceptance criteria for signing in, editing a profile, finding a group, creating a group, joining, and leaving. See [MVP requirements](docs/mvp-requirements/mvp.md).
- [x] Decide whether the first release is limited to verified UConn students and how eligibility will be verified.
- [x] Investigate official UConn sign-in access, approval requirements, and feasibility; document a fallback authentication approach. See [technical decisions, section 1](docs/planning/TECH_STACK_DECISIONS.md); project approval remains unconfirmed, with Supabase Auth documented as the fallback.
- [x] Decide whether MFA is required and whether the selected authentication provider supports it. [Technical decisions, section 2](docs/planning/TECH_STACK_DECISIONS.md) makes student MFA optional and records Supabase TOTP support; administrator MFA remains open.
- [x] Define group rules: whether organizers count toward capacity, duplicate joins, full groups, cancellations, expired meetings, and organizer departure. See [MVP membership and meeting rules](docs/mvp-requirements/mvp.md).
- [x] Define what profile and group information is visible to other students; avoid exposing email addresses by default. See [MVP visibility and privacy acceptance check](docs/mvp-requirements/mvp.md).
- [x] Select initial campus study locations and record names, coordinates, and useful location details.
- [x] Agree on project milestones and deadlines for each phase.
- [x] Assign initial task owners across the four team members; keep review, testing, and documentation shared.

### Technical decisions

- [x] Confirm React and TypeScript for the responsive web interface.
- [x] Choose a backend: Python Flask or Node.js; record the reasoning. [Technical decisions, section 3](docs/planning/TECH_STACK_DECISIONS.md) compares both options; the Express/TypeScript scaffold is in `server/`.
- [x] Choose database and hosting services; compare PostgreSQL and a managed option such as Supabase.
- [x] Decide how authentication, the backend, and the database will integrate.
- [x] Confirm Leaflet and OpenStreetMap for the campus map, including map tile usage and attribution requirements. Implemented in [CampusMap.tsx](src/components/CampusMap.tsx), with attribution and tile usage guidance in [README.md](README.md).
- [x] Sketch the application architecture and main data flows. See the [architecture draft](docs/planning/ARCHITECTURE.md).
- [x] Draft the relational data model: profiles, groups, memberships, and study locations. See the [schema draft](docs/planning/SCHEMA.md); migrations remain future work.
- [x] Define API operations, request validation, error responses, and authorization rules. See the [API draft](docs/planning/API.md); open scope questions are recorded there.
- [x] Decide how group membership and map changes refresh for other users; keep the initial approach simple.
- [x] Record decisions and unresolved questions in the repository. See [technical decisions](docs/planning/TECH_STACK_DECISIONS.md), [planning drafts](docs/planning/ARCHITECTURE.md), and [edit decisions](docs/changes/EDIT_DECISIONS.md).

### Design and collaboration

- [x] Sketch the login, profile, group discovery, group details, group creation/editing, and map screens.
- [x] Plan navigation and layouts for desktop and mobile browsers. The prototype implements account/discovery navigation in [App.tsx](src/App.tsx) and responsive layouts in [global.css](src/styles/global.css).
- [x] Review the main user flows for clarity and accessibility.
- [x] Expand `README.md` with the project overview, team, chosen stack, and setup instructions as decisions are made.
- [x] Create `AGENTS.md` with reusable AI instructions, coding conventions, verification expectations, and rules for protecting secrets.
- [x] Create `LOG.md` to record meaningful code and project updates.
- [x] Set up a Trello board with backlog, ready, in progress, review, and done columns.
- [x] Agree on feature branch names, pull request expectations, and peer review responsibilities.
- [x] Initialize the application structure, dependency management, environment variable template, formatting, linting, and basic CI. React/Vite and Express workspaces, a shared lockfile, both `.env.example` templates, [Biome configuration](biome.json), and the [CI workflow](.github/workflows/ci.yml) are present; see the [scaffold log](agenticLibrary/LOG.md).

Review notes for tasks still open:

- Eligibility is proposed as verified `@uconn.edu` email, but the team has not confirmed that rule or whether it establishes sufficient student eligibility.
- Six building names and coordinates exist in [locations.ts](src/services/locations.ts). Final supported locations and useful details are still pending card 3 in [SCHEMA.md](docs/planning/SCHEMA.md).
- Supabase PostgreSQL and Cloudflare Pages are recommended, but the backend hosting provider is still unselected.
- [ARCHITECTURE.md](docs/planning/ARCHITECTURE.md) documents the integration approach and 30-second polling strategy, but explicitly asks the team to confirm both.
- The prototype covers several screens, but the complete screen sketches, including group editing, and a full flow/accessibility review are not documented as complete.
- Phase deadlines and initial task assignments across all four team members are not recorded in the repository.

**Phase exit:** The team has agreed on MVP requirements, architecture, screen sketches, task ownership, and a runnable project skeleton.

## Phase 2 — Frontend and Backend

Start with mock data where useful; connect persistent storage in Phase 3.

### Frontend

- [x] Build the shared page layout and navigation.
- [x] Implement sign-in, sign-out, and protected page behavior using the chosen authentication approach.
- [x] Build student profile viewing and editing.
- [x] Build group discovery with course or subject, time, and location filters.
- [x] Build group details with organizer, meeting information, membership status, and available spots.
- [x] Build group creation, editing, and cancellation flows.
- [x] Implement join and leave interactions with clear feedback for full or unavailable groups.
- [x] Add the campus map with predefined study locations and scheduled group markers.
- [x] Connect markers to group details and keep the group list and map consistent.
- [x] Add loading, empty, validation, and error states.
- [ ] Verify mobile layouts, keyboard navigation, form labels, and readable contrast.

Frontend reviewed on 2026-12-03 (`feature/cloudflare-api`): sign-in uses Supabase, groups use the API in production builds, and group editing works. Still open: the mobile, keyboard, label, and contrast audit.

### Backend

- [x] Set up configuration and authentication verification.
- [x] Implement profile read and update operations with access controls.
- [x] Implement group listing, filtering, creation, editing, and cancellation.
- [x] Implement join and leave operations with duplicate membership and capacity checks.
- [x] Restrict group changes to authorized organizers.
- [x] Provide predefined study locations and group location data to the frontend.
- [x] Validate meeting times, capacity, required fields, and location references.
- [x] Define consistent handling of canceled and past groups.
- [ ] Add useful server error logging without logging credentials or sensitive personal information.
- [x] Integrate frontend and backend flows. Checked locally, not yet on the live site.

Backend reviewed on 2026-12-03: profile, location, and group endpoints (list, create, edit, cancel, join, leave) are in [server/src/](server/src/). Join and leave are committed locally. Groups meet at tables, one group per table at a time; that work is not committed yet. Server error logging is still open.

**Phase exit:** Core user flows work through the UI and backend with agreed API behavior.

## Phase 3 — Database and Integration

Schema design begins in Phase 1; this phase completes persistence and integration.

- [x] Create versioned database migrations for profiles, groups, memberships, and study locations.
- [x] Add primary keys, foreign keys, required fields, uniqueness constraints, and appropriate indexes.
- [x] Ensure a student can join a group only once.
- [x] Make membership updates atomic so simultaneous joins cannot exceed capacity.
- [x] Derive available spots consistently from capacity and active membership.
- [x] Enforce authorization at the backend and database layers as appropriate to the chosen stack.
- [x] Seed approved campus locations and clearly labeled development data. The team chose Homer Babbidge Library and the Student Union on 2026-12-01.
- [x] Replace mock data with persistent storage. Production builds only; local development still defaults to browser storage. Not live until `feature/cloudflare-api` is pushed.
- [ ] Verify that group edits, cancellations, joins, and departures appear correctly in both list and map views.
- [x] Document local database setup, migrations, and environment variables.

Database reviewed on 2026-12-01: migrations, the `study_group_summaries` view, and the API-facing functions are in [supabase/migrations/](supabase/migrations/), with 39 passing permission and rule tests (`npm run db:test`) and a manual two-connection check that only one student gets the last spot. The first three migrations were applied to production. `20261203180000_group_floor_pins.sql` (floors, pins, tables) has only run locally and must be applied before its API is deployed.

**Phase exit:** Core flows persist across sessions, enforce permissions, and maintain accurate membership counts.

## Phase 4 — Testing and Deployment

- [ ] Test the complete flow: sign in, complete a profile, create a group, discover it, join, leave, edit, and cancel.
- [ ] Test unauthorized profile and group edits, duplicate joins, full groups, and simultaneous attempts to claim the last spot.
- [ ] Test invalid inputs, meeting time display, expired groups, and failed network requests.
- [ ] Verify map marker positions and links to the correct group details.
- [ ] Check desktop and mobile browsers and essential accessibility behavior.
- [ ] Run a team usability review and prioritize issues that prevent core tasks.
- [ ] Configure production hosting, database, authentication redirects, and environment secrets.
- [ ] Apply production migrations and verify required map attribution.
- [ ] Decide whether the Food Court should have tables. It is excluded for now; the Union has 20 tables.
- [ ] Apply `20261203180000_group_floor_pins.sql` to production, then push `feature/cloudflare-api`, after telling JGrade.
- [ ] Turn off Confirm email (and custom SMTP) in Supabase when the sign-up change deploys.
- [ ] Team review: sign-up checks the `@uconn.edu` domain only and does not verify ownership.
- [ ] Decide how students reset passwords without working email.
- [ ] Show a clear message for `/#error=...` and `/#access_token=...` email links instead of "Page not found".
- [ ] Deploy the application and smoke-test the core flows in the deployed environment.
- [ ] Document setup, deployment, known limitations, and remaining work.
- [ ] Prepare a demonstration and final project materials; have every team member participate in testing and review.

**Phase exit:** The deployed MVP supports the main student workflows and is ready for demonstration.

## Stretch Goals — After the MVP

- [ ] Let group members mark availability and compare potential meeting times.
- [ ] Add public and private groups with defined visibility and invitation rules.
- [ ] Add learning style, academic level, and study vibe preferences and filters.
- [ ] Add interest-based group discovery and casual group chats.
- [ ] Add notifications or reminders for group changes and upcoming meetings.
- [ ] Add live group presence with explicit expiration rules.
- [x] Explore indoor 2D floor plans for locations such as Homer Babbidge Library. Library and Student Union plans with placeholder tables.
- [ ] Evaluate 3D maps only if time and reliable source material allow.
- [ ] Evaluate a mobile app after validating the responsive web experience.

More proposed stretch goals, including safety items that may belong in the MVP, are in `docs/ideas/stretch-goals.md`.

## Open Planning Questions

- What minimum student information should be stored and displayed?
- Should a group's table also have a booked, not confirmed, or meetup status? See `docs/ideas/room-locations.md`.
- Should overlapping group memberships or meetings be allowed?
- How should canceled, completed, or abandoned groups be handled?
- Who owns each initial task, and what are the milestone dates?
- Which features should be cut first if the schedule becomes tight?

## Implemented Prototype (Browser-local, No Authentication)

These checkboxes track prototype work only. Backend, security, shared persistence,
full group editing, and end-to-end verification requirements above remain open.

- [x] Initialize React + TypeScript + Vite with a shared source structure.
- [x] Display group details with organizer, times, location, and remaining spots.
- [x] Search groups by course, title, and description; filter by location and date.
- [x] Create groups with input validation and include the organizer in capacity.
- [x] Join and leave groups, prevent joining full groups, and show My groups.
- [x] Allow the demo organizer to cancel their own groups after confirmation.
- [x] Persist local demo groups and memberships across refreshes in localStorage.
- [x] Show empty results and input/storage error messages.
- [x] Document demo limitations, group rules, and a manual walkthrough in README.md.

Next steps: review the prototype together and add group editing,
then agree on backend storage and identity integration before multi-user use.
### Mock Account and Map Prototype

- [x] Add a mock login/logout flow without collecting credentials or implementing real authentication.
- [x] View and edit a browser-local student profile: name, major, academic year, and bio.
- [x] Preserve demo group ownership and memberships when the profile name changes.
- [x] Add a large Leaflet/OpenStreetMap campus map with six building-level meeting points.
- [x] Display open-seat counts and distinguish full/started groups from locations with no matching groups.
- [x] Connect map selection, group-location pin links, and list filters.
- [x] Keep availability counts consistent with joins, departures, creation, and cancellation.
- [x] Preserve existing saved groups and offer additional fictional samples without duplicate IDs.
- [x] Provide keyboard-accessible location buttons and a fallback when map tiles fail.
- [x] Verify mock login, profile saving, map/list selection, persistence, and mobile width in headless Chrome.

Real authentication, access controls, shared storage, room availability, and indoor
floor-plan integration remain unimplemented. Map markers identify buildings only.
### Application Layout, Authentication UI, and Profiles (2026-11-18)

- [x] Implement the Classic wireframe shell with desktop/mobile navigation and active states.
- [x] Add URL routes and sign-in redirects that return to approved protected pages.
- [x] Build sign-in and registration UI with UConn-domain validation, confirmation, year, pending, and error states.
- [x] Add a development-only Alex Chen account; omit mock access from production builds.
- [x] Implement separate profile view/editor with validation, public preview, and save feedback.
- [x] Add Discover, Map, My Groups, and Create Group placeholders without changing group logic.
- [x] Document routes, mock setup, production restrictions, and Supabase/API follow-up in docs/features/application-auth-profiles.md.
- [x] Integrate actual Supabase sessions, email verification, server-side eligibility, and profile persistence through the API.

The older browser group prototype is preserved but not mounted by this feature's
shell. The checkboxes above do not mark real authentication or shared profiles complete.
## Local Account Prototype

- [x] Replace the fixed development account with multi-account local registration.
- [x] Validate UConn email, display name, major, graduation year, and UI-only password confirmation.
- [x] Add resumable simulated six-digit verification, clearly labeled as not proving email ownership.
- [x] Sign in only to registered local accounts, persist the selected session, and implement sign-out.
- [x] Keep separate profile records by generated account ID and preserve edits after failed saves.
- [x] Exclude passwords, codes, hashes, and real auth secrets from browser persistence.
- [x] Keep production demo access disabled and preserve group code and auth-context integration.
- [x] Replace local demo sessions with Supabase Auth, real confirmation, and server/database ownership policies.

See docs/features/application-auth-profiles.md for local account setup and limitations.

### Group Discovery and Membership (Local Demo)

- [x] Implement responsive Classic discovery cards and combined search/location/date/time/open-spot filters.
- [x] Add protected group-detail URLs with safe sign-in return navigation.
- [x] Join/leave with the current local account, capacity checks, idempotency, pending controls, and feedback.
- [x] Implement account-scoped My Groups with refresh persistence and past/cancelled visibility.
- [x] Keep rosters member-only and omit account IDs/emails from group service results.
- [x] Preserve existing group data, creator components, and organizer feature boundaries.
- [x] Add eight focused Node tests and verify the complete two-account browser workflow.
- [x] Document service/storage interfaces and handoff in docs/features/group-discovery-membership.md.
- [x] Integrate authenticated backend endpoints, atomic capacity enforcement, and server-time expiry.
- [x] Connect the shared filtered service results to the map feature.

### Group Organizer and Management, Phase 1 (Local Demo)

- [x] Reuse the Classic creation form with validation, UConn meeting times, and live preview.
- [x] Create groups for the current account in the shared store, Discover, and My Groups.
- [x] Add protected organizer-only editing and shared service ownership checks.
- [x] Preserve group identity/membership and enforce capacity against current members.
- [x] Confirm cancellation and retain cancelled records in members' history, per MVP.
- [x] Verify organizer/member browser flow, persistence, mobile layout, keyboard dialog, and group regression tests.
- [x] Document routes, rules, local storage, and backend handoff in docs/features/group-organizer-management.md.
- [x] Replace local authorization with verified API/Supabase identity, ownership policies, and transactions.

### Classic design fidelity

- [x] Review Classic boards, PNGs, prototype, and current components; record discrepancies before implementation.
- [x] Restore the existing Leaflet map, original pixel marker glyphs/states, building picker, and mobile sheet.
- [x] Restore membership-driven capacity boxes, horizontal discovery cards, mini-map, hero, and design guide.
- [x] Align group details/roster, profile summaries, creation sections/stepper/preview, and Create Group terminology.
- [x] Save desktop/phone screenshots and verification notes in docs/design/CLASSIC-FIDELITY.md and docs/design/review/.
- [x] Select, persist, render, and edit the four original Classic marker types, with a legacy Quiet study default.
- [x] Implement indoor spots and placement: tables on the Library and Student Union floor plans (positions are placeholders).
- [ ] Implement marker type filtering.
- [ ] Team decision: moment-by-moment map browsing and live meetings versus MVP start-time expiry.
- [ ] Complete NVDA/VoiceOver, physical touch, and cross-browser accessibility review.

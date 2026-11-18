# Husky Huddle — Project TODO

**Team:** Alexander Grejdus, Paul Tran, Xin Sun, and Zhao Heng Li  
**Current phase:** Phase 1 — Planning and Setup  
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

### Requirements and scope

- [x] Review and approve the MVP as a team.
- [ ] Define primary user stories and acceptance criteria for signing in, editing a profile, finding a group, creating a group, joining, and leaving.
- [ ] Decide whether the first release is limited to verified UConn students and how eligibility will be verified.
- [ ] Investigate official UConn sign-in access, approval requirements, and feasibility; document a fallback authentication approach.
- [ ] Decide whether MFA is required and whether the selected authentication provider supports it.
- [ ] Define group rules: whether organizers count toward capacity, duplicate joins, full groups, cancellations, expired meetings, and organizer departure.
- [ ] Define what profile and group information is visible to other students; avoid exposing email addresses by default.
- [x] Select initial campus study locations and record names, coordinates, and useful location details. See `docs/design/LOCATIONS.md`.
- [ ] Agree on project milestones and deadlines for each phase.
- [ ] Assign initial task owners across the four team members; keep review, testing, and documentation shared.

### Technical decisions

- [x] Confirm React and TypeScript for the responsive web interface.
- [ ] Choose a backend: Python Flask or Node.js; record the reasoning.
- [ ] Choose database and hosting services; compare PostgreSQL and a managed option such as Supabase.
- [ ] Decide how authentication, the backend, and the database will integrate.
- [x] Confirm Leaflet and OpenStreetMap for the campus map, including map tile usage and attribution requirements. See `docs/design/MAP.md`.
- [ ] Sketch the application architecture and main data flows.
- [ ] Draft the relational data model: profiles, groups, memberships, and study locations.
- [ ] Define API operations, request validation, error responses, and authorization rules.
- [ ] Decide how group membership and map changes refresh for other users; keep the initial approach simple.
- [ ] Record decisions and unresolved questions in the repository.

### Design and collaboration

- [x] Sketch the login, profile, group discovery, group details, group creation/editing, and map screens. See `docs/design/WIREFRAMES.md`.
- [x] Plan navigation and layouts for desktop and mobile browsers.
- [x] Review the main user flows for clarity and accessibility.
- [x] Expand `README.md` with the project overview, team, chosen stack, and setup instructions as decisions are made.
- [x] Create `AGENTS.md` with reusable AI instructions, coding conventions, verification expectations, and rules for protecting secrets.
- [x] Create `LOG.md` to record meaningful code and project updates.
- [x] Set up a Trello board with backlog, ready, in progress, review, and done columns.
- [x] Agree on feature branch names, pull request expectations, and peer review responsibilities.
- [ ] Initialize the application structure, dependency management, environment variable template, formatting, linting, and basic CI.

**Phase exit:** The team has agreed on MVP requirements, architecture, screen sketches, task ownership, and a runnable project skeleton.

## Phase 2 — Frontend and Backend

Start with mock data where useful; connect persistent storage in Phase 3.

### Frontend

- [ ] Build the shared page layout and navigation.
- [ ] Implement sign-in, sign-out, and protected page behavior using the chosen authentication approach.
- [ ] Build student profile viewing and editing.
- [ ] Build group discovery with course or subject, time, and location filters.
- [ ] Build group details with organizer, meeting information, membership status, and available spots.
- [ ] Build group creation, editing, and cancellation flows.
- [ ] Implement join and leave interactions with clear feedback for full or unavailable groups.
- [ ] Add the campus map with predefined study locations and scheduled group markers.
- [ ] Connect markers to group details and keep the group list and map consistent.
- [ ] Add loading, empty, validation, and error states.
- [ ] Verify mobile layouts, keyboard navigation, form labels, and readable contrast.

### Backend

- [ ] Set up configuration and authentication verification.
- [ ] Implement profile read and update operations with access controls.
- [ ] Implement group listing, filtering, creation, editing, and cancellation.
- [ ] Implement join and leave operations with duplicate membership and capacity checks.
- [ ] Restrict group changes to authorized organizers.
- [ ] Provide predefined study locations and group location data to the frontend.
- [ ] Validate meeting times, capacity, required fields, and location references.
- [ ] Define consistent handling of canceled and past groups.
- [ ] Add useful server error logging without logging credentials or sensitive personal information.
- [ ] Integrate frontend and backend flows.

**Phase exit:** Core user flows work through the UI and backend with agreed API behavior.

## Phase 3 — Database and Integration

Schema design begins in Phase 1; this phase completes persistence and integration.

- [ ] Create versioned database migrations for profiles, groups, memberships, and study locations.
- [ ] Add primary keys, foreign keys, required fields, uniqueness constraints, and appropriate indexes.
- [ ] Ensure a student can join a group only once.
- [ ] Make membership updates atomic so simultaneous joins cannot exceed capacity.
- [ ] Derive available spots consistently from capacity and active membership.
- [ ] Enforce authorization at the backend and database layers as appropriate to the chosen stack.
- [ ] Seed approved campus locations and clearly labeled development data.
- [ ] Replace mock data with persistent storage.
- [ ] Verify that group edits, cancellations, joins, and departures appear correctly in both list and map views.
- [ ] Document local database setup, migrations, and environment variables.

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
- [ ] Explore indoor 2D floor plans for locations such as Homer Babbidge Library.
- [ ] Evaluate 3D maps only if time and reliable source material allow.
- [ ] Evaluate a mobile app after validating the responsive web experience.

More proposed stretch goals, including safety items that may belong in the MVP, are in `docs/ideas/stretch-goals.md`.

## Open Planning Questions

- Which authentication method can the team actually access and deploy?
- What minimum student information should be stored and displayed?
- Which campus locations should be included in the first release?
- Should groups record a room or spot inside the building, with a booked, not confirmed, or meetup status? See `docs/ideas/room-locations.md`.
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
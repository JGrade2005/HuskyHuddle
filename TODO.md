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

- [ ] Review and approve the MVP as a team.
- [ ] Define primary user stories and acceptance criteria for signing in, editing a profile, finding a group, creating a group, joining, and leaving.
- [ ] Decide whether the first release is limited to verified UConn students and how eligibility will be verified.
- [ ] Investigate official UConn sign-in access, approval requirements, and feasibility; document a fallback authentication approach.
- [ ] Decide whether MFA is required and whether the selected authentication provider supports it.
- [ ] Define group rules: whether organizers count toward capacity, duplicate joins, full groups, cancellations, expired meetings, and organizer departure.
- [ ] Define what profile and group information is visible to other students; avoid exposing email addresses by default.
- [ ] Select initial campus study locations and record names, coordinates, and useful location details.
- [ ] Agree on project milestones and deadlines for each phase.
- [ ] Assign initial task owners across the four team members; keep review, testing, and documentation shared.

### Technical decisions

- [ ] Confirm React and TypeScript for the responsive web interface.
- [ ] Choose a backend: Python Flask or Node.js; record the reasoning.
- [ ] Choose database and hosting services; compare PostgreSQL and a managed option such as Supabase.
- [ ] Decide how authentication, the backend, and the database will integrate.
- [ ] Confirm Leaflet and OpenStreetMap for the campus map, including map tile usage and attribution requirements.
- [ ] Sketch the application architecture and main data flows.
- [ ] Draft the relational data model: profiles, groups, memberships, and study locations.
- [ ] Define API operations, request validation, error responses, and authorization rules.
- [ ] Decide how group membership and map changes refresh for other users; keep the initial approach simple.
- [ ] Record decisions and unresolved questions in the repository.

### Design and collaboration

- [ ] Sketch the login, profile, group discovery, group details, group creation/editing, and map screens.
- [ ] Plan navigation and layouts for desktop and mobile browsers.
- [ ] Review the main user flows for clarity and accessibility.
- [ ] Expand `README.md` with the project overview, team, chosen stack, and setup instructions as decisions are made.
- [ ] Create `AGENTS.md` with reusable AI instructions, coding conventions, verification expectations, and rules for protecting secrets.
- [ ] Create `LOG.md` to record meaningful code and project updates.
- [ ] Set up a Trello board with backlog, ready, in progress, review, and done columns.
- [ ] Agree on feature branch names, pull request expectations, and peer review responsibilities.
- [ ] Configure branch protection and required checks where repository settings permit.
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

## Open Planning Questions

- Which authentication method can the team actually access and deploy?
- What minimum student information should be stored and displayed?
- Which campus locations should be included in the first release?
- Should overlapping group memberships or meetings be allowed?
- How should canceled, completed, or abandoned groups be handled?
- Who owns each initial task, and what are the milestone dates?
- Which features should be cut first if the schedule becomes tight?

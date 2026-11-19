# Group Discovery and Membership

This feature uses the existing Classic application shell, local demo accounts,
`StudyGroup` model, sample groups, campus locations, and map-pin icon. It adds no
Supabase connection, backend endpoints, database migrations, or dependencies.

## Implemented pages

| Route | Behavior |
| --- | --- |
| `#/discover` | Responsive cards, search, combined filters, join/leave actions |
| `#/groups/:id` | Protected, shareable group details and membership controls |
| `#/my-groups` | Groups joined or hosted by the selected account, including closed meetings |

Signed-out links return to the requested group after local sign-in. Group details
highlight Home/Discover in navigation. Map and Create Group remain owned by their
respective feature owners; this change does not implement those placeholders.

Discovery searches title, course code, course name, topic, and description without
case sensitivity. Course-code searches ignore spaces (`CSE2050` matches `CSE 2050`).
Filters combine location, date, time of day, and open spots. Times and dates use
`America/New_York`, including when the student's device uses another timezone.
Full groups stay visible unless the open-spots checkbox is selected. Clear filters
restores the complete upcoming list. No matches and no memberships have distinct
empty states, with loaders and retryable errors for failed reads.

Cards show title, course, location, meeting times, member count/capacity, available
spots, and Joined/Hosting status. Details add description, organizer, and a roster
for members only. Locations reuse the existing coordinates and map-pin icon, with
an OpenStreetMap link in a new tab. No map infrastructure or indoor maps were added.
The stored `Oak Hall` value is preserved; its UI label uses the wireframe's
Susan V. Herbst Hall (formerly Oak Hall).

## Membership rules

The MVP rules in `docs/mvp-requirements/mvp.md` take precedence over the static
wireframes' late-join behavior:

- A registered, signed-in local demo account is required. Its ID comes from the
  existing auth adapter, never a fixed demo student or a component-supplied user.
- The organizer counts toward capacity. Spots are derived from the member list,
  not stored as a separate counter.
- A new member cannot join a full group. Already joined members still see Joined
  and can leave even when the group is full.
- Joining twice returns the existing membership without increasing the count,
  even when the first join filled the group. Leaving twice has no additional
  effect. Leaving only removes the current account's membership.
- Groups close at their scheduled **start** time, using the browser clock for
  this prototype. Expired/cancelled meetings leave discovery. Current members can
  still open them from My Groups, but join/leave actions are unavailable.
- Nonmembers cannot retrieve expired/cancelled details. The service returns a
  not-found error rather than exposing the roster or confirming hidden data.
- Organizers cannot use the regular leave operation. Organizer management,
  cancellation, editing, creation, deletion, and removal of other members are
  intentionally outside this feature.
- A pending operation disables membership controls and blocks repeated handlers.
  Failures refresh the current view and display helpful errors; successful changes
  update counts and My Groups. Changing filters during a pending action keeps the
  latest filters rather than applying a stale response.

## Service and data structure

`src/services/groupDiscovery.ts` exposes the asynchronous replacement boundary:

```ts
groupService.listGroups(filters?)
groupService.getGroupById(id)
groupService.getMyGroups()
groupService.joinGroup(id)
groupService.leaveGroup(id)
```

All methods resolve the selected local account through the existing auth adapter.
Mutations recheck the session after the short demo delay, then read the latest
stored groups immediately before applying the operation. A changed account fails
the action instead of updating another student's membership.

- `src/types/studyGroup.ts`: existing persisted model, with optional `courseName`,
  `topic`, and `status` (`scheduled`/`cancelled`) for richer discovery. Existing
  creation input and behavior are unchanged.
- `src/services/localGroupStore.ts`: synchronous storage/rule implementation with
  injectable storage, seeds, and clock, independent of React and browser auth.
- `src/types/groupDiscovery.ts`: filters and public `GroupView` results. Results
  include computed status/counts, organizer display name, viewer flags, and a
  member-only display-name roster. Account IDs, member ID arrays, and email fields
  are excluded from service results. Local profile name changes are resolved on
  refresh; sample course labels are fictional demo metadata.
- `src/hooks/useGroupResults.ts`: loading, error/success feedback, pending actions,
  stale-request protection, and 30-second refresh. Browser focus/storage events
  also refresh data. Route changes fetch fresh data, so My Groups reflects joins
  and departures immediately.
- `src/components/groups/` and `src/styles/groups.css`: shared cards, meeting times,
  location links, membership controls, results, and scoped Classic styling.

## Local persistence and limits

Groups continue to use `localStorage['husky-huddle.groups.v1']`. The first successful
load seeds 11 fictional meetings over the next six days, hosted by the sample
accounts in `src/services/demoFixtures.ts`, when this key is absent, then persists them.
Existing saved records and legacy memberships are preserved, not reassigned to
the next account to sign in. Existing `roomSpot` or other extra fields survive
membership updates. The old group creator, hook, map, and service are unchanged.

If discovery is empty because saved samples have expired or the saved list is
empty, select **Load sample groups** on Discover. This clears the search filters
and adds fresh upcoming sample records with new IDs. Existing records, dates,
and memberships stay intact. Repeating it skips sample groups already upcoming.
This development fixture action does not create a student-organized group.

Invalid/unreadable data is reported without replacing it. Failed writes do not
change the stored membership or claim a successful join. To regenerate fresh
samples after they expire, back up and remove only the group key in DevTools and
refresh. This removes local group data/memberships, so do it only for a deliberate
development reset. Account/profile keys are separate and remain untouched.

This is development-only simulated membership, not secure authorization. Anyone
with browser-storage access can inspect or change IDs and groups. Same-tab
mutations read/write synchronously and recheck capacity; simultaneous writes from
different tabs are not protected by a real database transaction. Storage events
refresh other views, but cannot provide a production concurrency guarantee.
Production builds keep local demo authentication disabled and the group service
rejects demo access. No local session or ID authorizes backend requests.

## Try the feature

```sh
npm ci
npm run dev
```

Use `npm.cmd` in PowerShell if needed. Create an account, enter any six digits on
demo verification, and explicitly sign in. Then:

1. Open Discover and search `CSE2050`, `calculus`, or `Microeconomics`.
2. Combine date/location/time/open-spot filters; clear them and try a query with
   no matches. The Calculus sample starts full and remains visible by default.
3. Open Data structures practice, join, and confirm counts and the member roster.
4. Open My Groups, refresh, then leave. Check that one spot becomes available.
5. Join again, sign out, and register/sign in with another email. Its My Groups
   starts empty; its joins/leaves must not change the first account's membership.
6. Open a `#/groups/example-cse` link while signed out and confirm return navigation.
7. Check keyboard navigation, visible labels/focus, and 320px/390px mobile layouts.

## Automated and manual verification

```sh
npm run format
npm run check
npm run test:groups
npm run build
npm run typecheck:server
```

`test:groups` uses the existing Node 24 runtime's built-in test runner and native
TypeScript stripping, without new packages. Ten focused tests cover sample loading,
expired/empty saved lists, legacy-data
preservation, idempotency, account isolation/persistence, final-spot contention in
one JS context, closed-group visibility, organizer leave rejection, combined
filters/UConn dates, and storage failures/corruption. These do not claim to test
cross-tab atomicity or a production server.

Headless Chrome checks cover the complete local account and membership flow,
private roster/DTO behavior, full groups, repeated clicks, account switching,
filter changes during joins, capacity races, failed writes, retry after corrupt
data, mobile widths, and keyboard labels/navigation. Three existing specificity
warnings in legacy CSS remain. Screen-reader and cross-browser review are still
needed, along with real backend integration tests.

## Remaining integration

Replace `groupService` internals with the approved Express API described in
`docs/planning/API.md`. Add real Supabase session verification and server-side
eligibility/ownership checks. Enforce unique memberships, capacity transactions
and row locking, cancellation/expiry using server time, roster privacy, and
appropriate database/RLS protections. Preserve idempotency and handle stale/full
responses in the UI. Use the same filtered service response for future map/list
integration. Group organizers and map owners can connect their existing work
without changing auth or rebuilding discovery; no organizer features were added.

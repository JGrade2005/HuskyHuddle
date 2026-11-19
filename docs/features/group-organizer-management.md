# Group organizer and management, Phase 1

This feature uses the Classic new-marker and edit-group wireframes. It extends
the existing local group store, discovery service, account context, and shared
shell. No new dependencies, database, Supabase connection, or backend endpoints
are introduced.

## Run and try it

Use Node 24 LTS, run `npm ci` and `npm run dev` from the repository root, and open
Vite's URL. On PowerShell, use `npm.cmd` if `npm.ps1` is blocked. Register a local
demo account, enter any six-digit verification code, and explicitly sign in.

1. Select **Drop a marker**. Enter title, course/subject, building, start and end
   times, and total capacity. Description/study goals are optional.
2. Create the group. Its details open with success feedback. The current account
   is the organizer and occupies one spot. The group appears in Discover and My Groups.
3. Open **Edit group** from its details. Save changes and refresh to check persistence.
4. Sign out and sign in with a second locally registered account. It can join
   but cannot see organizer actions or access the group's edit URL.
5. Return as organizer, select **Cancel group**, and review the confirmation.
   **Keep group** or Escape dismisses it; **Confirm cancellation** archives it.
6. Confirm it leaves Discover but stays cancelled in both members' My Groups.

## Routes and UI

| Route | Behavior |
| --- | --- |
| `#/groups/new` | Protected creation form and live card preview |
| `#/groups/:id` | Existing details with organizer-only edit/cancel tools |
| `#/groups/:id/edit` | Protected, prefilled editor; also checks organizer permission when loading |
| `#/discover` | Existing discovery, including newly created upcoming groups |
| `#/my-groups` | Existing account-scoped membership/history, including organized groups |

Forms provide labeled fields, inline validation, error summaries, loading
controls, and save feedback. Invalid submission focuses the first invalid field.
The responsive form and preview stack on smaller screens. The native confirmation
dialog traps keyboard focus, initially focuses **Keep group**, and restores focus
on dismissal. Submission guards prevent repeated clicks while a request is pending.
Storage failures retain entered edits for retry.

## Fields and rules

- Title: 1 to 80 trimmed characters. Course/subject: 1 to 40. Optional description:
  up to 500 trimmed characters. Location must be one of the existing building fixtures.
- Capacity: integer from 2 to 50, including the organizer. Edits cannot reduce it
  below the latest persisted member count, even if someone joined after the editor opened.
- Creation requires a future start and an end after the start. Inputs and display
  use UConn time, `America/New_York`, independently of the device timezone. Stored
  timestamps are UTC ISO strings. Nonexistent spring daylight-saving times are
  rejected; repeated fall times resolve to the first occurrence.
- Title, course, description, capacity, and marker type
  are editable. Meeting time and building stay fixed. Cancel and create another
  group to change those plans. The service also rejects changes to fixed fields.
- Groups are public. Private visibility, indoor rooms, and map
  editing are outside this MVP model and are not added here.
- Only the organizer can edit or cancel an upcoming group. Editing/cancellation
  close at its start time. Organizers cannot leave their own groups.
- Cancellation follows the MVP archival rule, not permanent deletion. It preserves
  all memberships and the record, removes it from Discover, and closes join/leave
  and organizer changes. Existing members retain access; nonmembers cannot open it.

Marker types use the shared definitions in `src/types/markerTypes.ts`: Quiet study,
Group discussion, Exam review, and Homework help. Native radio tiles support keyboard
and mobile selection in Create/Edit Group. Preview, badges, capacity colors, and maps
use the saved type. Existing records without `markerType` display Quiet study without
rewriting browser data. Building stacks show the next upcoming group's type; the
picker and selected card show each individual group. Invalid explicit types are rejected.

## Implementation and persistence

`CreateGroupForm.tsx` is reused for creation and editing. `GroupEditorPage.tsx`
loads organizer data and calls `groupService`. `CancelGroupDialog.tsx` handles
confirmation; the existing detail page displays its result. `organizer.css`
contains scoped Classic styling. `groupFormTime.ts` converts input wall times.

`groupDiscovery.ts` derives the organizer from the existing auth adapter, never
from form inputs. It rechecks the selected account before mutations. The pure
`localGroupStore.ts` enforces ownership, validation, fixed fields, and capacity
against a fresh read before each synchronous write. Reads/writes are O(n) in the
number of stored groups and use O(n) memory. Group time conversion uses a bounded
number of timezone conversions.

All features share `husky-huddle.groups.v1` in localStorage for the same browser
and origin. Creation generates an ID; edits retain that ID, organizer, and
memberships. Existing saved groups, sample data, and legacy prototype source are
preserved. Signing out does not delete groups. Corrupt storage is reported without
overwriting it. Browser settings, clearing site data, and storage quota can affect
persistence. Data is not shared across devices or teammates. Concurrent browser
tabs do not have transactional capacity guarantees; use one tab for this demo.

## Authorization and Supabase handoff

These are development-only demo sessions. The service rejects operations in a
production build through its existing development guard. No local session is sent
to, or accepted by, a protected backend. Client-side checks and localStorage are
editable by the browser user and provide no secure identity or ownership protection.

Future integration must replace the local adapter with authenticated API calls:

- Supabase Auth with real email verification and server-side UConn eligibility checks.
- Backend verification of Supabase access tokens; derive organizer IDs from the
  verified identity, never accept ownership claims from client payloads.
- Server/database authorization and RLS policies for group ownership and member access.
- Atomic membership/capacity updates, transactional cancellation, server-time expiry,
  and durable shared persistence with appropriate constraints.
- Align the API's editable fields with the Classic fixed meeting-time/building rule
  before enabling updates. Do not replace cancellation with deletion accidentally.

## Verification

Run `npm run test:groups`, `npm run check`, `npm run build`, and
`npm run typecheck:server`. The 24 group tests cover membership
regressions, creation validation, ownership, fixed fields, fresh capacity checks,
cancellation archival, expiration, storage failures, and UConn timezone/DST conversion.
Browser verification covers the two-account walkthrough above, reload persistence,
invalid/direct edit URLs, signed-out protection, 320px/390px form layouts, invalid
field focus, and keyboard dismissal/focus restoration for the confirmation dialog.

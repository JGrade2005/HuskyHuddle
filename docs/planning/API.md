# Husky Huddle: API Draft

**Status:** Draft for team review  
**Implementation:** Express in `server/`  
**Related:** `ARCHITECTURE.md`, `SCHEMA.md`, `docs/mvp-requirements/mvp.md` (stories, membership rules, visibility)

The behavior below follows the membership, meeting, and visibility rules in `mvp.md`. Where the two differ, `mvp.md` is the source of truth and this document should be updated.

Field names, limits, and filters match the Phase 2 frontend (`src/types/`, `docs/features/`). The frontend's `groupService` (`src/services/groupDiscovery.ts`) and auth adapter (`src/auth/authAdapter.ts`) are the points where these endpoints replace local storage.

## 1. Conventions

- **Base path:** `/api`. In development, Vite forwards `/api` to `http://localhost:3000`.
- **Format:** JSON request and response bodies. Request bodies are limited to 10 KB.
- **Authentication:** every endpoint except `GET /api/health` requires `Authorization: Bearer <Supabase access token>`.
- **Times:** ISO 8601 strings in UTC, for example `2026-11-20T20:00:00.000Z`. The browser displays them in UConn local time (`America/New_York`), regardless of the device's timezone. The server's clock decides when a meeting expires.
- **IDs:** group ids are UUIDs and location ids are readable slugs. **Student account ids are never returned**, including the organizer's and the viewer's own.
- **Validation:** the API validates every request, even when the frontend already did. A schema library such as Zod is proposed so rules are defined once per endpoint.
- **Text input** is trimmed before validation and storage.

### Error format

Every error uses the format the server already returns:

```json
{ "error": { "code": "group_full", "message": "This group has no spots left." } }
```

Validation errors add the failing fields:

```json
{
  "error": {
    "code": "validation_error",
    "message": "Some fields are invalid.",
    "fields": { "endsAt": "The end time must be after the start time." }
  }
}
```

- `code` is stable and meant for the frontend to check.
- `message` is readable text the frontend can show.
- Server errors never include stack traces, tokens, or email addresses.

## 2. Endpoints

| Method | Path | Purpose | Who |
|---|---|---|---|
| GET | `/api/health` | Server is running (already implemented) | Anyone |
| GET | `/api/profile` | Get my profile | Signed in |
| PATCH | `/api/profile` | Create or update my profile | Signed in |
| GET | `/api/locations` | List active study locations | Signed in |
| GET | `/api/groups` | List groups with filters | Signed in, with profile |
| GET | `/api/groups/:id` | Get one group | Signed in, with profile |
| POST | `/api/groups` | Create a group | Signed in, with profile |
| PATCH | `/api/groups/:id` | Edit a group | Organizer |
| POST | `/api/groups/:id/cancel` | Cancel a group | Organizer |
| POST | `/api/groups/:id/join` | Join a group | Signed in, with profile |
| POST | `/api/groups/:id/leave` | Leave a group | Signed in, with profile, not organizer |

"With profile" means the student has saved a profile (display name, major, graduation year). Otherwise these endpoints return `403 profile_required`.

## 3. Profile

### GET /api/profile

`200`:

```json
{ "email": "student@uconn.edu", "displayName": "Alex", "major": "Computer Science", "graduationYear": 2028 }
```

- Matches `UserProfile` in `src/types/user.ts`, without the account id.
- `email` comes from the access token, not the profiles table. It is only ever returned to its owner, in this endpoint.
- `404 profile_missing` on first sign-in, so the frontend can ask for the profile fields.

### PATCH /api/profile

Body: any of `displayName`, `major`, `graduationYear`. Creates the profile if missing (all three fields required); otherwise merges partial edits while preserving omitted fields. Unknown fields, including account IDs and emails, are rejected. Returns `200` with the profile. Only the signed-in student's own profile can be changed.

| Field | Rule |
|---|---|
| `displayName` | Required, 1 to 40 characters after trimming. A blank or whitespace-only name is a `validation_error`. |
| `major` | Required, 1 to 60 characters after trimming |
| `graduationYear` | Required whole number, from the current year through ten years ahead |

These limits match `src/services/accountValidation.ts`.

## 4. Locations

### GET /api/locations

**Implemented** in `server/src/locations.ts` and `server/src/app.ts` (2026-12-01). Tests: `npm run test:locations`.

`200`:

```json
[{
  "id": "homer-babbidge-library",
  "name": "Homer Babbidge Library",
  "latitude": 41.80662213,
  "longitude": -72.25177137,
  "details": "Plaza level: 24-hour quiet study...",
  "hoursUrl": "https://library.uconn.edu/?page_id=40600"
}]
```

- **Only active locations,** sorted by name. The MVP has two: Homer Babbidge Library and the Student Union (`docs/design/LOCATIONS.md`).
- **The map pins, the location filters, and the create form all use this list.** `hoursUrl` may be `null`.
- **Caching:** `Cache-Control: private, max-age=300`, since locations rarely change.
- **Errors:** `401 unauthenticated` without a valid token. `503 database_unavailable` when the database is not configured or the query fails. Database error text is never returned.

**Frontend switch, `VITE_GROUPS_SOURCE`:** controls where the frontend gets locations **and groups**.

- `local` (default): the built-in six-building list and browser-local groups, for development without the database.
- `api`: locations from this endpoint (`src/services/locationService.ts`, `src/hooks/useLocations.ts`) and groups from the group endpoints below (`src/services/groupApi.ts`, selected in `src/services/groupDiscovery.ts`).
- Join and leave in `api` mode use `POST /api/groups/:id/join` and `/leave`. Students without a saved profile are sent to Edit Profile first.
- Production builds use `api` (`.env.production`). The team still needs to decide whether local development should too.

## 5. Groups

### Group object

Returned by every group endpoint:

```json
{
  "id": "uuid",
  "markerType": "talk",
  "title": "Data structures practice",
  "course": "CSE 2050",
  "description": "Work through practice problems.",
  "location": { "id": "homer-babbidge-library", "name": "Homer Babbidge Library" },
  "roomSpot": "Study Space 1107, Table 1-5",
  "floor": "1",
  "pinX": 43.3,
  "pinY": 12.8,
  "startsAt": "2026-11-20T20:00:00.000Z",
  "endsAt": "2026-11-20T21:00:00.000Z",
  "capacity": 4,
  "memberCount": 2,
  "availableSpots": 2,
  "status": "upcoming",
  "organizer": { "displayName": "Alex" },
  "viewer": { "isMember": true, "isOrganizer": false },
  "members": [
    { "displayName": "Alex", "isOrganizer": true },
    { "displayName": "Sam", "isOrganizer": false }
  ]
}
```

- **Matches `GroupView`** in `src/types/groupDiscovery.ts`, with two differences the frontend adapter converts: `location` is an object with the location id, and `roomSpot` is `null` when not set.
- **`markerType`** is `quiet`, `talk`, `exam`, or `help` (`src/types/markerTypes.ts`).
- **`status`** is `upcoming`, `cancelled`, or `expired`. A group expires at its **start time** (`mvp.md`, Expiration).
- **`members` (the roster)** is only included by `GET /api/groups/:id`, and only when the viewer is a member, including the organizer. Lists and non-members get the count only (`mvp.md`, Visibility).
- **No email addresses or account ids** for any student.
- `availableSpots`, `status`, and the `viewer` flags are computed by the API (see `SCHEMA.md`, Derived values).

### GET /api/groups

**Implemented** in `server/src/groups.ts` and `server/src/app.ts` (2026-12-01). Tests: `npm run test:group-api`.

Query parameters, all optional:

| Parameter | Meaning |
|---|---|
| `q` | Search title, course, and description (case-insensitive, at most 100 characters). Course codes ignore spaces, so `CSE2050` matches `CSE 2050`. `%` and `_` match literally. The database does not store the frontend's sample-only course name and topic, so those are not searched. |
| `location` | Location id |
| `from`, `to` | Only groups starting in this time range (ISO 8601) |
| `timeOfDay` | `morning` (before 12:00), `afternoon` (12:00 to 16:59), or `evening` (17:00 and later), by start time in UConn local time |
| `hasSpots` | `true` hides full groups |
| `mine` | `true` for groups I organize or joined |

These match `GroupFilters` in `src/types/groupDiscovery.ts` and the rules in `src/services/localGroupStore.ts`.

- **Default list (discovery):** only `upcoming` groups, meaning not cancelled and starting in the future, sorted by start time. **Full groups stay visible** with zero available spots unless `hasSpots=true`. All filters apply together. The map uses the same list.
- **`mine=true`:** my current groups, including `cancelled` and `expired` ones, so members can still see what happened.
- **Date filter uses `from` and `to`, not a date.** The browser computes the start and end of the UConn local day and sends them as UTC times. This avoids timezone mistakes on the server.
- **Limit:** at most 100 results. Pagination can be added later.
- **Invalid values** (a bad location id, a non-ISO time, `to` not after `from`, an unknown `timeOfDay`, `hasSpots` or `mine` other than `true`/`false`, a repeated parameter) return `400 validation_error` with `fields`. Unknown parameters are ignored.
- **Errors:** `401 unauthenticated`, `403 profile_required` when the student has no profile, `503 database_unavailable` without database details.
- **Caching:** `Cache-Control: no-store`, because responses depend on the viewer.

`200`: array of group objects, without `members`.

### GET /api/groups/:id

**Implemented** in `server/src/groups.ts` and `server/src/app.ts` (2026-12-01). Tests: `npm run test:group-api`.

| Situation | Response |
|---|---|
| Upcoming group | `200` with the group, for any student with a profile |
| Cancelled or expired, viewer is a current member | `200` with the group and its status |
| Cancelled or expired, viewer is not a current member (including former members) | `404 not_found` |
| Group does not exist, or the id is not a UUID | `404 not_found` |

Returning `404` instead of `403` avoids confirming that a hidden group exists (`mvp.md`, Privacy acceptance check).

- **Roster:** members, including the organizer, get `members` from the `group_roster()` database function: display names and organizer flags only, organizer first. Non-members get no `members` field.
- **Errors and caching:** the same as `GET /api/groups` (`401`, `403 profile_required`, `503`, `Cache-Control: no-store`).

### POST /api/groups

**Implemented** in `server/src/groups.ts` and `server/src/app.ts` (2026-12-02), using the `create_study_group` database function. Tests: `npm run test:group-api`.

Body:

| Field | Rule |
|---|---|
| `markerType` | Optional, one of `quiet`, `talk`, `exam`, `help`. Defaults to `quiet`. |
| `title` | Required, 1 to 80 characters |
| `course` | Required, 1 to 40 characters |
| `description` | Optional, at most 500 characters |
| `locationId` | Must be an active location |
| `roomSpot` | Optional, 1 to 80 characters, such as "Level 4, north tables" |
| `floor`, `pinX`, `pinY` | Required together in buildings with a floor plan, where groups meet only at tables. Pins are percentages of the plan and must land on a table. The server checks them with `src/services/floorPlans.ts`, moves the pin to the middle of the table, and works out the table itself. A table already held at that time returns `409 table_taken`. |
| `startsAt` | Valid time in the future |
| `endsAt` | Required, valid time after `startsAt` |
| `capacity` | Whole number from 2 to 50, including the organizer |

The API creates the group and the organizer's membership in one transaction. If either insert fails, neither is saved. `201` with the group.

- **The organizer comes from the verified token,** never from the request body.
- **Unknown fields are rejected** with `400 validation_error`, for example `organizerId` or `status`. Field messages match the frontend form (`validateGroupInput` in `src/services/localGroupStore.ts`).
- **The database checks again:** an inactive or unknown location returns `400` with `fields.locationId`, and a past start time returns `400` with `fields.startsAt`, even if the API checks were skipped.
- **Errors:** `401 unauthenticated`, `403 profile_required`, `503 database_unavailable` without details. Not cached (`no-store`).
- **Not in the MVP:** the room booking status (`roomStatus` in `docs/ideas/room-locations.md`) stays a stretch goal.

### PATCH /api/groups/:id

**Implemented** (2026-12-02), using the `update_study_group` database function. Tests: `npm run test:group-api`.

Only fields that are sent change. **Editable fields:** `title`, `course`, `description`, `capacity`, `markerType`. **Meeting time, building, and room spot are fixed** after creation (`docs/features/group-organizer-management.md`). To change them, the organizer cancels and creates a new group.

- Organizer only, otherwise `403 forbidden`.
- Cancelled: `409 group_cancelled`. Expired: `409 group_expired`.
- A group hidden from the viewer (cancelled or expired, and not a member), a missing group, or a malformed id: `404 not_found`.
- Sending `startsAt`, `endsAt`, `locationId`, `roomSpot`, `floor`, `pinX`, or `pinY` returns `400 validation_error`, with each field marked "cannot be changed after creation". Unknown fields and an empty body also return `400`.
- Capacity cannot drop below the current member count, checked under the group row lock: `409 capacity_below_members`.
- The same field rules as create apply to the edited fields.

`200` with the updated group.

### POST /api/groups/:id/cancel

**Implemented** (2026-12-02), using the `cancel_study_group` database function. No request body is needed. Tests: `npm run test:group-api`.

| Situation | Response |
|---|---|
| Missing, hidden from the viewer, or malformed id | `404 not_found` |
| Not the organizer | `403 forbidden` |
| Already cancelled | `409 group_cancelled` |
| Expired (start time has passed) | `409 group_expired` |
| Success | `200` with the group, status `cancelled` |

Only upcoming meetings can be cancelled. The group then disappears from discovery and the map, and current members, including the organizer, can still open it and see Cancelled.

**Edit and cancel share** the create endpoint's `401`, `403 profile_required`, `503`, and `no-store` behavior. Database rule errors keep their readable message, for example "Capacity cannot be lower than the 3 current members."

### POST /api/groups/:id/join

Checks happen in one locked transaction (see `ARCHITECTURE.md`, section 4), in this order:

| Situation | Response |
|---|---|
| Group does not exist, or hidden from this viewer | `404 not_found` |
| Group cancelled | `409 group_cancelled` |
| Group expired | `409 group_expired` |
| Already a member | `200` with the group. No change, even if the group has since filled. |
| No spots left | `409 group_full`. No membership is created. |
| Success | `200` with the updated group |

**Repeating a join is safe:** it returns the existing membership instead of an error (`mvp.md`, Duplicate join).

### POST /api/groups/:id/leave

| Situation | Response |
|---|---|
| Group does not exist, or hidden from this viewer | `404 not_found` |
| Organizer tries to leave | `409 organizer_cannot_leave` (cancel instead) |
| Group cancelled | `409 group_cancelled` |
| Group expired | `409 group_expired` |
| Not a member | `200` with the group. No change. |
| Success | `200` with the updated group, one more spot available |

**Repeating a leave is safe:** a second request has no additional effect. A former member can join again while the group is upcoming and has space.

## 6. Error codes

| Status | Code | When |
|---|---|---|
| 400 | `invalid_json` | Body is not valid JSON (already implemented) |
| 400 | `validation_error` | A field breaks a rule, `fields` lists which |
| 401 | `unauthenticated` | Token missing, invalid, or expired |
| 403 | `email_domain_not_allowed` | Signed-in email is not `@uconn.edu` |
| 403 | `profile_required` | Profile not completed yet |
| 403 | `forbidden` | Signed in but not allowed, such as editing someone else's group |
| 404 | `not_found` | Route, group, or location does not exist, or the group is hidden from this viewer (route case already implemented) |
| 404 | `profile_missing` | `GET /api/profile` before the profile exists |
| 409 | `group_full` | No spots left |
| 409 | `table_taken` | Another scheduled group has the table at an overlapping time |
| 409 | `group_expired` | Join, leave, edit, or cancel at or after the start time |
| 409 | `group_cancelled` | Any change to a cancelled group |
| 409 | `organizer_cannot_leave` | Organizer tries to leave |
| 409 | `capacity_below_members` | Edit capacity below the member count |
| 500 | `internal_error` | Unexpected server error (already implemented) |
| 503 | `database_unavailable` | The database is not configured or a query failed (implemented for profiles and locations) |

**Why 409:** the request is valid, but the group's current state does not allow it. The frontend should reload the group and show the message.

## 7. Authorization summary

| Action | Anyone | Signed in, no profile | Student with profile | Member | Organizer |
|---|---|---|---|---|---|
| Health check | ✅ | ✅ | ✅ | ✅ | ✅ |
| View or edit own profile | | ✅ | ✅ | ✅ | ✅ |
| List locations | | ✅ | ✅ | ✅ | ✅ |
| List or view upcoming groups | | | ✅ | ✅ | ✅ |
| View member roster | | | | ✅ | ✅ |
| View own cancelled or expired groups | | | | ✅ | ✅ |
| Create a group | | | ✅ | ✅ | ✅ |
| Join | | | ✅ | ✅ (no change) | ✅ (no change) |
| Leave | | | | ✅ | ❌ |
| Edit or cancel | | | | | ✅ |

"Member" means a current member. A student who left is treated as a non-member.

Checks happen in the API on every request. The frontend hides buttons for actions that are not allowed, but that is only for usability, not security.

## 8. Logging

- Log the method, path, status code, response time, and the student's id for each request.
- Never log tokens, passwords, email addresses, or request bodies.
- Log unexpected errors with their stack trace on the server only.

## 9. Open questions

- **Room spot editing:** should `roomSpot` be editable after creation? It is part of the place, which is fixed, but changing the spot inside the same building is low risk. The frontend does not build `roomSpot` yet.
- **Locations:** decided 2026-12-01: Homer Babbidge Library and the Student Union only (`LOCATIONS.md`).
- **Course name and topic:** accept them on create, or keep them as sample-only search metadata?
- **Cancellation notice:** `mvp.md` asks whether cancellation needs a notification beyond the status in My groups. Not in this API yet.
- Use Zod for validation? It adds one dependency but keeps rules short and readable.
- Is 100 results per list enough for the MVP, or is pagination needed now?

# Husky Huddle: API Draft

**Status:** Draft for team review  
**Implementation:** Express in `server/`  
**Related:** `ARCHITECTURE.md`, `SCHEMA.md`

## 1. Conventions

- **Base path:** `/api`. In development, Vite forwards `/api` to `http://localhost:3000`.
- **Format:** JSON request and response bodies. Request bodies are limited to 10 KB.
- **Authentication:** every endpoint except `GET /api/health` requires `Authorization: Bearer <Supabase access token>`.
- **Times:** ISO 8601 strings in UTC, for example `2026-11-20T20:00:00.000Z`. The browser converts to local time for display.
- **IDs:** group and profile ids are UUIDs. Location ids are readable slugs.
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
| GET | `/api/me/profile` | Get my profile | Signed in |
| PUT | `/api/me/profile` | Create or update my profile | Signed in |
| GET | `/api/locations` | List active study locations | Signed in |
| GET | `/api/groups` | List groups with filters | Signed in, with profile |
| GET | `/api/groups/:id` | Get one group | Signed in, with profile |
| POST | `/api/groups` | Create a group | Signed in, with profile |
| PATCH | `/api/groups/:id` | Edit a group | Organizer |
| POST | `/api/groups/:id/cancel` | Cancel a group | Organizer |
| POST | `/api/groups/:id/join` | Join a group | Signed in, with profile, not organizer |
| POST | `/api/groups/:id/leave` | Leave a group | Member, not organizer |

"With profile" means the student has completed their profile. Otherwise these endpoints return `403 profile_required`.

## 3. Profile

### GET /api/me/profile

`200`:

```json
{ "id": "uuid", "displayName": "Alex", "major": "Computer Science", "academicYear": "Junior", "bio": "" }
```

`404 profile_missing` on first sign-in, so the frontend can show the profile form.

### PUT /api/me/profile

Body: `displayName`, `major`, `academicYear`, `bio`. Creates the profile if missing. Returns `200` with the profile.

| Field | Rule |
|---|---|
| `displayName` | Required, 1 to 60 characters after trimming |
| `major` | Required, 1 to 80 characters |
| `academicYear` | One of `First year`, `Sophomore`, `Junior`, `Senior`, `Graduate`, `Other` |
| `bio` | Optional, at most 300 characters |

## 4. Locations

### GET /api/locations

`200`:

```json
[{ "id": "homer-babbidge-library", "name": "Homer Babbidge Library", "latitude": 41.8066, "longitude": -72.2518, "details": "" }]
```

Only active locations. The map pins and the create form both use this list.

## 5. Groups

### Group object

Returned by every group endpoint:

```json
{
  "id": "uuid",
  "title": "Data structures practice",
  "course": "CSE 2050",
  "description": "Work through practice problems.",
  "location": { "id": "homer-babbidge-library", "name": "Homer Babbidge Library" },
  "startsAt": "2026-11-20T20:00:00.000Z",
  "endsAt": "2026-11-20T21:00:00.000Z",
  "capacity": 4,
  "memberCount": 2,
  "availableSpots": 2,
  "status": "active",
  "organizer": { "id": "uuid", "displayName": "Alex" },
  "viewer": { "isMember": true, "isOrganizer": false }
}
```

- **Member names are not included.** Only the count (pending card 1: member visibility).
- **No email addresses** anywhere.
- `availableSpots` and the `viewer` flags are computed by the API (see `SCHEMA.md`, Derived values).

### GET /api/groups

Query parameters, all optional:

| Parameter | Meaning |
|---|---|
| `q` | Search title, course, and description (case-insensitive) |
| `location` | Location id |
| `from`, `to` | Only groups starting in this time range (ISO 8601) |
| `mine` | `true` for groups I organize or joined |

- **Default list:** active groups that have not ended, sorted by start time. Matches the prototype's Discover view.
- **`mine=true`:** includes past and cancelled groups so students keep their history, like the prototype's My groups view.
- **Date filter uses `from` and `to`, not a date.** The browser computes the start and end of the local day and sends them as UTC times. This avoids timezone mistakes on the server.
- **Limit:** at most 100 results. Pagination can be added later.

`200`: array of group objects.

### GET /api/groups/:id

`200` with the group. `404 not_found` if it does not exist.

### POST /api/groups

Body:

| Field | Rule |
|---|---|
| `title` | Required, 1 to 80 characters |
| `course` | Required, 1 to 40 characters |
| `description` | Required, 1 to 500 characters |
| `locationId` | Must be an active location |
| `startsAt` | Valid time in the future |
| `endsAt` | Valid time after `startsAt` |
| `capacity` | Whole number from 2 to 50, including the organizer |

The API creates the group and the organizer's membership in one transaction. `201` with the group.

**Proposed** (pending team decision, see `docs/ideas/room-locations.md`): optional `roomSpot` (at most 80 characters) and `roomStatus` (`booked`, `unconfirmed`, or `meetup`).

### PATCH /api/groups/:id

Edit any fields from the create body. Only fields that are sent change.

- Organizer only, otherwise `403 forbidden`.
- Only before the group starts, otherwise `409 group_started`.
- Not cancelled, otherwise `409 group_cancelled`.
- Capacity cannot drop below the current member count: `409 capacity_below_members`.
- The same field rules as create apply to the resulting group.

`200` with the updated group.

### POST /api/groups/:id/cancel

- Organizer only: `403 forbidden`.
- Already cancelled: `409 group_cancelled`.
- Already ended: `409 group_ended`.

Sets the status to `cancelled`. `200` with the updated group. **Pending card 1:** whether cancelling after the start time is allowed.

### POST /api/groups/:id/join

Checks happen in one locked transaction (see `ARCHITECTURE.md`, section 4):

| Situation | Response |
|---|---|
| Group does not exist | `404 not_found` |
| Group cancelled | `409 group_cancelled` |
| Group already started | `409 group_started` |
| Already a member | `409 already_member` |
| No spots left | `409 group_full` |
| Success | `200` with the updated group |

### POST /api/groups/:id/leave

| Situation | Response |
|---|---|
| Organizer tries to leave | `409 organizer_cannot_leave` (cancel instead) |
| Not a member | `409 not_member` |
| Group already started | `409 group_started` |
| Success | `200` with the updated group |

Leaving after the start is blocked, matching the prototype's rule that membership closes when a meeting starts.

## 6. Error codes

| Status | Code | When |
|---|---|---|
| 400 | `invalid_json` | Body is not valid JSON (already implemented) |
| 400 | `validation_error` | A field breaks a rule, `fields` lists which |
| 401 | `unauthenticated` | Token missing, invalid, or expired |
| 403 | `email_domain_not_allowed` | Signed-in email is not `@uconn.edu` |
| 403 | `profile_required` | Profile not completed yet |
| 403 | `forbidden` | Signed in but not allowed, such as editing someone else's group |
| 404 | `not_found` | Route, group, or location does not exist (route case already implemented) |
| 404 | `profile_missing` | `GET /api/me/profile` before the profile exists |
| 409 | `group_full` | No spots left |
| 409 | `group_started` | Join, leave, or edit after the start time |
| 409 | `group_ended` | Cancel after the end time |
| 409 | `group_cancelled` | Any change to a cancelled group |
| 409 | `already_member` | Join twice |
| 409 | `not_member` | Leave a group you are not in |
| 409 | `organizer_cannot_leave` | Organizer tries to leave |
| 409 | `capacity_below_members` | Edit capacity below the member count |
| 500 | `internal_error` | Unexpected server error (already implemented) |

**Why 409:** the request is valid, but the group's current state does not allow it. The frontend should reload the group and show the message.

## 7. Authorization summary

| Action | Anyone | Signed in, no profile | Student with profile | Member | Organizer |
|---|---|---|---|---|---|
| Health check | ✅ | ✅ | ✅ | ✅ | ✅ |
| View or edit own profile | | ✅ | ✅ | ✅ | ✅ |
| List locations | | ✅ | ✅ | ✅ | ✅ |
| List or view groups | | | ✅ | ✅ | ✅ |
| Create a group | | | ✅ | ✅ | ✅ |
| Join | | | ✅ | | |
| Leave | | | | ✅ | ❌ |
| Edit or cancel | | | | | ✅ |

Checks happen in the API on every request. The frontend hides buttons for actions that are not allowed, but that is only for usability, not security.

## 8. Logging

- Log the method, path, status code, response time, and the student's id for each request.
- Never log tokens, passwords, email addresses, or request bodies.
- Log unexpected errors with their stack trace on the server only.

## 9. Open questions

- **Pending card 1:** cancel after start, member names visible or count only, organizer leaving.
- **Pending card 3:** `roomSpot` and `roomStatus` fields.
- Use Zod for validation? It adds one dependency but keeps rules short and readable.
- Is 100 results per list enough for the MVP, or is pagination needed now?
- Should cancelled groups appear in Discover for a short time, so members who did not check My groups still notice?

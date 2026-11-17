# Husky Huddle: API Draft

**Status:** Draft for team review  
**Implementation:** Express in `server/`  
**Related:** `ARCHITECTURE.md`, `SCHEMA.md`, `docs/mvp-requirements/mvp.md` (stories, membership rules, visibility)

The behavior below follows the membership, meeting, and visibility rules in `mvp.md`. Where the two differ, `mvp.md` is the source of truth and this document should be updated.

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
| GET | `/api/me/profile` | Get my profile | Signed in |
| PUT | `/api/me/profile` | Create or update my profile | Signed in |
| GET | `/api/locations` | List active study locations | Signed in |
| GET | `/api/groups` | List groups with filters | Signed in, with profile |
| GET | `/api/groups/:id` | Get one group | Signed in, with profile |
| POST | `/api/groups` | Create a group | Signed in, with profile |
| PATCH | `/api/groups/:id` | Edit a group | Organizer |
| POST | `/api/groups/:id/cancel` | Cancel a group | Organizer |
| POST | `/api/groups/:id/join` | Join a group | Signed in, with profile |
| POST | `/api/groups/:id/leave` | Leave a group | Signed in, with profile, not organizer |

"With profile" means the student has set a display name. Otherwise these endpoints return `403 profile_required`.

## 3. Profile

### GET /api/me/profile

`200`:

```json
{ "email": "student@uconn.edu", "displayName": "Alex", "major": "Computer Science", "academicYear": "Junior", "bio": "" }
```

- `email` comes from the access token, not the profiles table. It is only ever returned to its owner, in this endpoint.
- `404 profile_missing` on first sign-in, so the frontend can ask for a display name.

### PUT /api/me/profile

Body: `displayName`, `major`, `academicYear`, `bio`. Creates the profile if missing. Returns `200` with the profile. Only the signed-in student's own profile can be changed.

| Field | Rule |
|---|---|
| `displayName` | Required, 1 to 60 characters after trimming. A blank or whitespace-only name is a `validation_error`. |
| `major` | Optional, 1 to 80 characters when provided |
| `academicYear` | Optional. One of `First year`, `Sophomore`, `Junior`, `Senior`, `Graduate`, `Other` |
| `bio` | Optional, at most 300 characters |

Only `displayName` is required, because `mvp.md` treats the display name as the profile students see. Whether major and year are required at launch is an open question.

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
  "status": "upcoming",
  "organizer": { "displayName": "Alex" },
  "viewer": { "isMember": true, "isOrganizer": false },
  "members": [
    { "displayName": "Alex", "isOrganizer": true },
    { "displayName": "Sam", "isOrganizer": false }
  ]
}
```

- **`status`** is `upcoming`, `cancelled`, or `expired`. A group expires at its **start time** (`mvp.md`, Expiration).
- **`members` (the roster)** is only included when the viewer is a member, including the organizer. Non-members get the count only (`mvp.md`, Visibility).
- **No email addresses or account ids** for any student.
- `availableSpots`, `status`, and the `viewer` flags are computed by the API (see `SCHEMA.md`, Derived values).

### GET /api/groups

Query parameters, all optional:

| Parameter | Meaning |
|---|---|
| `q` | Search title, course, and description (case-insensitive) |
| `location` | Location id |
| `from`, `to` | Only groups starting in this time range (ISO 8601) |
| `mine` | `true` for groups I organize or joined |

- **Default list (discovery):** only `upcoming` groups, meaning not cancelled and starting in the future, sorted by start time. **Full groups stay visible** with zero available spots. All filters apply together. The map uses the same list.
- **`mine=true`:** my current groups, including `cancelled` and `expired` ones, so members can still see what happened.
- **Date filter uses `from` and `to`, not a date.** The browser computes the start and end of the UConn local day and sends them as UTC times. This avoids timezone mistakes on the server.
- **Limit:** at most 100 results. Pagination can be added later.

`200`: array of group objects.

### GET /api/groups/:id

| Situation | Response |
|---|---|
| Upcoming group | `200` with the group, for any student with a profile |
| Cancelled or expired, viewer is a current member | `200` with the group and its status |
| Cancelled or expired, viewer is not a current member (including former members) | `404 not_found` |
| Group does not exist | `404 not_found` |

Returning `404` instead of `403` avoids confirming that a hidden group exists (`mvp.md`, Privacy acceptance check).

### POST /api/groups

Body:

| Field | Rule |
|---|---|
| `title` | Required, 1 to 80 characters |
| `course` | Required, 1 to 40 characters |
| `description` | Optional, at most 500 characters |
| `locationId` | Must be an active location |
| `startsAt` | Valid time in the future |
| `endsAt` | Valid time after `startsAt` (see open questions) |
| `capacity` | Whole number from 2 to 50, including the organizer |

The API creates the group and the organizer's membership in one transaction. If either insert fails, neither is saved. `201` with the group.

**Proposed** (pending team decision, see `docs/ideas/room-locations.md`): optional `roomSpot` (at most 80 characters) and `roomStatus` (`booked`, `unconfirmed`, or `meetup`).

### PATCH /api/groups/:id

Edit any fields from the create body. Only fields that are sent change. Editing is in the `TODO.md` MVP scope but not in the `mvp.md` stories (see open questions).

- Organizer only, otherwise `403 forbidden`.
- Cancelled: `409 group_cancelled`. Expired: `409 group_expired`.
- Capacity cannot drop below the current member count: `409 capacity_below_members`.
- The same field rules as create apply to the resulting group.

`200` with the updated group.

### POST /api/groups/:id/cancel

| Situation | Response |
|---|---|
| Not the organizer | `403 forbidden` |
| Already cancelled | `409 group_cancelled` |
| Expired (start time has passed) | `409 group_expired` |
| Success | `200` with the group, status `cancelled` |

Only upcoming meetings can be cancelled. The group then disappears from discovery and the map, and current members, including the organizer, can still open it and see Cancelled.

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
| 404 | `profile_missing` | `GET /api/me/profile` before the profile exists |
| 409 | `group_full` | No spots left |
| 409 | `group_expired` | Join, leave, edit, or cancel at or after the start time |
| 409 | `group_cancelled` | Any change to a cancelled group |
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

- **End time:** the `mvp.md` create form lists a start time but no end time. Keep `endsAt`, make it optional, or drop it? Groups expire at their start time either way.
- **Editing groups:** in the `TODO.md` MVP scope but not in the `mvp.md` stories. Keep `PATCH /api/groups/:id` in the MVP?
- **Profile fields:** `mvp.md` suggests a display name may be enough, while `TODO.md` lists major and academic year. They are optional here until the team decides.
- **Capacity maximum:** `mvp.md` sets a minimum of two. The 50 maximum comes from the prototype. Confirm it.
- **Pending card 3:** `roomSpot` and `roomStatus` fields, and whether locations include floor or room.
- **Cancellation notice:** `mvp.md` asks whether cancellation needs a notification beyond the status in My groups. Not in this API yet.
- Use Zod for validation? It adds one dependency but keeps rules short and readable.
- Is 100 results per list enough for the MVP, or is pagination needed now?

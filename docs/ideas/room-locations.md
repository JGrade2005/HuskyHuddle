# Idea: Room-Level Meeting Locations

**Status:** Proposal, not yet discussed by the team  
**Related:** `TODO.md` (Open Planning Questions, Stretch Goals), `resources/` floor plans

## Problem

Groups are placed by building only. A group at "Homer Babbidge Library" gives no way to say where inside the building to meet, so members must rely on the description or message each other. Large buildings like the library and Student Union make this a real problem.

The current MVP scope does not mention rooms. The closest item is Phase 1: "Select initial campus study locations and record names, coordinates, and useful location details." Indoor floor plans are listed as a stretch goal.

## Option A: Optional "Room or spot" text field

Organizers type an optional location detail when creating a group, for example "Level 2, room 2104" or "Café tables near the entrance". The group card shows it next to the building.

- **Effort:** Low. One new optional field, no new data or images.
- **Fits:** The MVP, since it improves finding a group without adding new screens.
- **Limits:** Free text cannot be validated, filtered, or shown on a floor plan. Organizers may type vague or inconsistent values.

Likely changes:

| File | Change |
|---|---|
| `src/types/studyGroup.ts` | Add optional `spot?: string` to `StudyGroup` and `NewStudyGroup` |
| `src/services/studyGroups.ts` | Trim and length-check it on create; accept it when loading saved groups |
| `src/components/CreateGroupForm.tsx` | Add an optional "Room or spot" input |
| `src/components/GroupCard.tsx` | Display it under "Where" |
| Backend and database (later) | A nullable text column on the groups table |

Because the field is optional, groups already saved in browsers keep working without a new storage key.

## Option A+: Room booking status

Extends Option A. Alongside the room or spot text, the organizer reports one of three statuses so members know whether the room is guaranteed before they arrive.

| Status | Meaning | Members see |
|---|---|---|
| **Booked** | The organizer has reserved the room | "Room 2104, booked (reported by organizer)" |
| **Not confirmed** | A room is planned but not reserved | "Room 2104, not booked, may change" |
| **Meetup** | No room; meet at the building and decide together | "Meet at main entrance, room decided on arrival" |

For Meetup, the room or spot text describes the meeting point instead of a room.

- **Effort:** Low. One more optional field, a dropdown in the create form, and a label on the group card.
- **Fits:** The MVP, together with Option A.
- **Why it helps:** Rooms fill up and bookings fall through. A clear status sets expectations without the app needing room availability data it cannot get.
- **Limits:** The status is self-reported and cannot be verified. The UI should label it "reported by organizer".

Additional changes on top of Option A:

| File | Change |
|---|---|
| `src/types/studyGroup.ts` | Add `ROOM_STATUSES = ['booked', 'unconfirmed', 'meetup'] as const` and optional `roomStatus` on `StudyGroup` and `NewStudyGroup` |
| `src/services/studyGroups.ts` | Validate the status against `ROOM_STATUSES`; accept missing values when loading saved groups |
| `src/components/CreateGroupForm.tsx` | Add a status dropdown next to the room or spot input |
| `src/components/GroupCard.tsx` | Show the status label beside the room or spot |
| Backend and database (later) | A nullable status column, ideally a check constraint or enum |

Decisions for the team:

- **Default:** Suggest "Not confirmed" when a room is entered and "Meetup" when it is left blank.
- **Changing status:** Bookings often get confirmed after a group is created. Updating the status requires group editing, which is not built yet, so this adds weight to that MVP item.
- **Filtering:** Should Discover offer a "Booked rooms only" filter?
- **Verification later:** If UConn room booking data ever becomes accessible, "Booked" could be checked automatically instead of trusted. An optional booking reference field is a lighter middle step.

## Option B: Predefined rooms on indoor floor plans

Each building gets a fixed list of rooms or study areas. Organizers choose a room from a list, and members can see it highlighted on a floor plan.

- **Effort:** High. Requires room data per building, floor plan images matched to room positions, and a clickable floor view.
- **Fits:** Stretch goals, after the MVP is working with a shared backend.
- **Source material:** `resources/homer_babbidge/` (floors 1 to 4, A, B, P as PDF) and `resources/student_union/` (floors 1 to 4 as PNG). Other buildings have no floor plans yet.
- **Limits:** Room lists must be kept accurate. PDFs need converting to images. Usage rights for the floor plans should be checked before deployment.

Option A can ship first, then Option B can replace or extend it later. A free-text spot could remain as a fallback for buildings without floor plans.

## Considered: Live room occupancy

Showing how full each room or study area is right now was considered and set aside. Current group "capacity" and map "full" labels describe group spots, not room crowding. Real occupancy needs a data source:

1. **Crowd-sourced reports** ("busy" or "quiet" with an expiry). Feasible, but data goes stale quickly and needs spam protection.
2. **UConn systems** such as library room booking, Wi-Fi, or door counts. Most accurate, but requires university permission and access.
3. **Inferred from Husky Huddle groups** booked in the same room. Easy, but only counts app users and understates real crowding.

Option A+ covers the practical need (will there be a room for us?) without any of these. Revisit occupancy only after rooms exist as data (Option B).

## Open questions

- Should room information be visible to everyone, or only to members who have joined?
- Should "Room or spot" be searchable in the group filters?
- For Option B, which buildings matter most after the library and Student Union?

## Recommendation

Adopt Options A and A+ together for the MVP if the team agrees. They are small, solve the practical problem of finding the group, and are honest that bookings are self-reported. Keep Option B as a stretch goal and revisit it once the backend and database are in place.

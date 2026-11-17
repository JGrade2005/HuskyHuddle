## Student Stories and Acceptance Criteria

### Sign in

As a student, I want to sign in so I can access HuskyHuddle.

**Design acceptance criteria**

A signed-out student sees a sign-in prompt when opening a protected page. Success opens the requested page or group discovery. Failure explains how to retry. Sign-out is available from the account menu.

**Engineering acceptance criteria**

Only authenticated accounts that pass the team’s eligibility rule can access protected pages and APIs. Signed-out and ineligible requests are rejected. Returning students keep the same profile and memberships. After sign-out, protected requests require sign-in again.

### Edit my profile

As a student, I want to choose the name other students see.

**Design acceptance criteria**

The profile form shows the current display name. A blank or whitespace-only name gets an inline error. A successful save confirms the change. A failed save preserves the edits so the student can retry.

**Engineering acceptance criteria**

Only the profile owner can edit their display name. The server trims and validates it. The saved name persists after reload and appears wherever the student is visible as an organizer or member. Account email is excluded from student-facing profile responses.

### Find a group

As a student, I want to find an upcoming study group that fits my course, schedule, and location.

**Design acceptance criteria**

Students can combine and clear course or subject, time, and location filters. The list and map show the same matching groups. A marker opens group details or lets the student select a group when several share a location. Details show the meeting time, location, organizer, available spots, and the viewer’s membership status. The UI distinguishes loading, no matches, and errors.

**Engineering acceptance criteria**

Discovery returns scheduled meetings whose start time is in the future and applies all selected filters together. Upcoming full groups remain visible and show zero available spots. The list, map, and details use the same meeting and capacity data.

### Create a group

As a student, I want to schedule a study session so others can join.

**Design acceptance criteria**

The form asks for title, course or subject, start date and time, campus meeting location, and total capacity. A short description is optional. The form explains that capacity includes the organizer. Invalid fields are marked inline, and a successful submission opens the new group.

**Engineering acceptance criteria**

The server validates required fields, requires a future start time and a supported campus location, and accepts only whole-number capacity of at least two. It creates the group and organizer membership together. A failed creation leaves neither record behind. The new group appears in discovery when it matches the filters.

### Join a group

As a student, I want to reserve an available spot and know whether I got it.

**Design acceptance criteria**

An eligible nonmember sees Join when a spot is available and Full when none remain. Existing members see Joined even if the group is full. After a successful join, membership and spots update. If the last spot disappears before submission, the UI reports that the group is full and refreshes the details.

**Engineering acceptance criteria**

The server permits one membership per student per group. Repeating a join for an active group returns the existing membership, including when the group has since filled. Two students competing for the final spot produce exactly one new membership. Joining a cancelled or expired meeting is rejected.

### Leave a group

As a student, I want to give up my spot when I can no longer attend.

**Design acceptance criteria**

A regular member can leave an upcoming group and sees confirmation when the action succeeds. The details reflect the updated membership and available spots. The organizer sees Cancel group, with a confirmation that explains the effect on all members.

**Engineering acceptance criteria**

Leaving removes only the requesting student’s membership and frees exactly one spot. Retrying the same leave has no additional effect. The former member can rejoin while the meeting is upcoming and space is available. The server prevents the organizer from leaving through the regular member action.

## Membership and Meeting Rules

| Situation | MVP decision and review check |
| --- | --- |
| Capacity | The organizer occupies one spot from creation. A group with capacity six starts with five available spots and becomes full when five other students join. |
| Duplicate join | A repeat join on an active group returns Joined and leaves the member count unchanged. |
| Full group | A new join is rejected without creating a membership. The group remains visible in discovery with zero available spots. |
| Cancellation | Only the organizer can cancel an upcoming meeting. Cancellation removes the group from discovery and the map. Existing members, including the organizer, can still open its details and see Cancelled. Join and leave actions are disabled in the UI and rejected by the server. |
| Expiration | A meeting expires at its scheduled start time, using server time for enforcement. Display meeting times in UConn local time. At the cutoff, the meeting disappears from discovery and the map. Existing members can still open its details and see Expired. Join, leave, and cancellation are then unavailable. |
| Organizer departure | The organizer cancels the upcoming meeting to withdraw. The MVP has no organizer transfer flow. Verify that a direct leave request from the organizer is rejected and that a confirmed cancellation applies the cancellation rules above. |

## Visibility

| Viewer | What they can see |
| --- | --- |
| Signed-out or ineligible visitor | Sign-in or eligibility screen. Group details and student profiles are protected. |
| Eligible signed-in student | Upcoming group title, course or subject, description, start time, campus location, organizer display name, total capacity, available spots, and their own membership status. |
| Group member, including organizer | The same group fields plus the display names on the roster. Members can also open the cancelled or expired details for their own groups. |
| Account owner | Their own editable display name and account email in their account view. |

### Privacy Acceptance Check

Email sharing is off by default. The MVP has no email-sharing control. Verify with two student accounts that profile, discovery, details, and roster responses exclude the other student’s email and account identifiers. Verify that a direct group link does not expose the member roster to a nonmember or expose a cancelled or expired group to a former member.

## Open Questions for Team Review

| Decision | Proposed starting point |
| --- | --- |
| Sign-in and student eligibility | Confirm whether official UConn sign-in is available and what it can establish about student status. If access is unavailable, decide whether verified uconn.edu email is an acceptable fallback and whether the provider or the app should enforce MFA. |
| Campus meeting locations | Confirm the supported buildings and whether the location picker records building, floor, or room. |
| Meeting cutoff and cancellation visibility | Review expiration at the scheduled start against the need for late joins. Confirm where members should find cancelled or expired meetings and whether cancellation needs a notification in addition to the status shown on the details page. |
| Profile and roster scope | Confirm that a display name is enough for launch and that member-only roster visibility fits how students will recognize one another. |

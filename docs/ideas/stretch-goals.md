# Idea: Additional Stretch Goals

**Status:** Proposal, not yet discussed by the team  
**Related:** `TODO.md` (Stretch Goals), `docs/ideas/room-locations.md`

These ideas are not covered by the current MVP or the Stretch Goals in `TODO.md`. Items marked **(priority)** offer the most value for the effort. Safety and privacy items may need to move into the MVP before real students use the app.

## Scheduling

- **Recurring groups (priority):** Let organizers create a group that repeats, such as every Tuesday at 7pm. Most real study groups meet weekly, and each session currently has to be created separately. Decide whether members join the series or each session.
- **Add to calendar (priority):** Offer an `.ics` download or Google Calendar link for a group. Low effort, since it only uses existing group fields.
- **Waitlist for full groups:** Students join a waitlist, and the first person moves in when a member leaves. Needs atomic membership updates, which Phase 3 already plans.

## Matching and Discovery

- **Courses on the profile (priority):** The project goal says matching is "based on courses", but profiles only store a major. Let students list enrolled courses and filter Discover to "groups for my courses".
- **Exam-season sessions:** Tag groups as exam reviews (for example "Midterm 2 review") and highlight them near exam dates.
- **Share links:** Give each group a link students can send to classmates. Requires URL routing, which is listed as future work in `README.md`.

## Meeting Format and Places

- **Online and hybrid groups (priority):** Allow a Teams or Zoom link instead of, or alongside, a campus location. Decide whether links are visible to everyone or only to members, and how online groups appear on the map.
- **Location amenities:** Record details such as outlets, whiteboards, quiet zones, and accessibility for each study location. Fits the Phase 1 task to record "useful location details".
- **Other UConn campuses:** Add Stamford, Hartford, Waterbury, and Avery Point. The map currently covers Storrs only.

## During and After Meetings

- **Group resources:** Attach an agenda, shared notes, or links to a group.
- **Attendance and feedback:** Let members confirm attendance and give quick feedback to reduce no-shows. Needs careful design so ratings cannot be used to harass students.

## Safety and Privacy (consider for the MVP)

- **Report and block (priority):** Let students report inappropriate groups or users and block individuals. Once real students meet each other, a public app should not launch without this. Needs a moderation owner and a review process.
- **Account deletion and data export:** Let students delete their account and download their data. Student data may fall under FERPA and UConn policy; check requirements when choosing the authentication approach.

## Recommendation

1. Discuss **report and block** as an MVP requirement rather than a stretch goal.
2. After the MVP, start with **recurring groups**, **add to calendar**, **courses on the profile**, and **online and hybrid groups**. Each builds on existing group and profile data.
3. Move items the team accepts into the Stretch Goals checklist in `TODO.md` and assign owners.

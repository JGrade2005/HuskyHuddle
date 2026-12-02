-- Approved campus study locations. This is a migration, not seed data, so the
-- production database receives the same list.
--
-- Team decision (2026-12-01, Trello card 3): the MVP supports two locations,
-- Homer Babbidge Library and the Student Union. Details and coordinates come
-- from docs/design/LOCATIONS.md. After this migration has been applied to
-- production, add or change locations in a new migration instead of editing it.
--
-- Pins are building centres, not entrances. Hours change by semester, so the app
-- links to the official hours page instead of storing times.

insert into public.study_locations (id, name, latitude, longitude, details, hours_url) values
(
  'homer-babbidge-library',
  'Homer Babbidge Library',
  41.80662213, -72.25177137,
  'Plaza level: 24-hour quiet study (P-165), 24-hour study (P-169), and Bookworms Cafe study area. '
  || 'Group study rooms on Levels B and 1 to 4 can be booked ahead. Babbidge Booths on most levels are '
  || 'first come, first served. Quiet floors are Level A and the north side of Level 4. After 8:00 PM '
  || 'the building is open only to the UConn community, by card swipe.',
  'https://library.uconn.edu/?page_id=40600'
),
(
  'student-union',
  'Student Union',
  41.80710994, -72.25470859,
  'Commuter Lounge with study tables, Computer Lounge (printing, charging), Grad Lounge, and pocket '
  || 'lounges on floors 2 to 4. Floor 1 has the Food Court and Student Lounges. Bookable meeting rooms '
  || 'are on every floor. Food court, Dunkin'' and a convenience store.',
  'https://studentunion.uconn.edu/hours-location-parking/'
);

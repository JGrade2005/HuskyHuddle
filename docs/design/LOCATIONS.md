# Initial Campus Study Locations

**Status:** Proposal for team review (Trello card 3, "screens and locations")  
**Feeds:** `src/services/locations.ts`, the `study_locations` table in `docs/planning/SCHEMA.md`, and `GET /api/locations` in `docs/planning/API.md`

## Summary

- Keep the six buildings the prototype already uses. All six are real study destinations, and their pins are within 40 m of the building's OpenStreetMap (OSM) centre.
- **Rename "Oak Hall" to "Susan V. Herbst Hall".** The Board of Trustees renamed it in June 2023. Show "(formerly Oak Hall)" in the picker so students still recognise it.
- Move the Herbst Hall pin to the OSM centre. It is about 36 m off today, the only one close to the 40 m check.
- Record a building plus an optional free-text "spot" (for example "Level 4, north tables"). This is Option A in `docs/ideas/room-locations.md`. Room lists and indoor floor plans stay a stretch goal.
- **Do not add "Laurel Hall".** It is the old name of McHugh Hall, so it would be a duplicate pin.
- ITE is a strong seventh location and appears in the wireframes, but it needs a team decision before it is seeded.

## Location list

Coordinates are WGS84 latitude and longitude. "Current" is the value in `src/services/locations.ts`. "OSM" is the building centroid from OpenStreetMap (Overpass `out center`). "Offset" is the distance between them.

| id (slug) | Display name | Current | OSM centre (way) | Offset | Use |
|---|---|---|---|---|---|
| `homer-babbidge-library` | Homer Babbidge Library | 41.80662213, -72.25177137 | 41.8066446, -72.2517229 ([31432672](https://www.openstreetmap.org/way/31432672)) | 4.7 m | Keep current |
| `student-union` | Student Union | 41.80710994, -72.25470859 | 41.8071130, -72.2547225 ([31545256](https://www.openstreetmap.org/way/31545256)) | 3.0 m | Keep current |
| `herbst-hall` | Susan V. Herbst Hall (formerly Oak Hall) | 41.80767604, -72.25160688 | 41.8074283, -72.2513290 ([221255698](https://www.openstreetmap.org/way/221255698)) | 35.9 m | **Use OSM** |
| `mchugh-hall` | McHugh Hall | 41.80712138, -72.25342337 | 41.8071202, -72.2534230 ([229908432](https://www.openstreetmap.org/way/229908432)) | 0.1 m | Keep current |
| `school-of-business` | School of Business | 41.80573419, -72.25350568 | 41.8059089, -72.2535040 ([627038780](https://www.openstreetmap.org/way/627038780)) | about 20 m | Keep current |
| `gentry-building` | Gentry Building | 41.80856519, -72.25384714 | 41.8085918, -72.2538365 ([548057588](https://www.openstreetmap.org/way/548057588)) | 6.4 m | Keep current |

Candidate, pending a team decision:

| id (slug) | Display name | OSM centre (way) | Why |
|---|---|---|---|
| `ite-building` | Information Technologies Engineering Building (ITE) | 41.8065144, -72.2528595 ([31543203](https://www.openstreetmap.org/way/31543203)) | Between the library and the School of Business. Engineering and computing courses meet here, so CSE study groups will want it. |

## Location details

These are short, student-facing notes for the `details` column. Each one cites its source. Hours change by semester, so the app should link to the official hours page instead of copying times.

| Location | Details for students | Sources |
|---|---|---|
| Homer Babbidge Library | **Plaza level:** 24-hour quiet study (P-165), 24-hour study (P-169), and Bookworms Cafe study area. **Rooms:** group study rooms on Levels B and 1 to 4, bookable ahead. Babbidge Booths on most levels, first come, first served. **Noise:** quiet floors on Level A and the north side of Level 4. **After hours:** after 8:00 PM the building is open only to the UConn community, by card swipe. | [Library location page](https://library.uconn.edu/location/homer-babbidge-library/), [Student study spaces](https://library.uconn.edu/location/homer-babbidge-library/rooms-public-spaces/student-study-spaces), [Plaza floor map, Aug 2025](https://library.uconn.edu/wp-content/uploads/2014/12/FloorMap_Plaza-single.pdf), [Hours](https://library.uconn.edu/?page_id=40600) |
| Student Union | **Spaces:** Commuter Lounge with study tables, Computer Lounge (printing, charging), Grad Lounge, and pocket lounges on floors 2 to 4. **Floor 1** has the Food Court (1), Student Lounges (6 and 7), and the South and North Lobbies (5A, 5B). **Bookable meeting rooms** are on every floor (3, 8, 17, 20, 24, 29, 33). Food court, Dunkin' and a convenience store. **Hours:** about 7:30 AM to 11:30 PM on weekdays during fall and spring. Check the official page, since times change. | [Lounges and open spaces](https://studentunion.uconn.edu/lounges-open-spaces/), [Floor plans and room legend](https://studentunion.uconn.edu/floor-plans/), [Hours, location, parking](https://studentunion.uconn.edu/hours-location-parking/) |
| Susan V. Herbst Hall | Classroom building in the historic core, with 30 classrooms and social science and humanities departments. There is no official study-space page, so groups should name a spot. | [UConn Today, 2023 renaming](https://today.uconn.edu/2023/06/uconn-to-rename-oak-hall-in-honor-of-president-emeritus-susan-herbst/) |
| McHugh Hall | Classroom building (formerly Laurel Hall) with 17 classrooms and two large auditoriums. No published study space. Groups should name a spot. | [UConn Today, McHugh Hall](https://today.uconn.edu/?p=132595) |
| School of Business | Small study rooms throughout the building, according to student reporting. There is no official study-space page. | [The Daily Campus, Oct 2024](https://dailycampus.com/2024/10/11/the-best-non-library-study-spots-for-midterms-2024-edition/) |
| Gentry Building | Home of the Neag School of Education. Room 010 is a Neag-managed quiet room, but general student access is unclear, so the app should not promise it. OSM marks the building wheelchair accessible. | [Neag School of Education](https://education.uconn.edu/?p=168), [Neag room support](https://technology.education.uconn.edu/room-support) |

## Decisions proposed

1. **Picker records a building, plus an optional spot.** This matches the wireframes ("Spot inside", up to 80 characters) and `roomSpot` in `API.md`. Members see the spot on the group card.
2. **Pins mark building centres, not entrances.** Keep the existing caption: "Building-level meeting points, not room reservations or live occupancy."
3. **Details link out for hours.** Store a short description and an hours URL instead of hours text that would go stale.
4. **Accessibility notes stay factual.** Only list accessibility details that UConn or OSM publishes. Nothing beyond that was verified.

## Open questions

- Add ITE as a seventh location for the MVP?
- Should the slug stay `oak-hall` for continuity with saved prototype data, or change to `herbst-hall`? The prototype's `localStorage` groups store the display name, so the rename needs a small migration either way.
- Should Babbidge's 24-hour Plaza rooms appear as their own pin, since they stay open when the rest of the library closes?

## What could not be verified

- The library's weekly hours table did not load in research. Use the hours link.
- UConn's building info pages (`maps.uconn.edu/m/info/...`) currently return 404, so official addresses for Herbst, ITE, Gentry, Business and McHugh came from OSM and UConn news instead.
- Study space inside ITE, Business and Herbst has no official source. Those notes say so.

Research date: 2026-11-17.

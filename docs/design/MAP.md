# Campus Map Decisions: Leaflet and OpenStreetMap

**Status:** Proposal for team review (Trello card 3)  
**Applies to:** `src/components/CampusMap.tsx` and the future production map

## Decision

Use **Leaflet 1.9.4** with **OpenStreetMap's standard tiles** (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) for the MVP. This is what the prototype already does. A class project's traffic is small, and the OSM Foundation allows this use when its tile policy is followed.

Switch to a keyed tile provider if traffic grows, if the app becomes commercial, or if OSM blocks or limits us. Options include Stadia Maps, MapTiler, Thunderforest and Geoapify. See the [raster tile providers list](https://wiki.openstreetmap.org/wiki/Raster_tile_providers). Most need an API key, and some free tiers are non-commercial only.

## Requirements we must meet

Sources: [OSM tile usage policy](https://operations.osmfoundation.org/policies/tiles/), [OSM copyright](https://www.openstreetmap.org/copyright), [OSMF attribution guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines), and [Leaflet licence](https://raw.githubusercontent.com/Leaflet/Leaflet/v1.9.4/LICENSE).

| Requirement | What it means for us | Prototype today |
|---|---|---|
| **Visible attribution** on the map | Show `© OpenStreetMap contributors`, linked to `https://www.openstreetmap.org/copyright`, in a corner of the map. The tile policy says not to hide it "beneath UI, behind toggles, or off-screen". | ✅ Set in `tileLayer` options |
| **Readable on phones** | Do not collapse or auto-hide attribution, even though the general guidelines allow it. The tile policy is stricter. Keep it legible (contrast, size). Floating UI (sheets, buttons) must not cover it. | ⚠️ Check the phone layout once the bottom sheet is built |
| **Referer header** | Browsers send the page as the Referer, which identifies the app. Do not set `referrerpolicy="no-referrer"` on tiles or the page. | ✅ Leaflet default |
| **No bulk download or prefetch** | No scraping, pre-seeding, offline tile packs, or "download area" features. | ✅ None |
| **Respect caching** | Let the browser honour the tile `Cache-Control` and `ETag` headers. Do not add cache-busting query strings. | ✅ |
| **HTTPS and the exact URL** | Use `tile.openstreetmap.org` only. The old `a.`, `b.`, `c.` subdomains may be withdrawn. | ✅ |
| **Configurable tile URL** | The policy recommends being able to change providers without a new release. | ❌ Hard-coded. Proposed: read `VITE_MAP_TILE_URL` and `VITE_MAP_ATTRIBUTION`, defaulting to OSM. |
| **Leaflet credit** | Leaflet is BSD-2. Its default attribution prefix (a "Leaflet" link) can stay. The bundled file keeps the licence header. | ✅ |
| **Max zoom** | The policy sets no max zoom. `maxZoom: 19` is the usual OSM setting. Campus detail looks best at 17 to 18. | ✅ `maxZoom: 19`, start at 17 |

The service has no uptime guarantee and can block clients without notice. The prototype already shows a message when tiles fail and keeps the location buttons usable. Keep that behaviour.

## How the wireframes relate to the real map

- **Markers:** the wireframes' pixel-style markers (square, colour by type, open-spot tag) are built with Leaflet `divIcon`, which `CampusMap.tsx` already uses. No tile changes are needed for the look.
- **Basemap:** the wireframes draw a simplified campus traced from UConn's official campus map, so reviewers can judge the layout without network access. **That drawing is for design review only.** The official map is UConn's copyrighted artwork, so the app does not use it.
- **Pixel campus map (added 2026-11-19):** the app now has a second map style, chosen in Settings, drawn in the pixel style from OSM data instead of the traced artwork. `scripts/build-pixel-map.mjs` downloads the campus area once from the Overpass API and writes `src/services/pixelMapData.ts`. The browser never downloads OSM data or tiles for this style. The map is a produced work from ODbL data, so it shows `© OpenStreetMap contributors` with the same attribution rules as the tiles. Rerun the script when the campus changes in OSM. It is the default style; the street map with OSM tiles is the other option.
- **Indoor floor plans** (`resources/homer_babbidge/`, `resources/student_union/`) remain a stretch goal. Ask the library and Student Union for permission before publishing their floor maps or drawings derived from them.

## Behaviour decisions

1. **Same data for the list and the map.** Both read one response, so counts always agree, as `ARCHITECTURE.md` already requires.
2. **Groups sharing a building get one stacked marker** that opens a picker. This meets the MVP rule that a marker "lets the student select a group when several share a location."
3. **Scroll-wheel zoom stays off** so page scrolling is predictable. Zoom with buttons, pinch, or double-tap.
4. **Keyboard and screen-reader alternative:** every marker has a text label, and the location buttons and group list cover the same actions without the map.
5. **Floor plans zoom the same way (added 2026-12-03).** Each plan sits in a fixed window. Zoom with the buttons under it, a pinch, Ctrl or Cmd with the scroll wheel, or the `+`, `-`, and `0` keys, and drag or use the arrow keys to move. A plain scroll still scrolls the page. Walls, rooms, and tables grow when zoomed; pins keep their size. Room names shrink to fit inside their room, down to 6 px, and are hidden when even that does not fit; they grow back to their normal size as the plan is zoomed in.
6. **Open seating (added 2026-12-03).** Food courts and cafes are full of tables and chairs, so a group can meet anywhere in them: the pin stays where it is put, no table is held, and several groups can share the space at once. Everywhere else a group meets at a table. Open seating is drawn green.
7. **Meeting rooms that are booked ahead are blocked (added 2026-12-03).** A group cannot count on walking into one, so pins there are refused. They are drawn like rooms with a dotted edge.

## Open questions

- Who owns adding `VITE_MAP_TILE_URL`, and should production default to OSM or to a keyed provider from day one?
- Does the team want the pixel basemap (OSM-derived) for launch, or plain OSM tiles?

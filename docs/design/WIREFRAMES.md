# Wireframes, Navigation, and Accessibility Review

**Status:** Draft for team review (Trello card 3, "screens and locations")  
**Related:** `docs/mvp-requirements/mvp.md`, `docs/design/LOCATIONS.md`, `docs/design/MAP.md`

## Where to look

| What | Link | Notes |
|---|---|---|
| Student view | [`resources/ui-demo/site.html`](../../resources/ui-demo/site.html) | The site as a student sees it: sign-in first, no demo bar, and every link and button goes somewhere. Search, "View on map", dropping a marker, profile and style changes, edit and cancel, and sign out all work. Sign in with the test account **dev@uconn.edu** / **0123456789**, or create an account (any `@uconn.edu` email, 10+ character password) and select "I confirmed my email". The test password sits in the page source, so it is for demos only. Data stays in this browser only. |
| Clickable demo | [`resources/ui-demo/index.html`](../../resources/ui-demo/index.html) | One self-contained file. Download it or open it from a local clone in any browser. No build or server needed. A bar at the bottom switches screens. |
| Screen images | [`docs/design/wireframes/`](wireframes/) | PNG exports of every screen. They render directly on GitHub. |
| Design canvas | [Husky Huddle UI canvas](https://claude.ai/artifact/Q12244Lcj6515vtrSqoZhD) | Editable boards with comments. Private until its owner shares it from the canvas's Share menu. |
| Demo source | [`resources/ui-demo/source/`](../../resources/ui-demo/source/) | Board files plus `build-demo.cjs`. Rebuild the demo with `node resources/ui-demo/source/build-demo.cjs resources/ui-demo/source resources/ui-demo/source/sleeping-husky.svg resources/ui-demo/index.html`, and the student view by adding `--site` with `resources/ui-demo/site.html` as the output. |

The demo is a design prototype, not app code. Its sample groups, names and times are fictional, and nothing is saved.

## Screens

| # | Screen | Image | MVP story it covers |
|---|---|---|---|
| 1 | Home: search, today's groups, mini map, marker types | [01-home](wireframes/01-home.png) | Find a group |
| 2 | Campus map: day and time bar, type filters, day list, group card with Join and Leave | [02-map](wireframes/02-map.png) | Find a group, Join, Leave |
| 3 | Drop a marker: create form with live "what others see" preview | [03-new-marker](wireframes/03-new-marker.png) | Create a group |
| 4 | Floor plans, Homer Babbidge Library: seven levels with markers placed in rooms (exploration of a stretch goal) | [04-library](wireframes/04-library.png) | Stretch: indoor maps |
| 4b | Floor plans, Student Union: four floors traced from the Union's public maps, rooms named from its legend (Food Court, Student Lounges, meeting rooms). A building switch moves between the two. The campus map links to it from the Student Union label. Rooms sit on a shared 5 px grid so edges line up. Markers can only go on public study spaces (lounges, lobbies, the Food Court, meeting rooms); hallways, shops, offices and "open to below" atriums refuse them. | [04b-union-floors](wireframes/04b-union-floors.png) | Stretch: indoor maps |
| 5 | Marker states: open, starting soon, live, last spot, full, selected, your own, stacked; the card as seen by classmate, member, full, host | [05-marker-states](wireframes/05-marker-states.png) | Group details, Visibility |
| 6 | Sign in and create account, with UConn-only email, errors, and "check your inbox" | [06-sign-in](wireframes/06-sign-in.png) | Sign in |
| 7 | Profile: display name with inline error, saved and failed-save states, account menu with Sign out, My groups with cancelled and expired | [07-profile](wireframes/07-profile.png) | Edit my profile, Visibility |
| 8 | Group details for the host: edit form, roster for members only, cancel with confirmation | [08-edit-group](wireframes/08-edit-group.png) | Leave (organizer cancels), Group editing |
| 9 | Phone layouts: Discover, Map with bottom sheet, Drop a marker, Sign in | [09-mobile](wireframes/09-mobile.png) | All, on phones |

## Style variants

The demo has four styles, all on the same blue and white identity. Switch them with the **Style** row in the demo bar, or open a link with `?theme=` (for example `resources/ui-demo/index.html?theme=dark#map`). The choice is remembered in the browser.

| Style | What changes | Images |
|---|---|---|
| Classic | The base palette: cool white, navy ink, blue accent, hard navy offset shadows | Every image above |
| Warm | Paper-white backgrounds and warm grey neutrals. Navy, blue and the marker colours stay. | [home, map](wireframes/10-styles-home.png) |
| Dark | Deep navy surfaces, light ink, a lighter blue accent, and darker shadows. Marker colours are lightened so icons stay readable. | [map](wireframes/10-styles-map.png) |
| Ultralight | White surfaces, 1 px light borders, and soft shadows instead of hard offsets | [map](wireframes/10-styles-map.png) |

Every text and background pair in Warm, Dark and Ultralight was checked against WCAG AA (4.5:1). The lowest is Dark's light text on the orange "Live now" chip, at 4.55:1. For the real app, the palettes map one to one onto CSS custom properties, and Dark can follow `prefers-color-scheme`.

## Navigation and layout plan

| | Phone, under 640px | Tablet, 640 to 1023px | Desktop, 1024px and up |
|---|---|---|---|
| Main navigation | Bottom tab bar: Discover, Map, Drop (centre), My groups, Profile | Top bar with tabs, account menu on the right | Top bar: Home, Map, My groups, "Drop a marker" button, account menu |
| Discovery | One column of cards. Search and day chips on top; other filters open in a sheet | Map on top, list below | List beside the map |
| Group details | Bottom sheet over the map; swipe up for full details | Card next to the marker | Card next to the marker |
| Create and edit | Full-screen form, action pinned at the bottom, no tab bar | One column form | Form with live preview beside it |
| Account | Profile tab: profile, My groups, Sign out | Account menu | Account menu |

Rules that apply at every size:

- **Protected pages redirect to sign-in,** then return to the page the student asked for (MVP "Sign in" story).
- **Every screen is reachable by URL.** Group details get their own link so members can open cancelled or expired groups.
- **The list and map always show the same groups** under the same filters.

## Key flow review

| Flow | Steps in the wireframes | Clarity notes |
|---|---|---|
| Sign in | Protected link → sign-in prompt with return note → success returns to the page | A non-UConn address gets a specific error, not a generic one. Create account ends on "Check your UConn inbox" with Resend. |
| Find and join | Home search or Map → pin or list row → card → Join → "You're in" with Leave | The card shows time, place, host, open spots and the viewer's status before joining. |
| Create | Drop a marker → fill form → preview → Drop | The preview removes guesswork about what classmates will see. Capacity says "including you". |
| Leave | Card → Leave | Leave is next to "You're in", so it is visible but not the primary action. |
| Host cancels | My groups → host details → Cancel group → confirmation naming the members affected → Cancelled banner | Hosts cannot leave their own group. The page says so and points to Cancel. |
| Several groups in one building | Stacked marker → picker list → card | Added in this review, because the MVP requires it. |

## Accessibility review

Checked against WCAG 2.2 AA on the wireframes. Fixes made during the review are marked.

| Area | Result |
|---|---|
| Text contrast | All text pairs pass 4.5:1. Lowest: muted text on map background 5.35:1, white on pink badge 4.62:1, glyph on full pin 4.65:1. |
| Non-text contrast | Every pin has a 2px navy outline (13.4:1 against the map), so light fills like orange still meet 3:1 at the edge. |
| Colour alone | Marker types also differ by icon and are named in cards and the legend. "Live", "Full" and "Starting" appear as words, not only colours. |
| Keyboard | Pins, chips, tabs and form controls are real buttons, links and inputs. The group list mirrors the map. **Fixed:** added a Close button to the map card, so it is no longer closed only by re-clicking the pin. |
| Screen readers | Pins have labels such as "Quiet study: Quiet hours, bring headphones, 3 open spots". **Fixed:** the time slider now announces the day and time (`aria-valuetext`), not a minute count. |
| Forms | Every field has a visible label. Errors appear inline with `aria-invalid` and a summary with `role="alert"`. A failed save keeps the student's edits. |
| Dialogs | The cancel confirmation uses `role="dialog"` with a title and description. |
| Touch targets | Buttons and chips are at least 44px tall, or 40px for dense filter chips with spacing around them. |
| Motion | The blinking "live" dot and the husky's "z" animation stop under `prefers-reduced-motion`. The blink is slower than 3 flashes per second. |

To do when building (the wireframes cannot prove these):

- Trap focus in dialogs and sheets, close them with Escape, and return focus to the control that opened them.
- Give keyboard users a way to place a marker on the floor plans. The location picker in the form covers the MVP, since floor plans are a stretch goal.
- Test with a screen reader (NVDA or VoiceOver) and at 200% zoom.
- Keep map attribution readable and uncovered on phones (see `MAP.md`).

## Decisions and open questions

Most of the wireframes follow `mvp.md`. These items go beyond it or conflict with it, and need a team decision:

| Topic | Wireframes show | `mvp.md` or docs say | Question |
|---|---|---|---|
| **When a group leaves the map** | Running groups stay on the map ("Live now") and can be joined. They come off at their end time, or 2 hours after start if no duration is set. Groups starting within 2 hours show as dashed markers. | A meeting expires at its **start** time; join and leave close then. | Keep expiry at start for the MVP, or allow late joins until the end? This changes the API and schema rules. |
| End time | Optional "roughly how long?" with a 2-hour default | Form asks for start only; `LOG.md` lists end time as open | Store an end time, a duration, or neither? |
| Marker types | Quiet study, Group discussion, Exam review, Homework help | Not in the data model | Add an optional `type` column? |
| Group editing | Host can edit title, course, spot, note, and size (not below current members). Day, time and building stay fixed. | Editing is listed as open in `LOG.md` | Allow editing time or place after people join? If so, notify members? |
| Profile fields | Display name required; major, year and bio optional | Display name is enough for launch | Show major and year on cards? |
| Sign-in | UConn email and password with email confirmation; NetID sign-in noted as planned | `TECH_STACK_DECISIONS.md` | Unchanged; depends on UConn SSO approval |
| Day and time browsing | The map shows one moment, chosen with day buttons and a slider | Discovery filters by time | Keep the slider, or use simpler "Today / This week" filters for the MVP? |

Other notes:

- The wireframe basemap is traced from UConn's official campus map for review only. Production uses OpenStreetMap tiles (`MAP.md`).
- "Oak Hall" is shown as "Susan V. Herbst Hall (formerly Oak Hall)" per `LOCATIONS.md`.

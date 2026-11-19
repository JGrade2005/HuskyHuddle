# Classic screenshot comparisons

See [the fidelity review](../CLASSIC-FIDELITY.md) for the discrepancy checklist,
implementation decisions, test results, and unsupported prototype interactions.
The screenshots contain fictional accounts and browser-local test groups.

Prototype and app desktop captures use a 1280px viewport. Phone app captures use
390px; compare them with the individual phone frames in the supplied
[original mobile board](../wireframes/09-mobile.png). Review-only indoor layouts
and alternate themes remain in the original wireframe folder.

| Page | Classic prototype | React desktop | React phone |
| --- | --- | --- | --- |
| Discover | [Reference](reference-home.png) | [App](app-home-desktop.png) | [App](app-home-mobile.png) |
| Campus map | [Reference](reference-map.png) | [App](app-map-desktop.png) | [App](app-map-mobile.png) |
| Selected map group | [Reference](reference-map.png) | [App](app-map-selected-desktop.png) | [App](app-map-selected-mobile.png) |
| Create Group | [Reference](reference-create.png) | [App](app-create-desktop.png) | [App](app-create-mobile.png) |
| Group details / host | [Reference](reference-details.png) | [App](app-details-desktop.png) | [App](app-details-mobile.png) |
| Edit group | [Host board](../wireframes/08-edit-group.png) | [App](app-edit-group-desktop.png) | [App](app-edit-group-mobile.png) |
| Profile | [Reference](reference-profile.png) | [App](app-profile-desktop.png) | [App](app-profile-mobile.png) |
| Edit profile | [Reference](reference-profile.png) | [App](app-edit-profile-desktop.png) | [App](app-edit-profile-mobile.png) |
| My Groups | [Profile sidebar](reference-profile.png) | [App](app-my-groups-desktop.png) | [App](app-my-groups-mobile.png) |
| Sign in | [Reference](reference-sign-in.png) | [App](app-sign-in-desktop.png) | [App](app-sign-in-mobile.png) |
| Sign up | [Reference](reference-sign-up.png) | [App](app-sign-up-desktop.png) | [App](app-sign-up-mobile.png) |

Additional states: [building picker](app-map-stack-picker.png),
[filled creation form with 50 seats](app-create-filled-desktop.png),
[filled phone form](app-create-filled-mobile.png),
[editing](app-edit-group-filled-desktop.png),
[cancel confirmation](app-cancel-mobile.png),
[cancelled history](app-my-groups-cancelled-mobile.png), and
[tile-error fallback](app-map-tile-fallback-mobile.png).

The prototype includes fictional live meetings, marker types, indoor spots, and
biographies. The React UI retains the existing MVP fields and start-time expiry;
it does not manufacture unsupported data to copy those examples. The OSM basemap
is intentionally different from the review-only campus artwork. The app keeps
direct join/leave actions on discovery cards, so rows can be taller than the original
home's map-only action rows. Static reference controls are identified as planned.

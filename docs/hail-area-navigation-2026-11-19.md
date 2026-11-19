# Dashboard hail-area navigation — November 19, 2026

## A. Scope and changed files

Preview-only repair of dashboard hail navigation and multi-area selection. No production publish, database migration, production write, provider purchase or role/access change occurred.

- `src/routes/_authenticated/dashboard.index.tsx` — company-area filtering, Hail Affected Areas panel, overview and feed states.
- `src/routes/_authenticated/dashboard.storm.tsx` — shared report selection, deep-link reselection and in-page report focus.
- `src/components/app/StormMap.tsx` — camera/layer preservation and selected point/detection-bounds highlighting.
- `src/components/app/StormWatch.tsx` — explicit radar loading/stale state.
- `src/components/app/OfficialStormFeed.tsx` — passes the complete selected report, not only coordinates.
- `src/lib/storm-activity.ts`, `src/lib/storm-focus.ts` — stable area/event identity, adjacent-cell grouping, overview bounds and shared focus construction.
- `src/lib/hail.functions.ts` — reuses the same company-area radius constant.
- Focused tests and `roadmap.md` updated.

## B. Live feed and production evidence

Read-only checks ran against `https://newlook.stormbuddy.co` and official NOAA files around 00:10–00:22 UTC on November 19. The diagnostic browser's per-device company map center was Washington, DC; the live MRMS query covers the configured company-center radius of 250 miles.

- NOAA SPC today file: HTTP 200, last modified November 18 at 23:58:48 UTC; zero hail rows.
- NOAA SPC yesterday file: HTTP 200, last modified November 18 at 23:55:48 UTC; one hail row, 1.00 inch near 2 W Hollywood, Broward County, Florida at 04:10 UTC on November 18. It is outside the diagnostic company area and is no longer mixed into that area's dashboard alerts.
- NOAA MRMS company-area feed: 12 fresh cells, source/reference time November 18 at 23:30 UTC. The corresponding read-only tile query found five populated tiles, all with that source time and zero stale tiles. No current company-area SPC hail report was present.
- The existing production aggregate click opened the correct radar event URL and Selected storm card. Its fitted camera remained at zoom 7 after 19 seconds. Thus that one live aggregate path worked in the diagnostic; the missing multi-area selection and weaker report/list reselection behavior were repaired in preview.
- Preview grouping produced seven separately selectable radar areas from the 12 real cells. Grouping is adjacent-cell navigation only.

## C. Implemented behavior

- A specific dashboard area opens the same stable event ID, source time and day, enables its relevant layer, and fits supplied radar detection bounds or centers/zooms a ground-report point.
- View all fits every valid report point/detection bound. A single ground report remains a point; no polygon is inferred.
- Adjacent MRMS cells are grouped into selectable areas with deterministic identities. Spotter reports remain separate and show supplied city/county/state labels. Radar entries show factual cell coordinates or adjacent-cell counts because no city label is known.
- The clickable Hail Affected Areas panel shows hail size, report/source time and up to 30 areas, largest first; its overview still fits all areas. Loading, empty, stale and unavailable states are distinct. Partial available data stays listed with a warning.
- Default company/lead fitting cannot override an active selected storm. Map sizing is invalidated before focus fitting, and radar/report/warning layers are restored when their event is selected.
- Radar bounds use a dashed selection outline labeled as detection/camera bounds, not a storm track or damage footprint. Ground points use a ring.
- Official feed, Largest hail and lead-hit report actions now use the same selected-event path and can reselect an event with a fresh camera request.

## D. Verification actually run

- Full suite: **924/924 tests passed in 119 files**.
- Focused storm/radar suite: **42 passed** before the final stale-state case was added; the final full suite includes all 13 storm-activity tests.
- TypeScript: `oj typecheck -b --noEmit` passed. `git diff --check` passed.
- Preview build entries reported `build OK` through the final edit cycle.
- Signed-in preview browser checks: Modern desktop list and individual radar selection; exact event ID/source detail; zoom 12 unchanged after a 12-second late-load check; real SPC Hollywood point at zoom 12; in-page point reselection; seven-area overview; Workbench desktop/mobile; Modern mobile; no horizontal overflow and no browser page errors.
- Mobile panel remains above the radar timeline, scrolls its own list and keeps View all reachable.
- Tests used pure synthetic fixtures. Browser weather checks used read-only real NOAA data; no synthetic live event was inserted into production.

## E. Data and provenance

NOAA SPC preliminary ground reports remain points. NOAA MRMS remains a rolling 24-hour maximum radar estimate. RainViewer remains past precipitation radar. These sources are not blended into damage claims. No neighborhood, city, county, swath, footprint, observation or accuracy was invented. Bounding rectangles are explicitly camera/detection bounds, not verified damage geometry.

## F. Security and tenant isolation

No authentication, membership, role, RLS or server-write behavior changed. Existing authenticated weather functions and company-local map-center preference remain in use. No PII was logged or added to weather deep links.

## G. External actions

No emails, messages, invitations, orders, charges, geocoding writes, production data changes, deployments or provider configuration changes occurred.

## H. Release status

The patch and this report are committed in preview. Production was deliberately not published because the branch contains unrelated accumulated changes and this request prohibited bundling them into a production release. No migration is needed.

## I. Remaining limits

- Radar areas have no authoritative city/neighborhood labels from the current feed; coordinates and cell counts are shown instead of guessing or issuing a batch of reverse-geocoding requests.
- The panel displays the 30 largest areas for usability; View all fits every valid area.
- Production behavior remains unchanged until an authorized selective publish. The verified preview evidence does not claim that the new panel is already live.

## J. Owner action

Review the preview dashboard's Hail Affected Areas panel. If approved, use a selective release containing this storm-navigation patch rather than publishing unrelated accumulated work.

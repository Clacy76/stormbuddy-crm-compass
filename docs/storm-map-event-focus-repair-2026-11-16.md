# Storm-map tile and event-focus repair — November 16, 2026

## Root causes

1. **Unsupported radar tiles:** `StormMap.tsx` requested native RainViewer tiles through zoom 12. Live provider probes on November 16 returned transparent tiles at zoom 6 but HTTP-200 PNG images reading “Zoom Level Not Supported” at zooms 8–14. Because these are successful image responses, the ordinary tile-error handler did not prevent the grid of warning images.
2. **Lossy event navigation:** the Command Center badge carried only point/zoom/relative day. Event identity, source, validity/observation time, and cell or aggregate bounds were discarded. A multi-cell company-area radar detection therefore looked like one generic point.
3. **Substituted radar coordinates:** customer radar alerts used the property coordinates rather than the matched MRMS cell, so “View affected area” could open the customer’s city instead of the detection.
4. **Focus competition:** generic home/pin positioning remained the no-link fallback, scrolling used a timer, radar autoplay continued, and resize invalidation could pan the map. Denver was not a universal hard-coded storm default; it could be saved-home/CRM context exposed by missing event focus.

## A — Changes

- Capped RainViewer at **native zoom 7**, allowing Leaflet to overzoom those real tiles through map zoom 19. The weather key discloses this enlargement. Existing provider/network failure and stale-frame states remain.
- Preserved `event`, `source`, `kind`, `at`, `title`, absolute/relative `day`, and validated bounds in storm deep links. Invalid coordinates, malformed/reversed bounds, unsupported source/kind, invalid timestamps, and excessive zoom are rejected or bounded.
- Added a selected-storm source/time card and a focus ring for point reports only. Bounds-based radar aggregates and warnings get no synthetic center marker. Focus waits for the existing lazy map bundle, scrolls after map readiness, enables the selected report filter without hiding other warning types, and pauses autoplay.
- Multi-cell radar badges are explicitly labeled as company-area aggregates and fit only the actual detected cell bounds. Single radar cells retain their exact 0.01° bounds; spotter reports remain points. No storm track, damage footprint, or neighborhood polygon is inferred.
- Radar customer alerts now retain the actual largest nearby cell coordinates, while the property remains context.
- NWS “View affected area” computes the center from all official polygon vertices and fits the supplied geometry bounds; existing polygons/holes and expiry filtering remain unchanged.
- ResizeObserver work is animation-frame-coalesced and calls `invalidateSize({ pan: false, animate: false })`; no resize refit loop was added.

## B — Reused components

Reused the existing Leaflet `StormMap`, RainViewer past-frame catalog, NOAA MRMS cells, SPC reports, NWS polygons, `StormWatch`, dashboard badge, and storm route. No second map, weather provider, paid service, or fabricated swath was introduced.

## C — Database changes

None. No migrations, weather records, CRM records, roles, or tenant settings were changed.

## D — Integrations

RainViewer remains the precipitation source with its existing host/path validation and exact past-frame timestamps. Live probes established the current zoom-7 native limit. NOAA MRMS/SPC/NWS source semantics remain separate.

## E — Tests and evidence

- `bunx vitest run src/lib/storm-focus.test.ts src/lib/storm-activity.test.ts src/lib/radar.test.ts src/lib/hail-cells.test.ts src/lib/storm-sources.test.ts src/test/storm-watch.test.ts`: **42/42 passed**.
- Coverage includes non-Denver report identity/time/date, exact radar-cell bounds, aggregate bounds, invalid inputs, native zoom 7, actual-cell-versus-property selection, and NWS geometry-center/bounds fixtures.
- `oj typecheck -b --noEmit`: **passed**.
- `git diff --check`: **passed**.
- Preview build at 2026-11-16 21:47:26 UTC: **build OK**.
- Direct provider probes: zoom 8–14 returned the unsupported-zoom image; the final repaired signed-in run made **103 radar requests, maximum native zoom 7**, with no unsupported-placeholder grid.
- **Actual Command Center badge clicked:** opened `/dashboard/storm` for a real company-area aggregate of **11 MRMS cells**, maximum **0.90″**, validity **2026-11-16 21:30 UTC**, bounds **41.20,-78.13 to 42.75,-73.72**. The map fitted that region (Binghamton-area center, not Denver), requested the target basemap tile, displayed the selected source/time card, and paused playback.
- Same-URL reload preserved the event card, filters, coordinates, source/time, and bounds. Manual pan plus sidebar resize was visually checked; the selected event was not automatically refitted.
- Modern light, Workbench dark, collapsed-sidebar, and 390×844 mobile render checks passed with **zero browser page errors**.
- Earlier labeled fixture verified a non-Denver Santa Cruz point at zoom 12; the final badge evidence above uses actual live data, not that fixture.

## Changed files

- `src/components/app/StormMap.tsx`
- `src/components/app/StormWatch.tsx`
- `src/routes/_authenticated/dashboard.index.tsx`
- `src/routes/_authenticated/dashboard.storm.tsx`
- `src/lib/radar.ts` and `src/lib/radar.test.ts`
- `src/lib/storm-focus.ts` and `src/lib/storm-focus.test.ts`
- `src/lib/storm-activity.ts` and `src/lib/storm-activity.test.ts`
- `src/lib/hail-cells.ts` and `src/lib/hail-cells.test.ts`
- `src/lib/hail.functions.ts`
- `src/lib/noaa.ts`
- `src/lib/AGENTS.md`
- `roadmap.md`

## F — QC

**PASS in the authenticated preview for the actual badge, deep-link/reload, radar zoom, resize, style, and mobile paths listed above.** No production release is implied.

## G — Known issues / not verified

- RainViewer detail is intrinsically limited to native zoom 7, so close-up radar is enlarged/blurred rather than falsely presented as higher-resolution data. The key states this explicitly.
- MRMS is a rolling 24-hour maximum estimate, not a historical storm track or observed damage. A refreshed live layer can change while the selected card preserves the clicked validity time.
- No active NWS “View affected area” button was present during the final live-data run. Its focus math and missing-geometry behavior passed fixtures, and existing polygon rendering was inspected, but a current live-warning click was not observed.
- Physical devices and published production were not tested.

## H — Breaking risks

Moderate and limited to shared storm navigation/map behavior. Old coordinate/day-only links remain accepted. Database, provider credentials, permissions, customer records, and other CRM routes were not changed.

## I — Release readiness

**Preview-ready for Curtis’s review; NOT PUBLISHED.** Preview: `https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app/dashboard/storm`. Published `https://newlook.stormbuddy.co` remains unchanged.

## J — Next action

Review the actual hail badge in the preview and publish only with Curtis’s approval. After release, repeat the badge/deep-link smoke check and, when an active NWS polygon warning is available, click “View affected area” once to confirm the live geometry path.

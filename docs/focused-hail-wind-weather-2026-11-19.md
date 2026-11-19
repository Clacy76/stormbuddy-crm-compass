# Focused Hail/Wind weather modes — November 19, 2026

## A. Scope and changed files

Preview-only follow-up to committed hail-area navigation repair `7fdbcd9`; that work is preserved. No production publish, migration, production data write, role change or unrelated feature change occurred.

- `src/components/app/StormMap.tsx` — focused layer visibility, typed report filtering, Hail/Wind layer controls, Show All Weather and precipitation timeline/autoplay suppression.
- `src/routes/_authenticated/dashboard.storm.tsx` — route-controlled modes, report-list selection, validated history links and unrelated-control hiding.
- `src/lib/storm-weather.ts` and test — pure mode, report-kind and prior-layer restoration rules.
- `src/lib/storm-focus.ts`, `src/lib/storm-activity.ts` and tests — validated `weather=hail|wind|all` deep links, including affected-area overviews.
- `roadmap.md` and this report.

## B. Implemented weather modes

- Hail focus fits/highlights the selected event and shows NOAA MRMS hail estimates plus hail SPC report points only. Precipitation radar, wind/tornado reports and NWS warnings are hidden.
- Wind focus fits/highlights the selected wind report and shows wind SPC report points only. Precipitation radar, MRMS hail, hail/tornado reports and NWS warnings are hidden.
- Dashboard hail alerts, every affected-area row/overview, official report-list Locate actions, Largest hail/lead-hit actions, top Hail/Wind controls and the map layer panel's Hail only/Wind only buttons use the same behavior.
- Tornado/warning/min-hail controls that are irrelevant to the current focused mode no longer appear active; Wind focus explains that other weather is hidden.

## C. Show All Weather and history

Show All Weather restores the actual prior map checkboxes rather than forcing every layer on. Route-level report/geography/warning choices also remain intact during focus. The selected event may remain highlighted while all weather is restored.

Validated search state is the source of truth when present. This fixed a reproduced Back-button defect where the URL returned to Wind but duplicate component state remained All. In-page selections now create history entries; Back/Forward restored Hail, Wind and All correctly in browser checks. Historical report selection also preserves the actual displayed date instead of reverting to Today.

## D. Verification actually run

- Full suite: **929/929 tests passed in 120 files**.
- Focused mode/deep-link tests: **26 passed**; the earlier storm/radar set totaled **44 passed**.
- TypeScript and `git diff --check` passed.
- Browser acceptance passed in Modern and Workbench: dashboard Hail Affected Areas → selected real MRMS area → real NOAA wind report → Show All Weather.
- The selected historical ground report was NOAA SPC wind damage near Lewis, Iowa at 41.31, -95.08, observed May 21, 2024 at 12:19 UTC. Its URL and selected card retained `day=2024-05-21`, `kind=wind`, `weather=wind`, source identity and point geometry.
- Custom prior choices test: precipitation on, hail estimates off, reports on and warnings off remained exactly those values after Hail → Wind → Show All.
- The map panel's own Hail only/Wind only buttons passed; Satellite + labels and the CRM pin count remained unchanged.
- Back/Forward passed for layer-only and selected-event journeys. No browser page errors occurred.

## E. Flash and late-load behavior

Focused mode is known on the first render from the validated deep link. Precipitation visibility is false before Leaflet/catalog initialization, its timeline is absent and autoplay cannot restart in Hail/Wind mode. Browser checks found zero `.radar-vivid` tiles after a 2.5-second late-load wait on dashboard/remount entry. Existing selected-event camera and default-recenter guards are unchanged.

## F. Preserved geography and provenance

Basemaps, street labels and non-weather CRM pins are independent of focused weather visibility. Report points remain fixed-size observations; MRMS cells/bounds remain estimates/camera geometry, never inferred damage footprints. No report, footprint, hail size, wind speed, location or warning was invented.

## G. Security and external actions

No authentication, membership, RLS, server function, API credential or weather-ingest behavior changed. No emails, messages, orders, charges, notifications, production writes or provider configuration changes occurred.

## H. Release status

This patch is committed in preview. Production was not published, avoiding unrelated accumulated changes. No migration is required. The production site therefore does not yet include these focused-mode changes.

## I. Remaining limits

Wind is an SPC ground-report layer, not a modeled wind-swath or wind-footprint product. Hail focus includes both estimated MRMS cells and preliminary report points, each retaining its existing source typing. Verification used real read-only NOAA data; no live synthetic weather was inserted.

## J. Owner action

Review Hail → Wind → Show All Weather in preview. A later production release should selectively include this commit and the preceding hail-navigation commit rather than unrelated accumulated work.

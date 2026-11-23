# CRM measurement Google satellite repair — November 23, 2026

## Scope

Storm Buddy CRM Compass → Leads → lead overview → Roof measurements → Open measurements. This change is limited to the CRM's saved-measurement imagery and geometry presentation. The separate Buddy Scope project was not edited.

## Exact root cause

Two independent defects combined to produce the reported blank preview:

1. **The geometry panel was not an imagery request.** The earlier provider-rights change replaced its Google map with placeholder text while retaining the SVG geometry. Therefore enlarging that panel enlarged only the placeholder and outlines; it could never display satellite imagery. The temporary separate property-picture panel subsequently used a keyless Google embed rather than the project's configured supported Maps JavaScript pathway.
2. **The saved geometry used the wrong display center.** Google Solar planes and suggested panel positions are anchored to `source_building_center`, but the report projected them around the geocoder's `lat`/`lng`. In Tiffany Antony's saved report those are different locations: building center `32.9374765,-96.4341811`, geocoder `32.9390085,-96.4337735`, roughly 170 meters apart. At zoom 20, that put all three roof shapes outside the 640×480 geometry viewport. The saved coordinates and roof calculations were not wrong.

The checked saved report is `22aa5f4d-c6f3-4e8c-a66f-eb225add0c47`, status `done`, provider `Google Solar API (Buddy Scope engine)`. It has no uploaded visual-source override, so the Google visual-only source remains applicable. Independent uploaded-ortho reports still exclude Google imagery.

## A — Changes

- Replaced the measurement's temporary keyless picture embed with the supported Maps JavaScript API using the existing configured managed browser authorization and tracking channel.
- Added an actual interactive satellite map, initially zoom 20, centered on the saved Solar building center when valid and otherwise on the saved property coordinates.
- Enabled Google's real pan, wheel, +/− and full-screen controls. Disabled POI clicks, hid POI styling, omitted a map ID, and added no markers, roof outlines, tracing, uploads or other geometry overlays.
- Preserved Google's native logo, copyright and imagery attribution.
- Added explicit loading, tiles-ready, provider-error and no-tiles-returned states. Recoverable loading failures have Retry. A map that returns no tiles offers Retry, a wider zoom-18 view and Open in Google Maps. Authorization rejection remains distinct and actionable rather than repeatedly retried.
- Corrected geometry and suggested-panel display centering to use the same saved building center. Moved the geometry-only explanation outside the zoom canvas so zoom now enlarges only actual roof geometry there.
- Preserved existing saved records, source provenance, imagery dates, building-review status, roof totals, adjustment math, tracing restrictions and uploaded-imagery isolation.

## B — Reused

The existing lead route and `RoofMeasure` report, existing `loadRoofGoogleMaps` async callback loader, existing managed Google Maps connection, existing Solar coordinates and plane geometry, existing `react-zoom-pan-pinch` geometry controls, and existing source-selection rules were reused. No substitute or synthetic imagery was introduced.

## C — Database and records

No migration, schema change, record write, measurement recalculation, provider-order action or stored-image change occurred. Browser verification was read-only.

## D — Integration and authorization

The workspace's **Google Maps Platform (Managed by Lovable)** connection is linked and accessible. The browser key and tracking ID are referenced only through their existing public environment variables; neither value was read into output or stored in this document.

The existing loader intentionally rejects `newlook.stormbuddy.co` before making a managed-key request because that managed key is restricted to Lovable origins. This fix does not alter that restriction. The custom domain needs a customer-owned browser key configured for that domain before this Maps JavaScript view can render there. No key, referrer, billing or connector setting was changed.

## E — Verification performed

- 38 focused tests passed for satellite configuration, building-center selection, loading readiness, recoverable retry, no-tiles/wider-view behavior, loader failures and unchanged roof math.
- Final full suite: **144 files / 1,076 tests passed**.
- TypeScript check passed. Preview build log reported **build OK** after the final edits.
- Signed-in read-only browser path: Tiffany Antony lead overview → **View full measurement report**.
- Confirmed saved total **1,343 sq ft**, geometry-only explanation, all **3** roof shapes visible and centered, and zero unexpected page errors.
- Google requests were deliberately blocked during the sandbox browser check. Confirmed the supported `maps.googleapis.com/maps/api/js` request was attempted, the measurement added no keyless embed request, the provider error preserved the report, and Retry issued a second supported loader request.
- Component tests used a fake Map only to verify application behavior; no fake image was used in the app or browser report.

## F — QC status

**Application logic, saved lead path, geometry centering, error/retry behavior, tests, types and preview build: PASS.**

**Actual Google tile rendering in the sandbox: NOT VERIFIED.** Live Maps rendering and live API testing are not supported by this agent sandbox, so no claim is made that Google returned real tiles here. An authorized-origin user acceptance check is required.

## G — Changed files

- `src/components/app/GooglePropertyPictures.tsx`
- `src/components/app/GooglePropertyPictures.test.tsx`
- `src/components/app/RoofMeasure.tsx`
- `src/lib/google-property-imagery.ts`
- `src/lib/google-property-imagery.test.ts`
- `roadmap.md`

## H — Remaining limitations

- Maps JavaScript does not reliably expose whether absent satellite tiles are caused by coverage, a slow connection or a tile failure. The UI keeps this **no tiles arrived** state separate from a definite script/key rejection and honestly names both possibilities rather than inventing a coverage diagnosis.
- After a successful first tile load, Google owns subsequent map coverage messages and attribution. The app does not suppress them.
- The displayed Solar imagery date remains associated only with the numerical roof scan, not necessarily the satellite map's capture date.
- Actual satellite rendering, property-center visual acceptance and zoom require validation on an authorized preview/deployed origin.
- The existing managed-key custom-domain restriction remains unresolved and cannot be fixed by publishing this code alone.

## I — Release

Preview-only source change. No publish, production deployment, billing change, credential change or unrelated feature release occurred. The live domain remains unchanged until separately authorized publication and valid custom-domain Google authorization.

## J — Next action

Open the authorized Lovable preview, select Tiffany Antony's saved measurement, and confirm Google satellite tiles appear centered on the building and that Google's pan/zoom controls work. For `newlook.stormbuddy.co`, configure an authorized customer-owned browser key before separately approving publication.

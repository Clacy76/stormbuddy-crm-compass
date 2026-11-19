# Storm Buddy 2.0 weather source and map audit

**Audit:** 2026-11-19, approximately 03:55–04:22 UTC  
**Scope:** current Storm Buddy 2.0 ingestion, history, storm map, dashboard affected areas, event navigation and weather-layer focus  
**Release state:** preview only; no production publication and no Cloudways changes

## A. Changes

1. **MRMS product/grid fail-closed validation.** The GRIB2 decoder now verifies NOAA's observed MESH product identifiers, 7000 × 3500 grid, origin, 0.01° scan orientation, PNG dimensions/bit depth, chunk lengths, row filters and complete row count. It rejects a changed, truncated or wrong product instead of shifting cells or inventing values.
2. **Archive retries and time provenance.** Only an authoritative HTTP 404 is recorded as a missing archive day. HTTP 500s, network failures, corrupt products and reference-time mismatches remain retryable; status-write failures are no longer ignored. Archive URLs and source time share one noon-to-noon UTC convective-day calculation.
3. **Malformed observations and geography.** Blank/out-of-range SPC, Mesonet and NCEI coordinates are rejected instead of becoming `(0,0)`. A malformed NWS ring is omitted as a ring rather than deleting vertices and silently redrawing the official boundary. Historical coordinate inputs now enforce valid latitude/longitude ranges.
4. **Honest affected-area labels.** MRMS groups use cell counts and factual center coordinates. No city, county or state is inferred from a filename or nearest-place guess. Provider-supplied SPC place/county/state labels remain unchanged.
5. **Event identity and stale geometry repair.** Selecting a new report now removes every previous event field before applying the new deep link. A real hail-area → wind-report journey previously retained the hail bounds; it now retains only the wind report point. Deep-link weather mode is included in effect dependencies.
6. **Evidence wording.** Focus cards explicitly distinguish spotter points, report bounding boxes, radar detection bounds and NWS warning bounds. None is described as a measured storm track or verified damage footprint.
7. **History resilience.** NCEI radar history still loads if reverse geocoding or Iowa Mesonet local reports fail. Stored MRMS read/coverage errors no longer disappear silently; the UI shows an explicit warning and does not suppress NCEI results for unreadable MRMS days. Local-report and NCEI timestamps now use the same noon-to-noon UTC convective day as MRMS rather than a fixed UTC−6 offset.
8. **Legacy handoff removal.** The Storm page no longer links to `app.stormbuddy.co/login`; it keeps an internal “Focus my company area” action. The source footer now names the address-history providers as well as the current feeds.

## B. Reused components

Reused the existing NOAA/RainViewer clients, MRMS GRIB/PNG decoder, `hail_live`/`hail_tiles` storage, authenticated server functions, managed hail schedules, `StormMap`, `OfficialStormFeed`, dashboard hail cards/list, URL deep links, Leaflet camera controls and Modern/Workbench appearance system. No replacement weather provider, paid service or duplicate map was added.

## C. Actual 2.0 sources and observed state

| Purpose | Actual source/path | Audit evidence |
|---|---|---|
| Rolling 24-hour modeled hail | NOAA MRMS `MESH_Max_1440min.latest.grib2.gz` → `src/lib/mrms.ts` → authenticated `getLiveHail` → `hail_live` | Direct HEAD returned 200 at 04:13 UTC; downloaded product decoded successfully with reference time **2026-11-19 04:00 UTC**, 45 tiles and 2,712 cells ≥0.50″. Database later showed the same 04:00 source and 45 tiles. |
| Daily historical modeled hail | NOAA MRMS S3 archive `CONUS/MESH_Max_1440min_00.50` → `hail_tiles`, `hail_ingest` | 203,918 stored tiles and 748 status rows at the initial read. Days 2024-10-31 through 2026-11-17 were `v2`; zero `missing` rows. Latest archive status update was 2026-11-18 13:00:01 UTC, consistent with day 17's noon-UTC file on day 18. |
| Ingestion schedule | Managed `/api/public/jobs/hail-ingest` | Active `hail-live` every 5 minutes and active `hail-backfill` every minute were listed. This confirms registration and observed updates, not guaranteed future delivery. |
| Current ground reports | NOAA SPC preliminary CSV, today/yesterday convective-day files, fetched at request time | At 04:11 UTC the current CSV returned 200, last modified 03:58:07 UTC; two wind reports were available and no hail rows in that response. |
| Active official warnings | `api.weather.gov/alerts/active` plus point forecast | At 04:11 UTC the active endpoint returned 200; feed updated 04:08:45 UTC and contained two Flash Flood Warnings. These are unrelated to hail/wind-only focus and are hidden in those modes. |
| Past precipitation radar | RainViewer public catalog, past frames only, rendered client-side | At 04:11 UTC the catalog returned 200 with 13 past frames, latest 04:10 UTC. No forecast frame is presented as an observation. |
| Address local-report history | Iowa Environmental Mesonet archive of NWS local storm reports | Separate from MRMS and NCEI. State lookup failure now produces a warning without blocking NCEI. |
| Address radar-signature history | NOAA NCEI SWDI `nx3hail`, 31-day request windows | Separate radar-signature evidence; it is not a spotter report or damage footprint. Readable full-map MRMS days replace these rougher points only after successful MRMS reads. |
| State identification for history | Nominatim reverse geocode | Used for selecting the Mesonet state archive, not for inventing radar-area place labels. |
| Basemaps/labels | Esri terrain/street/imagery/reference layers and OpenStreetMap | Basemap and street labels stay visible in focused weather modes; they are not weather evidence. |

A live signed-in preview read showed **17 company-area MRMS cells**, grouped into **11 affected areas plus one overview link**, with source time 04:00 UTC and maximum 1.10″. These were actual stored radar estimates, not fixtures.

## D. Legacy Cloudways assessment

- The audited 2.0 weather path does **not** read legacy Laravel `HailMapsController`, `hail_DD_MM_YY_Texas.json`, decoded legacy GeoJSON, `app.stormbuddy.co` weather endpoints or Cloudways files.
- Therefore the user-supplied legacy filename/state and convex-hull defects are **not the source of the current 2.0 MRMS polygons/cells**. No legacy file was relabeled, dropped, migrated or modified.
- One non-weather legacy login handoff was found on the 2.0 Storm page and removed. NOAA NCEI is an active external history API, not a legacy local-file dependency.
- Legacy scheduler status remains unresolved exactly as supplied; this audit makes no claim that the legacy pipeline is alive or dead.

## E. Integrations and data changes

No new integration, credential, paid provider, role grant or external action. No migration was required or applied. Database access was read-only; no ingestion job was manually triggered and no weather rows were written by the audit. Cloudways, emails, supplier orders and production deployment were untouched.

## F. Verification

- **944/944 project tests passed** across 122 files.
- **60/60 focused weather tests passed** before the full run.
- `oj typecheck -b --noEmit`: **passed**.
- Preview build: **build OK** at the latest observed entry.
- Real downloaded NOAA product: decoder passed with the verified product/grid and complete raster.
- Signed-in desktop browser: real dashboard affected-area row → selected MRMS area; hail-only hid precipitation, wind/tornado reports and NWS warnings; wind-only hid hail/precipitation/unrelated warnings; Show All Weather restored layers; Back/Forward restored mode and selected event.
- Real NOAA wind report: correct fixed point at the report coordinates, no stale hail bounds in the final URL, and explicit point-only wording.
- Modern and Workbench passed; mobile Workbench at 390 × 844 had no horizontal page overflow. No browser page errors or same-origin HTTP errors occurred.
- Screenshots were inspected for the affected-area list, MRMS bounds focus, wind point and mobile layout. They are test artifacts, not published website imagery.

## G. QC status

**PASS for the scoped preview implementation and the checks above.** Production behavior is **NOT VERIFIED** because this branch was not published. Long-term provider availability, future scheduled runs and every historical day were not exhaustively tested.

## H. Known issues and limitations

1. Live MRMS replacement still deletes and reinserts in batches rather than one atomic database transaction; concurrent workers could theoretically interleave. Historical tile upserts similarly are not a single atomic replacement. Correcting that requires a separately reviewed database migration.
2. MRMS cells and grouped detection bounds are modeled estimates, not measured hail swaths or damage extents. SPC points are preliminary reports; NWS polygons are warning areas. None verifies roof damage.
3. Historical results depend on external Nominatim, Mesonet, NCEI and stored-MRMS availability. Warnings now expose partial/unavailable evidence instead of implying an all-clear.
4. Active schedules and fresh source timestamps are point-in-time observations, not a guarantee against future provider or scheduler outages.
5. Stricter product/grid checks intentionally fail closed if NOAA changes the product; that would require a reviewed decoder update rather than silently accepting shifted geography.

## I. Breaking risks and release readiness

No schema or permission changes. The history response adds an optional warning; failed stored-MRMS reads now surface rather than returning silent partial data. Convective-day labels intentionally change from fixed UTC−6 to noon-to-noon UTC, including correct DST behavior. Invalid source rows/rings may now be omitted rather than displayed incorrectly.

The preview is ready for owner review. Production remains on its prior release. No unrelated pending work was published.

## J. Next action

Review the preview at `https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app/dashboard/storm`. A production release needs a separate authorized publish. Atomic live/history replacement remains the next optional database-hardening task, not a prerequisite for the preview fixes in this audit.

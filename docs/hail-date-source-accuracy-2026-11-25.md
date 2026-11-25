# Hail date/source accuracy — 2026-11-25 (preview only)

## Source records (verified this turn)
- Live product: `MRMS_MESH_Max_1440min.latest.grib2.gz`, GRIB section-1 reference time 2026-11-25 14:30Z (HTTP Last-Modified 14:38:19Z). Screenshot "8:00 AM CST" = 14:00Z product. This is the END of a 24 h window (14:00Z Nov 24 → 14:00Z Nov 25), not a hail time.
- hail_live: 26 tiles, all valid_at 14:30Z (no stale tiles). Within 250 mi of the company: 16 cells ≥0.5" — Catskills NY (7 cells, max 1.65" at 42.355,-74.405), N-central PA (4), Mohawk NY (3, 2). None in PA/NJ/DE metro.
- Same cells also appear in archive day 2026-11-24 (12Z Nov 24 → 12Z Nov 25, ingested 13:00Z Nov 25) ⇒ the radar estimate belongs to convective day Nov 24.
- SPC hail reports: 261124 and 261125 files empty (no ground reports). 261112: 30+ reports PA/NJ/DE/MD (e.g. 1.75" Burlington Twp NJ, 1.50" Newark DE, Claymont DE, Northampton Twp PA).
- Stored archive 2026-11-12: 1,800 cells tile 40,-75; 1,344 tile 39,-76; 945 tile 39,-74 etc. — consistent with SPC Nov 12.
- Ingest status rows 2026-11-09 … 11-24 all `v2`, ingested ~13:00Z next day.

## Root causes
1. 250-mile company radius pulled NY/central-PA cells (≥155 mi from Philadelphia) into a "Hail detected" banner without stating distance.
2. Areas = 8-connected 0.01° cell groups; MESH swaths skip cells diagonally, so one Catskills swath counted as 4 → "9 areas".
3. Overview fit one bbox across all detections (PA/MD/NY) and titled it "9 hail affected areas".
4. Product end time labeled "Source time" as if it were the hail time; window start not shown.
5. Past-date Storm map still drew the latest rolling radar (historical selection showed live hail).
6. "NEW" keyed to sessionStorage, so it re-flashed every session for the same product.
RainViewer is only a precipitation layer and does not feed hail counts. No regression of exact cell footprint / per-tile freshness found.

## Fixes
- `storm-activity.ts`: `RADAR_AREA_GAP_CELLS = 2`; distance from company per detection; overview title "N separate hail detections · up to X · nearest Y mi".
- `storm-focus.ts`: radar time shown as observation window start–end ("product end time, not the hail time"); overview box described as camera view only.
- `hail.functions.ts` `getDayHail` + `StormMap` `hailDay`: past dates/yesterday read stored archive day (12Z–12Z) or say history unavailable; live radar hidden.
- Dashboard: detections wording, nearest distance, window text, NEW remembered per device + product time.
- Test: `src/lib/hail-accuracy-2026-11-25.test.ts` (real Nov 25 cells → 4 detections, nearest 155 mi from Philadelphia).

## Verified
- vitest src/lib: 1,095 tests (1 fixture value corrected, then pass); typecheck clean.
- Signed-in browser, desktop 1280 and mobile 390: banner "4 separate detections · up to 1.65" estimated · nearest 182 mi"; past date 2026-11-12 shows "Stored NOAA MRMS hail · 2026-11-12 12:00 UTC – 2026-11-13 12:00 UTC"; no page errors.

## Unresolved accuracy limits
- Nov 24 NY/PA cells have no SPC confirmation; they remain radar estimates, not confirmed hail. Not removed.
- Tile 42,-74 shows a persistent row at lat 42.745 (Albany area) on 25 of 31 recent days, including winter months — likely non-meteorological. Not filtered yet (needs an owner-approved, evidence-based persistence rule).
- Times use the viewer's browser time zone.
- Not published.

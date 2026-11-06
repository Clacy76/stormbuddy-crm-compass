# 6637 Putting Green Dr — preview investigation

## Evidence
- Saved report 98883518, November 6 2026 00:48 UTC, address-only measurement. One matching saved record found. Original record remains unchanged.
- Signed-in screen: base 5,395 sqft (rounded display), 53.95 exact base squares (two-decimal display); saved 10% waste = 59.67 bundle-rounded order squares. A reported literal “59” was not reproduced.
- Stored source: 5394.54591578 sqft, 53.9454591578 base squares, 539.454591578 sqft waste, 5934.000507358 sqft including 10% waste, 59.6666666667 order squares. Conversion factor 10.7639; source surface area approximately 501.171 m². Fourteen segments; ground area 5132.22752 sqft. Google imagery January 30 2024.
- GAF facts supplied by Curtis: 5538 sqft / 55.38 exact base squares, 14 facets, all 4/12; imagery January 13 2025, report May 12 2025. Base difference −143.45408422 sqft, −2.59035905%; absolute error 2.59035905%. Scope equivalence is NOT verified.
- Google segment pitches range 13.340381°–27.375162°, area-weighted 17.81773413°; displaying a rounded average as 4/12 does not mean every plane is 4/12. Do not replace them with the GAF pitch without verified matching geometry.
- Segment extents occupy latitude 32.6670102–32.6673384, longitude −96.8427338–−96.8424809 (approximately 36.5 × 23.7 m envelope). Extents overlap and do not identify building boundaries. This is not proof that a detached roof is included/excluded.
- Current lookup requests Solar buildingInsights:findClosest at the address geocode. Google documents this as one nearest known building within approximately 50 m, not parcel-wide building discovery. Previous code lacked building identifier/center in its field mask and lacked structure selection.

## Before / after
Original and revised raw base remain 5394.54591578 sqft / 53.9454591578 squares. At exactly 10% waste, ordering remains 59.6666666667 squares. No multiplier, benchmark substitution, pitch override, new measurement, or original-record edit.

Previously compact labels could be confused, report waste was only a highlighted table row, seeded trace guides could be summed/saved as actual facets, and reopening traces regenerated boxes. Now base/waste/ordering labels and printable quantities are explicit; chosen waste is report-only and saved waste disclosed. Tracing supports labeled Main house / Guest house or shed/custom groups, optional inclusion and per-building/combined areas. Approximate seed guides do not count; overlapping included traced polygons are rejected server-side. Saved trace paths/groups/inclusion survive reopening and render as polygons.

No automatic detached-building discovery is claimed. The available scoped fallback is manual Google-imagery tracing of each visible structure. Property boundary and roof identity are user-verified; geometry rejects duplicated coverage but cannot identify neighboring properties automatically. Existing box adjustments remain approximate estimates and carry a double-count warning.

## Limits and verification
Google-dependent live requests/imagery cannot be validated in the agent sandbox; no fresh Google call was made. These source values are from the actual saved Google response and signed-in current UI, not an independently refreshed upstream response. No full GAF PDF/diagram is mounted in the current uploads; detached-roof GAF scope is unknown. No corrected area or shed size is claimed. Validate imagery, outline alignment and persistence on an authorized deployed origin before using corrected quantities for ordering. Preview only; not published.

## Files
src/components/app/RoofMeasure.tsx, RoofTrace.tsx; src/lib/roof-trace.ts, roof-trace.test.ts, roof-quantities.ts, roof-quantities.test.ts, measure.functions.ts; polygon-clipping dependency; AGENTS.md and roadmap.md.

## A–J Development Report
A. Changes: explicit base/waste/export quantities, named manually traced buildings, inclusion totals, retained paths, overlap validation, full-screen trace outside the address dialog.
B. Reuse: existing roof math, Google connection, measurements table, authenticated save and report/lead-free flow.
C. Database: no schema changes or customer-record writes. Existing source report read back unchanged.
D. Integrations: existing Google preserved; no new provider or fresh billable lookup. Pure polygon-clipping used for overlap checks.
E. Tests: 48 roof tests passed (geometry, pitch once, zoom invariance, guide exclusion, overlap/shared edges, saved-path round trip, structure inclusion and exact waste). Signed-in saved report loaded; 8% waste showed 432 sqft waste, 5826 sqft total, 58.33 order squares; desktop/mobile controls and blocked save checked.
F. QC: source/rendering/tests PASS; live map imagery, actual secondary structure and corrected-save end-to-end NOT VERIFIED.
G. Issues: no mounted GAF diagram; source scope cannot be certified; box adjustments remain estimates. Full main/shed trace must be reviewed against imagery.
H. Risks: previously saved overlapping traces are not silently altered; reopening now requires nonoverlapping included hand-traced facets. Original records preserved. Report-only waste does not change saved 10%.
I. Release: preview only, not published; no ordering accuracy claim or release approval.
J. Next action: Curtis validates on an authorized origin and supplies the GAF roof diagram to establish detached-building scope.
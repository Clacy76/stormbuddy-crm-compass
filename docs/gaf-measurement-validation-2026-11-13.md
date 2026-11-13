# GAF benchmark measurement validation — November 13, 2026

## Result and scope

Read-only validation found **five saved Google Solar reports covering all four requested addresses**, all created November 6, 2026. **No fresh roof lookup was run.** The current `measureRoof` path is not a no-charge/read-only operation: it can call Google Geocoding/Solar and always inserts a report (or reuses its two-minute guard). There is no implemented fresh/no-save provider-preview mode.

The area values below are the saved raw converted upstream `wholeRoofStats.areaMeters2 × 10.7639` values **before waste**, not waste-adjusted or bundle-rounded quantities. The original upstream JSON and original m² value were not retained; m² can only be reconstructed from saved sqft. These are **saved results, not fresh results**.

Only the supplied GAF SUMMARY metrics were available. Full GAF diagrams were not supplied, so scope equivalence, detached-structure coverage, and line-by-line geometry equivalence are **not established**.

## Requested/resolved addresses and provenance

All five saved reports have provider `Google Solar API (Buddy Scope engine)` and `HIGH` imagery quality.

| Requested address | Saved resolved address | Saved report / created UTC | Saved Google imagery | Source building ID / center | Saved geocoder location (not building center) |
|---|---|---|---|---|---|
| 2428 Windgate Dr, Frisco, TX 75034 | **2428 Windgate Dr, Frisco, TX 75033, USA** | `3D4981D0` / 2026-11-06 00:06:03 | 2024-02-06 | Not requested or stored | 33.1549326, -96.8694465 |
| 1715 Anchorage Dr, Princeton, TX 75407 | 1715 Anchorage Dr, Princeton, TX 75407, USA | `F996FC68` / 2026-11-06 00:29:05 | 2024-05-20 | Not requested or stored | 33.1941280, -96.5367274 |
| Same Anchorage request | Same resolved address and values | `3541219A` / 2026-11-06 00:11:35 | 2024-05-20 | Not requested or stored | 33.1941280, -96.5367274 |
| 3002 Meadowbend Cir, Richmond, TX 77469 | 3002 Meadowbend Cir, Richmond, TX 77469, USA | `B53DC6BC` / 2026-11-06 00:13:10 | 2024-02-24 | Not requested or stored | 29.5113116, -95.7885283 |
| 10339 Jennifer Cir, Forney, TX 75126 | 10339 Jennifer Cir, Forney, TX 75126, USA | `387D905F` / 2026-11-06 00:13:27 | 2024-03-01 | Not requested or stored | 32.7113117, -96.4353564 |

**Windgate requires particular caution:** requested ZIP 75034 resolved to ZIP 75033. Without retained upstream building identity/center and diagrams, the building match cannot be independently confirmed.

The Solar request field mask omits upstream `name` and `center`; saved `lat/lng` are geocoder coordinates. Therefore actual source building ID and building center are unavailable for these saved records.

## Area and facet comparison

Percentages use the unrounded saved sqft values. Signed % = `(CRM saved raw area − GAF base area) / GAF base area × 100`.

| Property | GAF base sqft | CRM saved raw sqft before waste | Signed sqft Δ | Signed area % | Absolute area % | GAF facets | CRM source segments | Segment Δ / signed % |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 2428 Windgate | 3,440 | 3,324.641810 | -115.358190 | **-3.353436%** | **3.353436%** | 13 | 14 | +1 / +7.692% |
| 1715 Anchorage | 3,562 | 3,281.969082 | -280.030918 | **-7.861620%** | **7.861620%** | 17 | 20 | +3 / +17.647% |
| 3002 Meadowbend | 5,987 | 5,243.250152 | -743.749848 | **-12.422747%** | **12.422747%** | 25 | 21 | -4 / -16.000% |
| 10339 Jennifer | 4,297 | 3,051.551657 | -1,245.448343 | **-28.984136%** | **28.984136%** | 16 | 11 | -5 / -31.250% |

CRM display rounding produces 3,325; 3,282; 5,243; and 3,052 sqft respectively. All four saved areas are below the GAF summaries. This establishes numerical differences only; it does **not** prove the existing test title's assertion that incomplete segmentation is the root cause. Building identity, GAF diagram scope, source segmentation, and imagery scope remain unverified.

The saved segment surface-area sums agree with reconstructed whole-roof m² within source rounding (approximately 0.00003 m² or less), supporting internal area consistency, not external scope correctness.

## Pitch semantics

CRM saved pitch is an **area-weighted average of segment degrees**, then displayed as `tan(avg degrees) × 12`. It is not necessarily GAF's predominant pitch. The largest-area source segment is included below as a diagnostic only; it is not asserted to use GAF's predominant-pitch definition.

| Property | GAF predominant | CRM area-weighted average | CRM whole-rise display | Largest-area source segment |
|---|---|---|---|---|
| 2428 Windgate | 8/12 | 34.710423° = 8.3124/12 | 8/12 | 35.378128° = 8.5211/12 |
| 1715 Anchorage | 6/12 | 27.487655° = 6.2435/12 | 6/12 | 23.106674° = 5.1201/12 |
| 3002 Meadowbend | 8/12 | 28.558649° = 6.5314/12 | 7/12 | 13.486259° = 2.8779/12 |
| 10339 Jennifer | 8/12 | 33.053800° = 7.8089/12 | 8/12 | 33.745144° = 8.0167/12 |

No predominant-pitch percentage error is claimed because the semantics are not proven equivalent. Mixed-pitch source distributions are retained per segment.

## Linear geometry — no numeric comparison

All five saved raw scans contain source bounding boxes but **zero extracted polygon paths and zero ridge/hip/valley/rake/eave geometry**. A read-only query also found no `exterior_measurements` roof-line rows tied to these five report IDs. Bounding boxes and simplified gable/hip modeled lines are not treated as true lengths.

| Property | GAF ridge + hip | GAF valley | GAF rake | GAF eave | CRM extracted line geometry / comparison |
|---|---:|---:|---:|---:|---|
| 2428 Windgate | 223 ft | 71 ft | 84 ft | 250 ft | None extracted; no valid numeric comparison |
| 1715 Anchorage | 229 ft | 85 ft | 102 ft | 247 ft | None extracted; no valid numeric comparison |
| 3002 Meadowbend | 349 ft | 107 ft | 131 ft | 425 ft | None extracted; no valid numeric comparison |
| 10339 Jennifer | 151 ft | 78 ft | 234 ft | 215 ft | None extracted; no valid numeric comparison |

Google supplies plane areas/pitches, not measured edges. The CRM's optional roof-lines calculator uses footprint/rectangle, pitch, roof-style and valley-wing assumptions; those estimates were not compared to GAF as measured geometry.

## Math, waste, mixed structures, and export inspection

Executed:

```text
bunx vitest run src/lib/roof-math.test.ts src/lib/roof-adjustment.test.ts src/lib/roof-trace.test.ts src/lib/roof-quantities.test.ts src/lib/roof-linear.test.ts src/lib/exterior-math.test.ts
```

**Result: 6 files passed; 72/72 tests passed.** Coverage included signed/absolute benchmark error, raw conversion, weighted pitch, pitch exactly once, adjusted-box rotation/area preservation, traced mixed pitches, excluded secondary structures, overlap/provenance guards, waste quantities/rounding, and exterior/roof-line math.

Source inspection found:

- Raw scans convert Google's already-sloped `wholeRoofStats.areaMeters2` directly to sqft; pitch is not applied again.
- Hand-traced ground polygons apply the pitch multiplier once per included facet. Adjusted Google boxes use a new/original pitch-multiplier ratio, preventing a second pitch application.
- Mixed pitches and manual structure inclusion are retained; excluded secondary structures do not contribute to combined totals. Approximate Google seed guides are excluded and overlap checks reject unverified overlapping hand traces.
- Base sqft/squares, waste area, waste-inclusive area, and bundle-rounded order squares remain distinct. Ordering rounds up to 1/3 square; invoice quantity separately rounds unbundled waste-inclusive squares to two decimals.
- The report screen and browser-print content use the same `shownSqft` and selected waste-derived `roofQuantities`. The UI discloses that waste selection affects that print/export only and does not change saved waste. **Actual browser PDF/print output was not generated or visually verified**, so export consistency is source/test-verified only.

## Read-only UI attempt and incident disclosure

A signed-in UI attempt blocked all external provider/imagery hosts and did not type an address, pick autocomplete, press Measure, save a correction, save roof lines, print, or submit an order. The account screen stayed at `Loading your account…`, so saved-report UI rendering was **not verified**.

During that loading attempt, the app's existing background CRM sync issued updates that changed `updated_at` on two existing `crm_records` rows in the active company:

- `kind=messages`, `rec_id=L-1041`: 2026-11-13 23:54:53.684 UTC.
- `kind=messages`, `rec_id=L-1042`: 2026-11-13 23:54:53.352 UTC.

No pre-load snapshot was taken, so content equivalence before/after cannot be claimed. Browser testing was stopped after these timestamp changes were discovered. This did not satisfy the requested strictly read-only customer-record constraint.

A subsequent read-only query confirmed **zero `roof_measurements` rows created during validation**. No roof report, lead, job, supplier order, purchase, deployment, formula, or application source behavior was intentionally changed.

## Development Report (A–J)

**A — Changes:** Read-only source/data inspection and offline tests; benchmark calculations and this evidence report. No app formula or measurement implementation change.

**B — Reused:** Existing saved `roof_measurements`, CRM measurement functions, roof math/trace/quantity/linear helpers and their tests.

**C — Database changes:** No schema or intentional data changes. Two existing message-row timestamps changed through the UI account loader's automatic background sync, disclosed above. Zero new measurement rows.

**D — Integrations:** No Google Geocoding, Solar, Places, imagery, supplier, payment, or Buddy Scope live call. Fresh roof lookup blocked because the only existing path is paid-capable and record-writing.

**E — Tests:** 72/72 focused measurement/math tests passed across six files. Read-only SQL captured five saved reports, segment geometry absence and zero new measurement rows. UI rendering and actual PDF output not verified.

**F — QC:** **NEEDS CORRECTION / PARTIALLY VERIFIED.** Saved area/facet math is verified; fresh upstream identity, scope equivalence, line lengths, saved-report UI and generated PDF are not verified. Background timestamp updates violated the strict read-only objective.

**G — Known issues:** No no-save/no-charge fresh lookup mode; upstream raw JSON/building ID/center not retained; Windgate resolved ZIP differs; Anchorage has duplicate saved scans; full GAF diagrams unavailable; existing benchmark test title overstates root-cause certainty.

**H — Breaking risks:** No application code or formula changed. Treating saved results as fresh, geocoder coordinates as building centers, average pitch as GAF predominant pitch, or boxes/modeled lines as measured edges would create false accuracy claims.

**I — Release readiness:** Not a release. No deployment or publish performed. Preview build log was `build OK` at 2026-11-13 23:50:21 UTC.

**J — Next action:** For a complete fresh comparison, first provide a separately authorized true no-save/no-charge lookup path that retains upstream building ID/center/raw response, and obtain full GAF diagrams. Buddy Scope can use these same saved benchmark values for numerical comparison, but cross-product live/fresh parity is not established by this audit.

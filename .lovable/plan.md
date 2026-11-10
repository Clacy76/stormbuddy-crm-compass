# Read-only accuracy audit: hail/weather and roof measurements

No code, data or settings change during this audit. Output is a written report with evidence.

## Already confirmed (preliminary checks this turn)
- NOAA SPC primary file (today_filtered_hail.csv and dated 261110 file) contains exactly one Texas hail row: `1415,175,1 W Benavides,Duval,TX,27.6,-98.42,(CRP)`. 175 = 1.75 inches hail diameter; 14:15 UTC = 8:15 a.m. CST, Nov 10, 2026. "Duvall, Texas" most likely means Duval County (there is no Duvall, TX town in the SPC data).
- App code: `hailInches()` divides by 100 (correct); `convectiveDay()` rolls back before 12Z; `reportObservedAt()` maps times before 12Z to the next calendar day (correct for SPC 12Z–12Z files).
- Roof math: `squares = sqft/100`; waste rounds up to 1/3 square. Putting Green: 5,394.55 sq ft = 53.95 base squares; with 10% waste = 59.67. The 53.9 vs 59 gap matches base-vs-waste, not necessarily an error — still to be confirmed against what each screen shows.

## Audit steps
1. Weather trace: SPC fetch -> CSV parse -> units -> observedAt -> state/min-size filters -> dedup -> caching -> Storm Center list, map popup, lead hail history, reports. Check every display shows date + UTC/Central consistently.
2. Compare sources for Benavides: SPC report, NWS warnings that were active (api.weather.gov alerts archive for CRP office), Local Storm Report text product, and stored MRMS radar tiles (earlier ~0.55"). Document why each can differ.
3. Look for mock/fallback values, simulated hits leaking into real lists, stale feeds (last hail-ingest run times), and wrong geography (lat/lng order, county labels).
4. Measurement trace: providers (Google Solar/imagery, Buddy Scope intake, manual trace), footprint vs pitched area, pitch applied once, waste, detached structures, siding/walls, solar layout, and whether the lead page, export/PDF, proposal and QXO draft use the same numbers.
5. Run existing tests read-only: roof-math, roof-trace, roof-quantities, exterior-math, solar-layout, commercial-takeoff, mrms, hail-calibrate, storm-sources, storm-activity, noaa.
6. Report: exact files, defects, test evidence, missing access (independent roof references such as EagleView/GAF reports, Google imagery key domain restriction, NWS archive limits) and minimal recommended fixes for approval.

## Limits
- No accuracy claim for measurements without an independent reference report for the same roof.
- No synthetic events inserted; no publishing.

# Commercial Roofing Readiness Audit (read-only)

Scope: source search of `src/` (routes, lib, components). No migrations folder in repo, so schema evidence comes from code/AGENTS.md only; live data, RLS behaviour and screens were not exercised in this audit. Nothing was edited or published.

## Verdict
StormBuddy is a residential storm/retail CRM with a "Commercial" lead flag. It is **not commercial-ready**. Commercial content is almost entirely sample data or marketing copy.

## Area-by-area

| Area | Status | Evidence |
|---|---|---|
| Commercial lead type | Working (flag only) | `lib/lead-address.ts:4` PropertyType Residential/Commercial |
| TPO | Demo only | `lib/demo-data.ts:45,85,92`, `phase2.ts:199,238`, copy in `site-texts.ts:23` |
| PVC / EPDM / BUR / mod-bit / metal / coatings | Missing | 0 matches in `src/` |
| Multi-building / roof sections | Missing | No section/building model; RoofMeasure is one roof per lead |
| Takeoff quantities | Partial, steep-slope only | `roof-math.ts` = area, pitch, squares, bundle waste; no membrane rolls, insulation boards, fasteners, edge metal, drains, penetrations; low-slope only reported as "flat %" |
| Specs / RFP / bids / submittals | Missing | 0 matches |
| Proposals | Working, residential | `ProposalBuilder`, `proposal-builder.ts` (scopes, tax, deposit) |
| Commercial inspections | Partial | `dashboard.health-reports.tsx:28` shingle-oriented damage list incl. "Leaks" checkbox; no core cuts, moisture survey, deck/drain checklist |
| Leak tracking | Missing | Only the checkbox above |
| Maintenance contracts | Missing | Only an appointment type word (`AppointmentEditor.tsx`) |
| Warranties | Partial | Template/document types (`documents.ts`, `templates`); no warranty register, term or manufacturer NDL tracking |
| Schedules | Demo | `dashboard.production.tsx` uses `demoPageMeta`; Phase 2 data in browser storage (AGENTS.md) |
| Subcontractors | Working | Crew portal `crew.functions.ts`, vendors (`crews` table), token-gated, prices hidden |
| Safety (OSHA, JHA, fall protection) | Missing | Only a storm-safety mention in `dashboard.storm.tsx` |
| Purchase orders | Partial | Material orders + printable PO docs; `dashboard.purchasing.tsx` is demo |
| QXO | Blocked | `qxo.server.ts:13-15` getQxoAuth returns null; screens/draft cart exist |
| Change orders | Demo number only | `phase2.ts:127-165` changeOrders field on sample jobs; no CO document/approval flow |
| RFIs / daily logs / punch lists | Missing | 0 matches |
| AIA G702/G703, SOV, retainage, lien waivers | Missing | 0 matches |
| Job costing by phase | Partial/demo | `dashboard.job-profit.tsx` (demo) has materials/labor/subs/permits totals, no cost codes or phases |
| Multi-stakeholder portals | Partial | HarborShield homeowner portal, crew portal, public signing; no owner/property-manager/GC/architect roles |
| Storm monitoring | Working | NOAA MRMS ingest, hail tiles, knock zones, alerts (`mrms*.ts`, `hail.functions.ts`, tests) |
| Supplements (Macy) | Working, residential focus | `macy*.ts` with tests |

## Recommendations

P0 (needed before selling to commercial roofers)
1. Label commercial demo data honestly on production/purchasing/job-profit screens (governance: no fake functionality).
2. Data model: Property > Buildings > Roof sections (system type, membrane, thickness, attachment, insulation, deck, area, drains, penetrations, warranty).
3. Low-slope takeoff: per-section quantities (membrane rolls with lap/waste, insulation/cover board, fasteners/plates, adhesive, edge metal LF, flashings) as pure tested functions.
4. QXO auth resolved so commercial pricing is real (external blocker).
5. Change orders as real records with customer approval via existing signing.

P1
6. Progress billing: schedule of values, G702/G703-style pay apps, retainage held/released, conditional/unconditional lien waivers via signing.
7. Bids: RFP intake, spec attachments, bid versions/alternates, submittal packages (product data, warranty letters).
8. Commercial inspection + leak log per section with photo pins, and recurring maintenance agreements generating visits.
9. Job costing by phase/cost code, moving Phase 2 pages from browser storage to company records.
10. Daily logs, punch lists, RFIs on the job workspace; crew portal can submit them.

P2
11. Property-manager / GC portal role (multi-property view).
12. Warranty register with expiry reminders; safety (JHA, toolbox talks, certifications on crew records).
13. Storm monitoring at portfolio level (alert per building for property managers).

## Realistic QXO commercial demo (what can be shown honestly today)
1. Create Commercial lead "Westfield Plaza", run roof measurement (note: steep-slope math, single roof).
2. Build proposal in the lead with a TPO scope entered manually.
3. Open `/dashboard/qxo`: show account/branch picker, product search, job cart and confirmation screens, clearly stating "not connected - no live pricing".
4. Save as local draft material order with ship-to autocomplete; print PO.
5. Assign Apex crew via crew portal (prices hidden).
6. Show storm map hail swath over the property.
Do not show: live QXO prices/order numbers, pay apps, retainage, change-order approval.

## Test gaps
- No tests for any commercial quantity math (none exists).
- No tests for job-profit/purchasing persistence (browser storage).
- No end-to-end tests of QXO server functions beyond `qxo-rules.test.ts` (auth path untested by design).
- No RLS tests for a future property-manager/GC role.
- No visual test of roof adjustment over the satellite photo (previously unverified).
- Schema/RLS not verified in this audit (no migrations in repo; DB not queried).

## Next step on approval
Optionally produce this as a PDF report in Files; no code changes.

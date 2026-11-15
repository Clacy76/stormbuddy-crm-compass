# Measurement flow sweep — November 15, 2026

## Rule

An authorized user with leads-edit permission must be able to use the established address-based roof measurement through the configured provider everywhere that action is offered. An unrelated imagery-rights record must not disable it. Tenant isolation, sandbox simulation, daily limits, explicit spending confirmation, original records, source provenance, tracing restrictions, and the calibrated owned-image alternative must remain intact.

## Complete entry-point inventory and findings

| Screen, flow, job or database path | Code read | Result |
|---|---|---|
| Command Center → Measure a Roof | `dashboard.index.tsx`, `QuickMeasure.tsx`, `RoofMeasure.tsx`, `measure.functions.ts` | Follows the rule after the preceding repair. Button/auto-measure no longer depend on imagery rights; real owner provider measurement and save/reopen already passed. |
| Measurements lead selector → lead detail | `dashboard.measurements.tsx`, `dashboard.leads_.$leadId.tsx`, `RoofMeasure.tsx` | Follows. Signed-in browser reopened a lead and confirmed its saved-address Measure button is enabled without clicking another lookup. |
| Leads/Storm address prompt | `MeasurePrompt.tsx`, `dashboard.leads.tsx`, `dashboard.storm.tsx` | Follows. Navigation only; opens the matching lead's built-in measurement or the selector and creates no provider request. |
| Marketplace → Roof measurements | `dashboard.marketplace.tsx` | **Was broken:** real companies were sent to `/dashboard/buddyscope` sample orders. Fixed to `/dashboard/measurements` through `measure-entry.ts`; regression tested and browser-verified. |
| Buddy Scope route reached directly, from Create Estimate, Global Navigation, or Sales Workflow | `dashboard.buddyscope.tsx`, `dashboard.index.tsx`, `GlobalNav.tsx`, `SalesWorkflow.tsx` | **Was broken for real companies:** sample orders and `Requested just now` could imply a real request. Real companies now get honest links to CRM measurements/proposals, optional address carry into the selector, and a separate standalone Buddy Scope section. No request is claimed. Sandbox samples remain but are explicitly Demo/not live/not sent. |
| Stormy typed assistant | `buddy.server.ts`, `Stormy.tsx`, `stormy-skills.ts` | Follows. Permission-filtered tool requires explicit spending confirmation and idempotency, then calls the same repaired `measureRoof`; no duplicate executor or rights gate. |
| Stormy Voice | `StormyVoice.tsx`, voice tool routing | Follows the confirmation boundary: voice can navigate/fill permitted lead forms but measurement writes remain in typed chat for confirmation. |
| Partner sandbox measurement and phone demo | `measure.functions.ts`, `sandbox-rules.ts`, `phone-demo.functions.ts`, `SandboxBanner.tsx` | Follows the explicit sandbox exception. Returns labeled demo calculations without Google calls or real orders; production tenant paths are unchanged. |
| Standalone Buddy Scope phone-app intake | `BuddyScopeSync.tsx`, `/api/public/buddyscope/intake.ts` | Separate ingestion, not another address-measurement executor. Requires a hashed per-company connection key and stores supplied photos/measurements; it does not claim to run Solar or create an order. No change needed. |
| Address autocomplete | `AddressAutocomplete.tsx`, `geocode.functions.ts` | Suggestions/details only; no measurement is executed. Picking a suggestion reaches the same authenticated measurement action, with fallback behavior intact. No rights gate found. |
| Exterior measurements, proposals, materials and reports | `ExteriorMeasure.tsx`, `exterior.functions.ts`, `ProposalBuilder.tsx`, `roof-linear.ts`, `roof-quantities.ts` | Read/recompute saved measurement data; they do not initiate another provider measurement or contain a global shutdown. Original records and formulas unchanged. |
| Licensed ortho, source selection, adjustments and tracing | `roof-imagery.functions.ts`, `ImagerySourcesPanel.tsx`, `RoofTrace.tsx`, `saveAdjustedRoof`, `saveTracedRoof` | Follows the intended separate rule. Calibrated owned imagery remains available; Google satellite tracing/map-box edits retain verified-rights restrictions. These do not block normal address measurement. |
| Native/hosted app links | `mobile-policy.ts`, `NativeRuntime.tsx` | `/dashboard/*` is allowlisted on the fixed production origin, so the same lead/measurement workflow is reachable. Nine native-policy tests passed. |
| Background/scheduled jobs | `src/routes/api`, ingest/scheduled references | No roof-measurement provider job or scheduled measurement executor exists. The only public Buddy Scope route is keyed intake above. No background change needed. |
| Database functions, triggers and RLS | `0023`, `0024`, `0054`, `0055`, `0072`, `0091`, `0092` migrations | No SQL address-measurement executor or rights shutdown exists. Authenticated reads require company leads-view; privileged writes occur only after server guards; imagery triggers enforce same-company references; reset is sandbox-only. No migration needed. |

## Fixes in this sweep

- Added `src/lib/measure-entry.ts` and `src/lib/measure-entry.test.ts` for real-company versus sandbox destinations and address-only selector search.
- Updated `src/routes/_authenticated/dashboard.marketplace.tsx` to open the working CRM measurement selector.
- Reworked `src/routes/_authenticated/dashboard.buddyscope.tsx` so real companies no longer see fabricated order history/status. It now offers real CRM measurement/proposal links and clearly separates standalone Buddy Scope.
- Preserved sandbox examples with explicit Demo/not-live/not-sent labels.

No database, settled record, permission, provider-key, pricing, formula, supplier, or authentication changes were made.

## Verification

- 112 focused measurement/navigation/permission/assistant/geometry tests passed.
- Nine additional distinct native-policy tests passed; the 37-test navigation/assistant/native rerun also passed. Thus 121 distinct focused tests passed.
- `oj typecheck -b --noEmit`: passed.
- Latest preview build monitor: `build OK` at `2026-11-15T03:11:39Z`.
- Signed-in real-company browser checks passed:
  - Marketplace Roof measurements opens `/dashboard/measurements`.
  - Real-company Buddy Scope page contains no demo orders or false requested state; its address carries into the selector with no order/provider request.
  - A lead's Measure roof button is enabled with its saved address; no additional lookup was clicked.
  - No page errors occurred.
- The sweep did not trigger another provider measurement. The preceding real Windgate owner measurement remains the actual provider-backed end-to-end evidence.

## Release status and limitations

- All sweep repairs are preview-only; no publish or deployment was performed.
- The live site was already confirmed to retain the old global pause until owner-approved release.
- Contract rights and custom-domain browser-map key setup remain external owner items documented in `docs/measurement-regression-repair-2026-11-15.md`.
- No accuracy, GAF-equivalence, legal-authorization, live-Google-rendering, or zero-upstream-cost claim is made.

## A–J Development Report

- **A:** Fixed the remaining real-company Marketplace/Buddy Scope path and false order state.
- **B:** Reused the built-in selector, lead workspace, `measureRoof`, proposal route, and isolated sandbox/intake paths.
- **C:** No migration or settled-record change.
- **D:** No new integration or provider call during the sweep.
- **E:** 121 distinct focused tests, TypeScript, build, and three signed-in navigation checks passed.
- **F:** **PASS in preview** for the complete entry-point sweep; production after release remains **NOT VERIFIED**.
- **G:** Live release, external rights review, and custom-domain browser key remain unresolved externally.
- **H:** Low regression risk; normal and demo paths are more explicitly separated, with no server/database behavior changed in this sweep.
- **I:** Tested preview ready for owner review; not published.
- **J:** Review Marketplace and Measure a Roof in preview, then separately approve any production release.

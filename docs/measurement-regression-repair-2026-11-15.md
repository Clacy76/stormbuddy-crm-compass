# Measurement regression repair — November 15, 2026

## Request and root cause

Curtis requested an urgent repair of the established address-based CRM measurement workflow, without changing Google key restrictions, tenant/authentication/credit safeguards, stored work, or recent access work.

The regression was a blanket `GOOGLE_SOLAR_ENERGY_USE_AUTHORIZED === "verified"` requirement in both `measureRoof` and `RoofMeasure`. With no such rights flag configured, the server rejected every non-sandbox Solar measurement and the browser disabled Measure roof. This was not a company-role, owner-access, tenant-isolation, or daily-limit failure.

## Minimal repair

- `src/lib/measure.functions.ts`
  - Removed only the global Solar-rights rejection from the established address measurement path.
  - Preserved signed-in authentication, `has_perm(company, leads, edit)`, sandbox simulation, two-minute dedupe, 200/company/day limit, configured server-side connector credentials, provider error handling, original response/provenance, and save behavior.
  - Google satellite tracing and map-based adjustment authorization checks remain unchanged.
- `src/components/app/RoofMeasure.tsx`
  - Measure roof now depends on an address, edit permission, and not already working—not on an imagery-rights request completing or a rights flag.
  - Address-pick auto-measure uses the same restored path.
  - Existing reports, geometry, source panels, match review, edge classifications, export, and Start licensed ortho remain intact.
  - Replaced shutdown wording with an owner-setup disclosure; unverified rights are not represented as authorization or accuracy.
- `src/components/app/QuickMeasure.tsx`
  - Restored clear instructions for Measure roof versus Start licensed ortho.
- `src/lib/imagery-rights.ts` and `src/lib/imagery-rights.test.ts`
  - Separated Solar contract-review status from measurement availability.
  - Google tracing and adjustments still require their own explicit verification.
- `src/routes/_authenticated/super-admin.tsx`
  - Added owner-only Measurement provider setup describing enabled address measurement, unverified general-roofing contract rights, and the separate browser-map key.

No formulas, multipliers, prices, schema, migration, supplier, authentication, role, credit, or stored-geometry logic changed.

## Real authenticated provider check

A real signed-in company-owner browser workflow used Command Center → Measure a Roof → address → Measure roof. This was not a fixture or offline calculation.

- Company: Top Of The House Professionals; database read-back confirmed the creating membership role was `owner` and the company was not a sandbox.
- Requested: `2428 Windgate Dr, Frisco, TX 75034, USA`.
- Resolved: `2428 Windgate Dr, Frisco, TX 75033, USA`.
- Saved report: `321c3a50-fedf-4a8f-9475-28925268f648` at `2026-11-15 03:07:27.597267+00`.
- Status: `done`; provider: `Google Solar API (Buddy Scope engine)`.
- Raw pre-waste area: `3324.6418103569995` sq ft; displayed rounded area: `3,325` sq ft.
- Exact base squares: `33.246418103569994`; facets: `14`; area-weighted pitch: `34.71042302678108` degrees.
- Imagery: `2024-02-06`, `HIGH` quality.
- Building resource: `buildings/ChIJgUIHI9c7TIYRUv8k2VZ6bKM`; source building center and unmodified raw response were retained.
- Building match remains `unverified`; no scope-equivalence or accuracy claim was made.
- The same report was selected and reopened after a full page reload; report ID, area, address, imagery and source were visible. Browser console/page errors: none.
- Earlier Windgate reports remain in history; no original report was overwritten.

The first browser attempt stopped at an incorrect test selector before any provider call. The next attempt reached the real provider and passed measurement, but its assertion expected `3,324` rather than the UI's correctly rounded `3,325`; the completed rerun reused the same deduped report and passed save/reopen. No duplicate additional report was created by that rerun.

No purchase, payment prompt, supplier order, email, or production action occurred. The existing owner path had no in-app charge; the connector's external per-call cost ledger is not exposed, so zero upstream usage cost cannot be certified.

## Automated and UI checks

- 84/84 focused tests passed across imagery rights, imagery upload/calibration, roof math, trace, adjustment, edges, quantities, and linear measurements.
- `oj typecheck -b --noEmit`: passed after the repair.
- Preview build monitor: latest entry `build OK` at `2026-11-15T03:05:43Z`.
- Real owner measurement, provider read-back, saved-report reload: passed.
- Owner-only setup notice: browser-checked; all three disclosures visible.
- Live `https://newlook.stormbuddy.co` signed-in check: the old global-pause copy is still present and the repaired copy is absent. No measurement was submitted on live.

## Live, preview, revision, and deployment

- Repair and owner setup: tested preview only.
- Shared database: the authorized normal quick-measure report above was saved; no schema migration or destructive database change occurred.
- Live production: still has the previous blanket pause; no publish or deployment was performed, per instruction.
- Implementation revision at verification: `01c4224be9cdb15c2fd681f5d9b418a8c9ddc7cd` (`2026-11-15T03:05:42Z`). Documentation/roadmap bookkeeping may create a later saved revision.

## Exact remaining owner/provider items

1. **Release approval:** production remains broken until Curtis separately approves publishing this tested preview repair. No silent release was made.
2. **Solar permitted-use review:** general roofing rights remain unverified. The owner-only setup says so; measurement availability is not a legal authorization or accuracy claim.
3. **Server measurement credentials:** the linked Google Maps Platform connection is present, gateway-backed, accessible, and succeeded in the real preview owner measurement. No credentials or restrictions were changed.
4. **Browser map key on `newlook.stormbuddy.co`:** this is separate from the working server measurement credentials. The current project connection is the Lovable-managed connection. Its managed browser key is restricted to `*.lovable.app` and `*.lovableproject.com`, not the custom domain. Curtis's external key edits and whether a customer-owned key matches, was saved, or was linked are not confirmed. A custom-domain browser map needs a customer-owned browser key connected separately, with Maps JavaScript/Static capability and the exact HTTP referrer allowlist saved for both `https://newlook.stormbuddy.co/*` and applicable subdomains. No key restriction was weakened or modified. Live Google map rendering was not tested in this sandbox.
5. **Tracing:** Google satellite tracing/map-box editing stays restricted pending verified imagery rights. The calibrated, permission-attested owned-image/survey alternative remains available separately.

## A–J Development Report

- **A — Changes:** removed the global address-measurement shutdown; restored the button, auto-measure and server workflow; added accurate owner setup.
- **B — Reused:** existing `measureRoof`, `RoofMeasure`, `QuickMeasure`, configured provider connection, report/provenance/export/trace components.
- **C — Database:** no migration; one authorized normal quick-measure report saved and read back; originals preserved.
- **D — Integrations:** existing Google Maps Platform server connection used successfully; no keys, suppliers, email or paid services changed.
- **E — Tests:** 84 focused tests, TypeScript, preview build, real provider measurement, database read-back and reload persistence passed.
- **F — QC:** **PASS in preview** for the restored owner address workflow. **NOT VERIFIED** for production after release, custom-domain Google map rendering, contractual permission, or GAF accuracy.
- **G — Known issues:** live site still has the old pause; custom-domain browser key ownership/match/save/link is unconfirmed; provider cost ledger unavailable.
- **H — Breaking risks:** no tenant/role/sandbox/daily-limit/trace rules were relaxed. Contract rights remain an external review item, not a fabricated grant.
- **I — Release readiness:** tested preview is ready for owner review; not published or deployed.
- **J — Next action:** Curtis can test Measure a Roof in preview and separately approve release; owner/legal and customer-owned browser-key setup remain external items.

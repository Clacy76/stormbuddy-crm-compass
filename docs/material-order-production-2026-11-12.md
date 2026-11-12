# Production Material Order repair — November 12, 2026

## A. Changes
- Confirmed this project owns `https://newlook.stormbuddy.co` and `/dashboard/materials`.
- Replaced the production Materials workflow: no fixed `PO-DEMO-1026`, sample job default, fictional product catalog/prices, practice banner, or demo-only metadata.
- Added explicit job selection, blank PO/date defaults, ship-to autocomplete, persistent PO reference, real supplier catalog search, manual unpriced draft lines, roof-bundle guidance without assuming a product, saved-draft reopening, review, explicit submission, and local receipt/status history.
- Unified `/dashboard/qxo` into Material Order; removed the duplicate QXO create-menu item. Training simulation remains restricted to isolated sandbox companies.
- Preserved Original (Modern), Workbench, palettes and dark mode. Fixed the new page's phone grid overflow.

## B. Reused components and safeguards
- Reused CRM jobs, company membership and `has_perm`, `material_orders`, QXO OpenAPI payload/pricing rules, atomic QXO submission claim, ambiguous-result handling, `AddressAutocomplete`, `AddressAutocomplete` ship-to behavior, `bundlesForSquares`, cards/buttons/badges and both visual themes.
- QXO now requires verified account + branch, a complete delivery address and a fresh company-scoped server token. All QXO adapter calls require `companyId`.
- Account/branch IDs must be returned by the verified supplier identity; browser-supplied account overrides are not trusted.

## C. Database changes
- `0078_supplier_material_ordering`: added safe supplier settings, service-role-only encrypted credentials and OAuth states, supplier order events, generic supplier receipt/status fields, same-company job trigger, and server-only supplier status guards. Existing QXO settings were copied without deleting or changing source records.
- `0079_material_order_reference`: added persistent `material_orders.reference`.
- `0080_lock_down_supplier_credentials`: explicitly revoked broad inherited authenticated defaults; app users have read-only access to safe settings/events and no credential/OAuth-state table access.
- Generated `src/integrations/supabase/types.ts` was refreshed by the migration tool. No existing customer, job or order rows were deleted.

## D. Integrations and exact blockers
- No Cloudways access or bridge was configured or used. Legacy Laravel identities are not mapped to CRM UUIDs and no legacy credentials were copied.
- No QXO, ABC or SRS connector/credential exists in this project. No supplier request, production test order, branch contact, purchase or publish occurred.
- Common required secret: `SUPPLIER_TOKEN_KEY` (server-side encryption key; generate only when activation is approved).
- QXO configuration was corrected later on November 12 after QXO confirmed public-client PKCE. See `docs/qxo-pkce-2026-11-12.md`. No QXO client secret or configurable realm endpoints are required; use the existing environment-specific client IDs and existing `QXO_API_SITE_ID`.
- ABC was implemented later on November 12 against the official TPA documentation for Penny Simpson's NEW "Storm Buddy 2.0" sandbox application. It uses environment-specific confidential-client credentials and documented endpoints, not the old configurable generic adapter. Only `ABC_CLIENT_ID_SANDBOX` and `ABC_CLIENT_SECRET_SANDBOX` are requested now; `SUPPLIER_TOKEN_KEY` is already configured. The exact callback and remaining UAT blockers are in `docs/abc-sandbox-preparation-2026-11-12.md`. No ABC request or order has occurred.
- SRS required server configuration: `SRS_CLIENT_ID`, `SRS_CLIENT_SECRET`, `SRS_OAUTH_AUTHORIZE_URL`, `SRS_OAUTH_TOKEN_URL`; catalog/setup also needs `SRS_API_BASE_SANDBOX` or `SRS_API_BASE_PRODUCTION`, `SRS_ACCOUNTS_PATH`, `SRS_BRANCHES_PATH`, `SRS_PRODUCTS_PATH`, `SRS_PRICING_PATH`. Submission stays off without `SRS_CONFIRMED_ORDER_SCHEMA` and a reviewed implementation. Production tests remain prohibited; use Hypercare/sandbox.
- ABC's documented response mappings and manual status lookup were added later in `abc.ts` / `abc.functions.ts`, but remain unverified against ABC until its sandbox app is configured. SRS still uses the fail-closed generic adapter and has no confirmed submission schema.

## E. Tests executed
- `bunx tsgo -b --noEmit`: passed.
- Latest preview build log: `build OK` at 05:57:45 UTC.
- 20 focused Vitest tests passed across `supplier.test.ts`, `qxo-rules.test.ts`, `material-takeoff.test.ts`, `crew.test.ts`, and `appearance.test.ts`. These include mocked confirmed/rejected/ambiguous submission outcomes, UAT/sandbox defaults, ship-to parsing, UOM/quantity checks and unpriced totals.
- Signed-in browser: disconnected configuration displayed; no demo PO/banner/catalog; created and saved `QA-MAT-055027` as an unpriced draft on an accessible job; submission disabled; reload reopened the same draft; PO reference survived a second save/reload. Desktop Modern + Workbench and dark phone Modern + Workbench checked; 390px horizontal overflow fixed and rechecked; no console errors.
- Rolled-back database test passed: cross-company job insertion rejected; other-company orders/connections unreadable; cross-company insertion denied; credential and OAuth-state reads denied; draft state enforced; client-fabricated QXO receipt rejected.
- Cleanup: exactly the browser-created QA draft was deleted; follow-up count was zero. All database-security fixtures were rolled back.

## F. QC
- **PASS** for production demo removal, disconnected truthfulness, real company-scoped draft persistence, tenant/security guards, phone layouts and focused regressions.
- **NOT VERIFIED** for real supplier OAuth, account/branch retrieval, live catalog/pricing, UAT submission, supplier receipts from a provider, post-submit provider status sync, or production submission. No such claim is made in the UI.

## G. Known issues / limitations
- ABC submission is code-ready from official documentation but cannot run until its sandbox app/callback are configured and verified; SRS still lacks a confirmed schema. No live ABC submission is claimed.
- Supplier status records draft/submitting/confirmed/unknown/rejected outcomes. ABC manual lookup by confirmation number is implemented but not live-verified; automatic webhook delivery is not active. SRS later status synchronization still needs its exact provider contract.
- The same-company job trigger intentionally blocks edits to an orphaned legacy order whose job no longer exists; existing rows were not rewritten.
- The real account still contains any pre-existing seeded CRM records; this task did not delete or relabel customer records.

## H. Breaking risks
- `/dashboard/qxo` now redirects to unified Material Order. Existing `job` context is preserved.
- Supplier connection settings moved to `supplier_connections`; legacy `qxo_connections` rows remain preserved.
- Real QXO submission cannot work until the new encrypted per-company OAuth setup is completed and verified. This is intentional fail-closed behavior.

## I. Release readiness
- Preview implementation is ready for owner review. Not published in this task.
- Live supplier readiness is **NO-GO** until credentials/endpoints are configured and a UAT/Hypercare round trip verifies account, branch, catalog, pricing, explicit submission, receipt and status without a production test order.

## J. Next action
- Owner/provider supplies the existing QXO environment client IDs and apiSiteId as corrected in `docs/qxo-pkce-2026-11-12.md`; `SUPPLIER_TOKEN_KEY` was generated during that later correction. Run isolated UAT/Hypercare verification before enabling any company submission.

## Changed source files
- `src/routes/_authenticated/dashboard.materials.tsx`
- `src/routes/_authenticated/dashboard.qxo.tsx`
- `src/routes/api/public/suppliers/callback.ts`
- `src/components/app/SupplierSettings.tsx`
- `src/components/app/CrmScreenshot.tsx`
- `src/components/app/GlobalNav.tsx`
- `src/components/app/LeadMaterials.tsx`
- `src/lib/supplier.ts`
- `src/lib/supplier.test.ts`
- `src/lib/supplier.functions.ts`
- `src/lib/supplier-auth.server.ts`
- `src/lib/supplier-adapters.server.ts`
- `src/lib/qxo.server.ts`
- `src/lib/qxo.functions.ts`
- `src/integrations/supabase/types.ts` (generated)
- `drizzle/migrations/0078_supplier_material_ordering.sql`
- `drizzle/migrations/0079_material_order_reference.sql`
- `drizzle/migrations/0080_lock_down_supplier_credentials.sql`
- `AGENTS.md`
- `roadmap.md`

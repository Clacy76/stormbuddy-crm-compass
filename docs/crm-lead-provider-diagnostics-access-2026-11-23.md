# CRM lead provider-diagnostics access — November 23, 2026

## Scope

Storm Buddy CRM Compass → Leads → saved lead → Roof measurement → View full measurement report. The requested change is limited to the CRM lead's embedded measurement report and its property-image presentation. The standalone Buddy Scope project and the separate licensed-imagery tracing workflow were not changed.

## A — Changes

- Removed **Imagery sources / Image Resource Provider View** from the normal embedded measurement report for company owners, company administrators, sales reps, partners, and users without a platform role.
- Added a separate **Image Resource Provider View · Platform Super Admin** collapsed control below the ordinary report and imagery workflow. It is excluded from printing.
- Deferred the diagnostics workspace request until a verified platform Super Admin expands that control.
- Added server-side `is_super_admin` enforcement to diagnostics-mode workspace reads, selection saves, reference uploads, and reference deletion. Existing company/record view or edit permission is still required.
- Preserved the ordinary **Google satellite imagery** view, Street View link, loading/provider-error feedback, and Retry imagery action for authorized CRM roles.
- Checked the uploaded screenshot's highlighted geometry area: the current report has no provider-placeholder sentence over the geometry canvas. Roof outlines remain provider-separate; no map overlay or synthetic imagery was introduced.

## B — Reused components and authorization

Reused the existing `getPlatformRole` server function, `canManagePlatform` exact platform-role rule, database `is_super_admin` RPC, `ImagerySourcesPanel`, `CollapseSection`, existing lead view/edit permission checks, and `GooglePropertyPictures`. Ordinary licensed-imagery tracing calls retain their existing authorization and do not require a platform role.

Platform-owner access: **ASSIGNED** to Curtis's verified `super_admin` platform role. Company owner/admin/sales roles do not satisfy this gate. No roles were granted to real users.

## C — Database and records

No migration or schema change. A clearly labeled fictional measurement and temporary owner/sales sandbox registrations and memberships were created only in **Audit Test Roofing — not a customer** for verification, then deleted. Cleanup queries confirmed zero remaining fixture rows, temporary memberships, and temporary registrations. No customer measurement, membership, credential, or provider configuration was changed.

## D — Integrations

No Google key, connector, billing, referrer, provider, storage, or order setting changed. No image upload, diagnostics save, customer email, webhook, or supplier action was performed. The direct upload-denial test was rejected before file decoding or storage.

## E — Verification performed

- Full suite: **144 test files / 1,079 tests passed**.
- Automatic TypeScript/build check: **build OK** after the final application edits.
- Signed-in company-owner browser check on the fictional saved report: property imagery, Open Street View, and Retry imagery visible; diagnostics and Imagery sources absent; zero diagnostics requests; zero page errors.
- Signed-in sales-rep browser check: same ordinary controls visible; diagnostics and Imagery sources absent; zero diagnostics requests; zero page errors.
- Direct sales-role server calls: diagnostics read, save, and upload each returned **Platform Super Admin access required**; ordinary non-diagnostics workspace retrieval remained allowed.
- Signed-in platform Super Admin browser check as Curtis: collapsed admin entry visible, zero diagnostics requests before opening, one workspace request after opening, provider catalog loaded without an authorization error, and zero page errors.
- Screenshot inspection confirmed the geometry canvas contains only geometry, not the old provider-placeholder text.
- Google requests were deliberately blocked during these role checks to exercise the useful provider-error and Retry state.

## F — QC status

**Role visibility, server authorization, deferred diagnostics loading, ordinary property-image controls/error states, geometry placeholder removal, tests, types, build, and test-data cleanup: PASS.**

**Actual Google satellite tile rendering: NOT VERIFIED** in this sandbox. No claim is made that Google returned live tiles during these checks. A separate company-admin browser login was not used; the exact company-admin role is covered by the shared role-gate unit test and the same verified platform-role UI path.

## G — Changed files

- `src/components/app/CollapseSection.tsx`
- `src/components/app/ImagerySourcesPanel.tsx`
- `src/components/app/RoofMeasure.tsx`
- `src/lib/platform-admin.ts`
- `src/lib/platform-admin.test.ts`
- `src/lib/roof-imagery.functions.ts`
- `roadmap.md`
- `docs/crm-lead-provider-diagnostics-access-2026-11-23.md`

## H — Known issues and breaking risks

- The existing Google-origin authorization limitation remains; this permissions change does not fix provider key acceptance.
- Platform Super Admin configuration actions still require the existing company/record edit permission. A platform role alone does not bypass tenant lead permissions.
- The separate RoofTrace licensed-imagery workflow intentionally retains its existing authorized source-selection functions; only diagnostics-mode calls are platform-private.
- The shared collapse component gained optional defaults/callbacks; existing consumers retain expanded-by-default behavior. Full regression tests passed.

## I — Release readiness

Preview-only. No publish or production deployment occurred. The implementation exists in commit `a5262df` plus the final verification cleanup commit. Live `https://newlook.stormbuddy.co` remains unchanged until separately authorized publication.

Preview: `https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app/dashboard/leads`

## J — Next action

On the authorized preview, open a real saved lead measurement as Curtis and as a non-platform company user to confirm the desired role experience, and separately validate actual Google tiles on an authorized origin. Publish only with Curtis's explicit release approval.

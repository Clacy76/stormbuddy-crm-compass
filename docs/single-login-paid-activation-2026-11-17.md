# Single StormBuddy Login and paid activation continuation — Development Report

November 17, 2026 · Owner: Curtis Lacy · Release authorization: existing production authorization applies

## A. Changes

- The CRM's sole public entry remains `https://newlook.stormbuddy.co/auth`; its visible heading is now **StormBuddy Login**. This project contains no 1.0/2.0 login chooser or version label. Legacy Cloudways was not touched.
- Paid activation now resolves owner identity across the complete auth directory instead of only the first 1,000 users. A concurrent create race re-resolves the exact verified email before failing.
- Tenant claiming now serializes different event IDs for the same external company and reuses the linked CRM company inside the database transaction. Sandbox/live isolation is checked in the same claim.
- The receiver continues to grant only company `owner` membership. It does not insert a platform role, and ordinary company membership opens `/dashboard` without requiring platform administration.

## B. Reused components

- Existing `/auth` Google, password, recovery and verified-access flows.
- Existing signed HMAC receiver, billing event retry/recovery, source ordering, entitlement and measurement gates.
- Existing Stormbuddy 2.0 sender contract and durable delivery queue. The inspected source commit was `7dd85a90`; its webhook reconciliation queues the expected `stormbuddy_cip_monthly` payload and has immediate plus protected retry delivery paths.

## C. Database changes

- Migration `0117_single_login_billing_identity_and_tenant_claims` applied successfully.
- Added service-role-only `find_billing_user_id(text)`; public, anonymous and authenticated execution is revoked.
- Replaced `claim_billing_company` with an external-company-aware, transaction-locked claim preserving environment isolation.
- No existing user, membership, role, entitlement, billing event or customer record was changed.

## D. Integrations

- Production receiver: `https://newlook.stormbuddy.co/api/public/billing/entitlement`.
- Fresh secret-name inspection: `BILLING_BRIDGE_SECRET` is **absent** in this CRM. No secret value was read or displayed.
- Required owner action: generate one strong random value locally with a password manager or `openssl rand -hex 32`; save the identical value as `BILLING_BRIDGE_SECRET` in both projects' **Project Settings → Secrets**. Never paste it into chat.
- The source's live billing gate was not enabled. No charge, mailbox access, customer communication or provider transaction occurred.

## E. Tests and checks

- TypeScript: PASS.
- Focused login/billing/platform tests: 60/60 PASS before the final routing assertion was added.
- Full regression suite: **838/838 tests across 110 files PASS**.
- Preview browser: `/auth` displayed **StormBuddy Login**, no 1.0/2.0 text, one Create New Account action, and zero page errors.
- `git diff --check`: PASS. Latest preview build log: `build OK`.
- Basic security scan: no issues found; this was not deep code analysis.

## F. Database QC — PASS

A rolled-back live-database fixture verified:

1. Exact existing-account identity reuse and a missing-email negative.
2. Two source event IDs for one external company reused one sandbox CRM tenant.
3. The resulting tenant was sandbox-isolated.
4. Authenticated users could not execute the privileged identity lookup.

Rollback read-back: **0 QA events, 0 QA entitlements, 0 QA companies**. Aggregate totals remained **0 entitlements and 0 billing events**. This was a real database-function check, not a completed signed HTTP activation.

## G. Known issues / not verified

- **Actual signed sandbox end-to-end activation is BLOCKED / NOT VERIFIED** because the shared secret is absent in the CRM. The production receiver truthfully returns `503 bridge_not_configured` and provisions nothing.
- The source project's secret presence and scheduler execution were not inspected or triggered here.
- No new paid user was created and no existing user's role was changed. No actual customer access was granted.

## H. Breaking risks

- Existing billing retries use the same event and company identifiers; migration 0117 preserves those inputs and adds external-company serialization.
- The old four-argument database claim was replaced in the same migration; the only application caller was updated and generated types pass.

## I. Release readiness

- Application and migration release candidate: READY after the checks above.
- Paid activation service: NOT READY for signed sandbox or live fulfillment until the owner stores the shared secret in both projects and sandbox delivery passes.
- Production deployment and post-deploy evidence are recorded below after publication.

## J. Next action

1. Curtis securely stores the identical `BILLING_BRIDGE_SECRET` in both projects.
2. Run one isolated source sandbox activation and verify the signed event, exact user, one company owner membership, one sandbox tenant, sandbox entitlement and same-login continuation; clean up only the isolated fixture.
3. Keep the source live gate off until that evidence passes and Curtis deliberately enables live billing.

## Production release record

- Saved release: commit `20e91f2` (`Unify CRM login and harden paid activation`). The first publish continued serving the previous login; a fresh publish deployed the verified release.
- **LIVE:** `https://newlook.stormbuddy.co/auth` returned HTTP 200 and visibly displayed **StormBuddy Login**, no 1.0/2.0 labels, one Create New Account action and zero page errors.
- Production Create New Account opened verified access with Continue with Google, approval-required wording and no open password-signup form. No Google authentication or email was attempted.
- **LIVE source entry:** the public website exposes **StormBuddy Login** links to `https://newlook.stormbuddy.co/auth`; `https://stormbuddy.co/contractor-login` returns a 307 redirect to that same CRM login and shows no version chooser.
- **LIVE receiver:** an unsigned empty request returned `503 bridge_not_configured`; no activation was processed. This confirms fail-closed readiness, not signed activation.
- Actual signed sandbox HTTP activation and same-login entitlement/membership read-back remain **BLOCKED / NOT VERIFIED** until the shared secret is stored in both projects.

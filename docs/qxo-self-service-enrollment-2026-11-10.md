# QXO self-service partner enrollment — November 10, 2026

## A. Request
Replace recurring/manual QXO codes with verified corporate-email self-service, isolated demo tenants, configurable controls, non-QXO fallback, and real QA. Preview only.

## B. Implemented
- `/qxo-demo` sends a standard Cloud Auth expiring one-time magic link only after the server approves the exact email domain, settings, capacity, and request caps.
- Verified completion automatically creates a separate fictional QXO company and a `sales` membership with demo-only record/purchasing permissions. No platform role or production membership is granted.
- Repeat verified login returns the same company. Existing real-company/platform-admin accounts cannot provision a demo.
- Super Admin controls: enable/emergency stop, optional workspace cap, per-email/per-domain caps, exact-domain approval/revocation, and enrollment audit.
- Emergency stop/domain revocation suspends only self-service QXO demo workspaces; restoration re-enables them.
- QXO shared/personal codes are rejected and the old team code is disabled. SRS/ABC retain code fallback.
- Database-backed caps are abuse controls, not a full network denial-of-service shield. Standard auth-email limits also apply.

## C. Exact domain decision
QXO's official site publishes `@qxo.com` contact addresses. Only exact `qxo.com` was approved; subdomains, suffixes, prefixes, wildcards, and lookalikes are rejected. Enrollment is enabled with no workspace cap, 5 emails/address/hour, and 100/domain/day.

## D. Automated evidence
- 22 focused Vitest tests passed (`qxo-enrollment`, `sandbox-rules`, `phone-demo`).
- Type check passed; latest preview build entries are `build OK`; `/qxo-demo` returned HTTP 200.
- Fixed during QA: an unbound database RPC, an ambiguous SQL output-column reference, and demo-sales seed permissions.

## E. Browser evidence
Two confirmed QA users each received an accepted magic-link send response and signed in through the app's normal confirmed-account login:
- separate seeded companies; 10 visible fictional leads each; restricted `sales` role;
- Gmail and nonapproved domains rejected;
- cross-tenant reads returned zero rows and cross-tenant reset was denied;
- inbound and consented outbound Jackie scenarios created fictional leads/appointments; no carrier calls;
- 11 major pages loaded; repeat login reopened the same workspace;
- request cap blocked another send; emergency stop blocked completion; re-enable restored access.

Fresh continuation at 19:27 UTC repeated the full pass with two approved QA reps and one signed-in unauthorized QA user. It also verified a simulated QXO pickup order (`Simulated · not sent`), 11 major navigation pages, and successful own-workspace reset. QXO enrollment and CRM sign-in passed 390×844 phone checks with no horizontal overflow; QXO verification now appears before the condensed introduction and collapsible feature list.

The environment did not provide access to a real recipient inbox, and direct link minting/session minting was not used. Therefore actual inbox receipt and link-click behavior remain unverified, not claimed as passing.

## F. Cleanup and preservation
The first two and continuation's three created QA auth users (including one unauthorized user) plus two continuation demo companies were deleted. Verification found zero continuation QA logins, companies, enrollment events, or temporary domains. Unknown earlier demo data and existing customer data were preserved. `qxo.com` remains active; QXO's old code remains disabled.

## G. Email blocker
Magic-link sends were accepted by Cloud Auth. The configured sender `notify.stormbuddy.co` currently needs DNS attention. Check **More → Emails** for exact failing records. Actual delivery to Nathan or another real QXO inbox must be verified before launch; do not claim inbox delivery from these tests.

## H. Files
- `src/lib/qxo-enrollment.ts`, `.functions.ts`, `.test.ts`
- `src/components/app/QxoEnrollmentControls.tsx`
- `src/routes/qxo-demo.tsx`, `src/components/app/CrmContext.tsx`
- migrations `0074_qxo_self_service_enrollment`, `0075_fix_qxo_enrollment_domain_ambiguity`, `0076_seed_permissions_for_qxo_demo_sales`

## I. Deployment — APP LIVE; EMAIL DELIVERY NO-GO
The owner authorized deployment on November 10. The live page `https://newlook.stormbuddy.co/qxo-demo` returned HTTP 200 and rendered the verified-email form. Desktop and 390×844 phone browser checks found no horizontal overflow or page errors; a Gmail address was rejected live without sending email. Admin path: `/super-admin/sandbox`. Actual QXO inbox delivery remains NO-GO until sender DNS and a real inbox/link-click are verified.

Release recheck at 19:27 UTC: 22 focused tests, type check, and preview build passed; basic security scan completed with no issues. Existing configuration confirms exact `qxo.com`, but no existing QXO invite contains Nathan Heinz's name/email and public QXO sources did not verify his address. No address was guessed and no invitation was sent. Email logs showed no delivery events for the two QA magic-link sends; sender DNS still needs attention.

## J. Remaining action
At 21:19 UTC the owner authorized deployment. Exact `qxo.com`, disabled QXO shared code, unlimited workspaces, 5/email/hour and 100/domain/day were re-read from the live configuration. All 22 focused tests, type checking, preview HTTP 200, and the basic security scan passed. Auth's return allowlist contains `https://newlook.stormbuddy.co/**`; the QXO flow explicitly returns to `/qxo-demo` on the requesting approved origin. Production deployment completed sufficiently for the live URL to return HTTP 200 and pass signed-out desktop/phone browser checks.

Public DNS queries through 1.1.1.1, 8.8.8.8, and 9.9.9.9 returned no NS, TXT, or MX records for `notify.stormbuddy.co`. The required external action is to add both `notify.stormbuddy.co NS ns3.lovable.cloud` and `notify.stormbuddy.co NS ns4.lovable.cloud` at the DNS provider, then use More → Emails to verify. No real inbox was available, so inbox receipt and link-click remain unverified. Nathan's exact address was not guessed and no invitation was sent. No live calls, orders, SMS, payments, or customer-record changes occurred.

# Storm Buddy full-system pathways diagnostic — November 19, 2026

## A. Scope and bottom line

This was an operational source, server, database and browser audit, not a provider-success claim. It consolidated the completed QXO, ABC, SRS, Arturo mail, weather and Zoom/Teams investigations without repeating their external actions.

- **110 route registrations** inspected: **63 dashboard registrations**, **48 canonical navigation destinations**, and **22 API routes**. All 48 canonical destinations have route files.
- **29 provider/integration and authorization paths** are now inventoried on the owner-only **System Status & Connections** page at `/dashboard/access`, including the new company-owner crew/vendor governance path.
- **87 browser page checks passed** across **80 unique paths**: 48 canonical navigation checks plus 39 additional real-company, compatibility, super-admin, auth and invalid-token checks (seven real-company paths were repeated intentionally). Zero console errors, page errors or failed same-origin requests were observed in those checks.
- Modern, Workbench and 390px mobile diagnostics were exercised. The mobile layout has no document-level horizontal overflow; wide evidence tables intentionally scroll inside their own containers.
- **129 test files / 985 tests passed**. Latest preview build/typecheck signal: **build OK**. These are not external-provider acceptance tests.
- The owner-only crew/vendor update added 10 passing Modern/Workbench/mobile screenshot checks across owner, sales, sales-manager, PM, office and admin display previews, with zero browser errors or mutations. A separate rollback-only database rehearsal exercised forged direct requests as those roles and an outsider; all expected denials, owner success, approved-only fields and tenant isolation passed, and cleanup counts returned to zero.
- No orders, emails, invitations, external meetings/events, consent, credential rotation, payments, refunds, access grants or destructive changes occurred.
- Existing sandbox records remained at 29 CRM records, zero company records, zero mail messages, zero documents and zero daily plans. The real company remained at 44 CRM records with the same latest update timestamp (2026-11-17 14:15:15.672 UTC). No synthetic QA cleanup was needed.

**Owner access:** IMPLEMENTED in preview for the verified platform super-admin, not assigned to company owners or ordinary admins. Server authorization still uses `is_super_admin`; no UI role choice grants access.

**Production:** APP NOT PUBLISHED; SHARED DATABASE POLICY APPLIED. The owner-identified production app baseline is `c4e7ee1`. Migration `0134_owner_only_crew_vendor_management` is applied to the shared backend, so existing production data is already protected and stale non-owner production buttons fail closed. The published front-end can still show those old controls until the reviewed app release. There were 22 app commits after that baseline before this owner-only repair, including seven Workbench artwork commits and supplier/email/meeting changes previously kept preview-only. Publishing this repair would also publish those unrelated changes. The ready app revision is the final commit titled **Enforce owner-only crew and vendor management**; the exact SHA is reported with the delivery. A comprehensive release review is required rather than silently bundling that work.

Preview diagnostic (owner sign-in required):
`https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app/dashboard/access`

## B. Diagnostic implementation

The existing Access & Connections page was extended rather than duplicated. It now provides:

- separate **code in this runtime**, **configured**, **connected**, and **provider evidence** states;
- checked timestamp, runtime marker, browser environment (Development/Preview/Production), provider environment and evidence timestamp;
- exact owner and next action for every path, with direct destinations;
- failed-read handling that leaves affected states **unknown**, never falsely disconnected or healthy;
- a per-user Gmail/Outlook/Teams/Zoom matrix without mailbox contents or tokens;
- company supplier/QuickBooks records with sanitized errors and verification timestamps;
- the 48-destination route inventory and the 110-route/22-API coverage summary;
- collapsible sections and a read-only refresh action.

Refreshing performs authorized server/database reads only. It does not call a provider to manufacture a green status.

## C. Route and workflow coverage

### Canonical navigation — all 48 opened successfully

- Direct: Command Center, Calendar.
- Sales: Leads, Lead Generation, Property Health Reports, Estimates, Plan Builder, Proposals, Documents & Contracts, Storm Campaigns.
- Field: Storm Intelligence & Canvassing, First on the Door, Measurements, Buddy Build.
- Operations: Jobs, Commercial Roofing, Production Schedule, Material Order, Purchasing, Macy Supplements, Crew Portal, My Vendors, Trade Connect, My Team.
- Communications: Chat, Email, Customer Progress, Help Center.
- Business: System Analytics, Accounting, Job Profitability, Lenders, Templates, Marketing Center, HarborShield 360, Homeowner view, Marketplace, Stormy AI, Inbound Receptionist, Jackie Outbound, Academy, Guides & Downloads, WishBox.
- Settings: My Login & Access, Integrations, User audit log, System Status & Connections, Settings.

### Additional implementations opened successfully

- Account/utility: Members, Mobile & Privacy, Phone Demo, Daily Plan.
- Compatibility: `/dashboard/agents` → Stormy; `/dashboard/canvassing` → Storm; `/dashboard/qxo` → Material Orders with QXO context; BuddyScope sandbox path retained.
- Lead Generation: admin, campaigns, requests, saved.
- Platform: Super Admin, access requests, administrators, phone agents, sandbox, support, WishBox.
- Entry/public: Auth, password recovery, privacy, account privacy, legacy Gmail return page, QXO demo, sandbox handoff/redeem.
- Invalid-token handling: company join, team invite, crew, document signing and administrator invite all rendered controlled app responses without browser/server errors. No valid token was used and no workflow was completed.

Real-company Command Center, Email, Integrations, Material Orders, Marketplace, Lead Campaigns and System Status were separately checked so sandbox demonstrations were not mistaken for live-account behavior. Sandbox-only demo actions remain explicitly labeled and isolated.

### Remaining route limits

- A valid saved lead-detail, commercial-property-detail and lead-provider-detail route was not established by the browser crawl, so those three dynamic detail variants remain **untested in this audit**.
- Valid invitation, crew and signing token completion remains **untested**, deliberately, because it would mutate or send external workflows.
- Actual non-owner partner, salesperson and customer sessions were not available as authorized test contexts. The owner’s display-only sales preview is not RLS evidence. Platform owner/admin UI and the existing permission/RLS regression tests passed; real non-owner end-to-end sessions remain **unverified**.
- `/.well-known/apple-app-site-association` and the transactional-email preview utility were inventoried but not browser-tested.

### API method checks

All 22 API paths received safe unauthenticated GET requests. None returned a server failure. `/api/chat` returned 401; OAuth return pages reported missing parameters; supplier/QBO callbacks redirected as designed. Most POST-only development routes fell through to the app HTML with HTTP 200 on a wrong-method GET. That development fallback is **not** endpoint readiness and production wrong-method semantics remain unverified. Existing authenticated contract tests, not these GETs, are the evidence for POST behavior.

## D. Consolidated provider inventory (observed in this preview runtime)

| Path | Configured presence | Connected record | Provider-tested evidence | Exact remaining action |
|---|---|---|---|---|
| Sign-in/approvals/tenant permissions | Server authorization read passed | 53 companies readable by authorized diagnostic | Current authenticated DB read passed | Review invitations; no access changes from diagnostic |
| Crews/vendors/subcontractors | Company-owner-only writes, assignments, approvals, portal management, imports and tax/payment details | Non-owner workflow lookup returns only active + owner license/insurance-verified same-company rows, with private fields blanked | Rollback-only owner/staff/outsider direct-policy rehearsal passed; role-preview browser matrix passed | Owner vets in My Vendors, then assigns in Crew Portal; other roles must ask the owner—this is intentional, not broken |
| Transactional app email | API setting present; stormbuddy.co separately reported Active by platform tool | Platform service | No email sent; delivery unverified | Test only with an owner-approved recipient |
| Gmail | Connector + encryption settings present | 1 account; no reconnect flag | Profile verified at connect 2026-11-19 03:01:23 UTC; not rechecked | Google Testing/audience controls still apply per user |
| Outlook | Connector + encryption settings present | 1 account; no reconnect flag | Profile verified at connect 2026-11-19 03:14:19 UTC; not rechecked | Each Microsoft 365 user connects separately |
| Arturo mail/meetings | No account connection | Gmail, Outlook, Teams and Zoom all **Not connected** | No Arturo provider test or mailbox inspection | After release, Arturo: Email → Connect Outlook for `arturo@tothshield.com` |
| Google Meet | Not implemented | None | None | Use manual links or implement a separate Calendar/Meet connector |
| Microsoft Teams | Encryption present; Teams connector client missing | 0 host connections | No consent or meeting | Register/link Teams client with User.Read + OnlineMeetings.ReadWrite |
| Zoom | Encryption present; both Zoom client credentials missing | 0 host connections | No consent or meeting | Create General OAuth app, canonical callback, save both credentials |
| QXO UAT | Required UAT client/site/token settings present | 0 company connections | Current page did not retest; prior safe handoff reached QXO sign-in | Material Orders → QXO UAT → Connect; no orders |
| ABC sandbox | Required settings present | 0 company connections | No current success; prior provider-branded 400 before login | ABC must resolve pre-login 400; retain canonical callback |
| SRS/RoofHub 2.0 | Client ID, secret and sandbox base missing | 0 company connections | Mocked contracts only | Official 2.0 settings and reviewed order schema required; orders disabled |
| QuickBooks | All three required settings missing | 0 connected realms | No sync | Configure realm first; durable Accounting handoff remains incomplete |
| Stripe Macy/marketing | Sandbox/incomplete live; live key + live webhook secret missing | Platform checkout | No charge or webhook | Authorized payment test only; general invoice checkout not implemented |
| Signed billing bridge | Secret present | Recent entitlement record exists | Historical signed entitlement evidence | Preserve live/sandbox separation |
| Twilio inbound | Gateway/AI present; webhook auth token missing | 0 active agents, 0 assigned numbers | No carrier call | Phone admin must finish setup and authorize a test call |
| Jackie outbound | Voice/legal enablement missing; campaign dialer off | Disabled | No call | Legal review + recipient-specific written consent before enablement |
| Stormy AI/voice | AI gateway setting present | Permission-scoped per user | No model/voice request | Use a non-mutating read for an explicit provider test |
| CRM measurements | Provider settings present | Subscription/grant + permission still required | Saved completed measurement at 2026-11-17 20:46:43 UTC | Solar general-roofing rights unverified; tracing paused/unverified |
| Buddy Scope intake | Canonical endpoint + per-company key model | 0 active company keys | No intake submitted | Pair Buddy Scope using canonical production URL and company key |
| NOAA/MRMS weather | Active schedules: live every 5 min; backfill every minute | Stored ingestion day 2026-11-18, v2, 6,519 cells | Stored update 2026-11-19 13:00:03 UTC; no job invoked | Monitor freshness; atomic replacement migration still needed |
| HarborShield | Verified-callback flag false; delivery off | 0 bindings/outbox rows inspected | No delivery | Verify production identity/URL/signing before enablement |
| Renquest connector | Key ID, key secret and hub missing | 0 connector records | No handshake | Configure only narrow signed app-specific commands; SSO not implemented |
| Marketing email | API key and webhook secret missing | 0 recent campaigns inspected | No send | Owner approval, paid credits and reconciliation remain required |
| Documents/PDF/e-sign | Internal token workflow present | No private token data returned | No signing email sent | Validate with owner-approved recipient only |
| Lead-provider delivery | Catalog + saved company requests present | Delivery not connected | No provider request | Source receipts required before delivery status |
| Lender/marketplace applications | Not implemented | None | None | Use implemented vendor/trade/lead/measurement scopes instead |
| Academy cross-site | Separate app | Account linkage unknown | Safe public GET returned 200; no login/enrollment | Verify its own account state |
| Trade Connect | Origin-checked, company-owner-only import handoff | Tenant linkage unknown | Safe public GET returned 200; no cross-app write | Owner verifies tenant state and imports; new records remain unapproved until owner vetting |
| Homeowner portal | Existing scoped local links | Per-homeowner | No enrollment/write | Preserve scoped links; HarborShield remains separate |

The following existing public destinations also returned HTTP 200 to safe read-only GETs: Lender Market and Buddy Scope. HTTP 200 is availability only, not authenticated functionality.

## E. Repairs completed

1. Added the real server-derived System Status / Connections inventory and linked it in Settings and the platform-admin sidebar.
2. Added per-user connection state and company connection evidence; configuration is no longer equated with provider success.
3. Corrected Stormy’s nonexistent `/dashboard/crew` destination to `/dashboard/crews`.
4. Replaced Buddy Scope’s stale preview-host intake address with `https://newlook.stormbuddy.co/api/public/buddyscope/intake`.
5. Corrected paid-company KPI counting to distinct companies rather than entitlement rows.
6. QuickBooks now reports actual already-queued invoice exports instead of a hardcoded zero and stale sample-ledger explanation. UI copy explicitly says durable Accounting invoice/payment handoff is not implemented.
7. MRMS backfill no longer treats a database read failure as an empty history; retryable ingest results now return HTTP 503 rather than false HTTP 200 success.
8. Added unique metadata to the Agents and Canvassing compatibility redirects; all content routes now have head metadata.
9. Added responsive wrapping and a full-width mobile refresh control for the new diagnostic.
10. Enforced company-owner-only crew/vendor/subcontractor creation, editing, deletion, approval, assignment, portal management, legacy vendor imports and contractor tax/payment details in database policies and server functions. Role overrides cannot widen this authority. Platform super-admin alone receives no new tenant privilege; an actual company-owner membership is required. Removed non-owner management links/routes and free-text crew assignment, added an approved-only safe workflow lookup, preserved external crew-token portal operation, and updated Stormy, job, production, Marketplace, Accounting and diagnostic guidance. Approved means **active + owner license/insurance verified**; non-owner lookup results exclude private notes and vetting details.

## F. Remaining engineering work (not provider setup)

- Native Google Meet hosting is not implemented.
- QuickBooks durable invoice enqueue and payment/balance ledger write-back are not implemented; general Accounting invoice card checkout is not implemented.
- SRS 2.0 order POST/status synchronization remains incomplete and fails closed.
- Lead-provider delivery/source receipts and lender applications are not implemented.
- HarborShield has no outbound dispatcher/monitoring loop; Renquest SSO is not implemented.
- NOAA live/day tile replacement is not atomic and remains exposed to stale-worker/obsolete-tile races. A transactional replacement migration was not introduced because destructive derived-data replacement needs explicit owner approval.
- Wrong-method API behavior on the published runtime remains unverified; development HTML fallbacks were not counted as healthy endpoints.

## G. Release evidence and unpublished scope

The exact pre-existing range after owner-identified production `c4e7ee1` was:

`db6317b`, `ba433e4`, `f67ce6a`, `48d2fbc`, `64976f6`, `b43bc2c`, `846df69`, `a772209`, `1362ad8`, `f066e22`, `505f340`, `b143a69`, `e7ff49e`, `a830b99`, `4b7bce6`, `9f0c2a8`, `e1cb66d`, `b3ca2d0`, `1b6b457`, `352e177`, `e3514fb`.

This includes ABC callback repairs and evidence, QXO parsing/UAT evidence, seven Workbench artwork revisions, a job-description change, SRS audit, Arturo mail guidance, and Teams/Zoom implementation. The diagnostic and owner-only crew/vendor repair add two further ready revisions. Tests cover the whole current tree, but tests do not establish owner approval to deploy those earlier preview-only presentation changes. **No publish occurred.**

## H. Prioritized consolidated owner checklist

1. **Release:** review the 21 pre-existing commits above plus the new diagnostic revision. Authorize a comprehensive release only if the Workbench and supplier/email/meeting changes are all intended for production. Until then use the preview diagnostic URL above.
2. **Zoom:** [create the General OAuth app](https://marketplace.zoom.us/develop/create) with `user:read:user` and `meeting:write:meeting`; register `https://newlook.stormbuddy.co/api/oauth/meetings/return`; save `ZOOM_CLIENT_ID` and `ZOOM_CLIENT_SECRET` in Project Settings → Secrets. Then a host must connect and authorize a real meeting test explicitly.
3. **Teams:** [open Lovable Connectors](https://lovable.dev/connectors?workspace=e62d6a48115008351407), register/link the Teams client with offline access, `User.Read` and `OnlineMeetings.ReadWrite`; Microsoft tenant admin consent may be required. Outlook mail permission is not enough.
4. **Arturo:** after release, use **Email → Connect Outlook** for `arturo@tothshield.com`. No current Gmail/Outlook/Teams/Zoom connection exists for Arturo. Google’s Testing audience remains a separate Google-app issue.
5. **Suppliers:** QXO user connects UAT without ordering; ABC support must resolve the provider 400 before login; SRS must supply official 2.0 connection/order details. No UAT or production order is authorized by this diagnostic.
6. **Accounting/payments:** configure QuickBooks only after accepting that durable ledger sync handoff is unfinished; configure live Stripe only for an explicitly authorized payment test. General invoice online payment remains unavailable.
7. **Phone/marketing/HarborShield/Renquest:** supply the exact existing required settings through Project Settings → Secrets or the named provider, then perform separately authorized acceptance tests. No phone call, campaign send, monitoring delivery or remote command is authorized here.
8. **Measurements/weather:** complete imagery-rights review and approve a transactional NOAA tile-replacement migration before correcting the remaining stale-worker/obsolete-tile races.
9. **Role acceptance:** direct database policy tests passed for owner, sales, sales manager, PM, office, admin and an outsider, but separate non-owner browser sessions remain unverified. Supply existing authorized partner, salesperson and homeowner/customer sessions if real non-owner browser acceptance is required. Do not grant new roles merely for diagnostics.

## I. Evidence files

- Browser route results: 48/48 clean canonical paths; 39/39 additional checks.
- Diagnostic runtime: 29 pathways, zero failed inventory reads.
- Provider state: one Gmail and one Outlook connected account; zero Teams/Zoom/supplier/QBO connections; Arturo has no saved mail/meeting connection.
- Full regression: 129 files, 985 tests passed; focused owner/staff matrix: 51 tests passed.
- Owner-only authorization: rollback-only direct-policy rehearsal passed; zero QA companies, crews or CRM records remained afterward. Browser role/layout matrix: 10 screenshots, zero errors and zero mutations. Database linter findings for the two new authenticated security-definer lookups are intentional: one is used only by policies and the other internally filters tenant, role, approval and private fields; anonymous execution is revoked.
- Source check: `git diff --check` clean; 110 route registrations; zero content routes missing head metadata.
- External public availability: Academy, Lender Market, Trade Connect, HarborShield and Buddy Scope returned HTTP 200.
- Managed jobs: `hail-live` and `hail-backfill` both active.
- App email domain: `stormbuddy.co` Active according to the platform email-domain tool.

## J. Final statement

The CRM now has one honest owner diagnostic instead of scattered assumptions. It shows what code exists in the current runtime, what is configured, which accounts/companies are actually connected, what historical/current evidence exists, and who must do what next. It does not claim exhaustive provider end-to-end success, non-owner role acceptance, valid-token completion or production deployment.

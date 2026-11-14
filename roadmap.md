# Storm Buddy optimization roadmap

- [x] Will login recovery (Nov 14): auth logs showed verified whoward@tothpros.com recovery succeeded and sign-in completed; Curtis explicitly confirmed this is Will's correct login. Granted audited super_admin at 19:51:53 UTC and read it back ASSIGNED; latest sign-in 19:48:55 UTC. Revoked unused whoward@tothshield.com invite through owner RPC. Live /auth shows email/password and forgot-password form with no supplier requirement. No new email sent or display-name-based grant.

- [x] Access flow sweep (Nov 14): audited public/auth/invite/onboarding/native/server/DB provisioning. Added separate verified /sandbox/redeem and signed-handoff setup, repaired supplier instructions, authorized homeowner/room account setup and native returns. Normal CRM/access requests/billing/Renquest/token-only flows follow the rule. 86 focused tests, build and negative/mobile browser checks passed; live main login and Will's assigned access verified. New sweep repairs preview-only pending release approval; real new invite/sandbox inbox acceptance and physical native returns unverified. Report: docs/access-flow-sweep-2026-11-14.md.

- [x] Independent CRM password access (Nov 14): generic company invites no longer branch by QXO/SRS/ABC prefix; existing authorized users get email/password sign-in, existing-account email links and recovery, and verified invited users can create their own password after acceptance. 40 focused tests, preview build, mobile Workbench/dark and local authenticated/fake-invite browser checks passed. Basic release security checks found no issues (not deep analysis); Curtis approved publishing and a later live browser check confirmed password/forgot-password forms. No email, supplier orders or cross-tenant grants. Will's real account/sign-in/role is now verified and assigned; Arturo's acceptance remains pending. Report: docs/crm-password-partner-access-2026-11-14.md.

- [x] Arturo platform access status: PENDING, not assigned. No arturo@topshield.com login or platform role exists. Fresh audited super_admin invitation expires 2026-11-21 19:39:50 UTC; earlier pending invites are revoked. Wrong-email/fake-token use was rejected, no email sent and no account/role created; direct normal-site link prepared for Curtis.
- [x] Will Howard platform access status: ASSIGNED super_admin to the Curtis-confirmed verified account whoward@tothpros.com at 2026-11-14 19:51:53 UTC; successful sign-in read back at 19:48:55 UTC. The earlier whoward@tothshield.com address was wrong for Will and its unused invite was revoked with audit at 19:52:35 UTC. Live password and forgot-password forms verified.
- [x] Existing-account recovery and paid-access signup boundary: password sign-in never creates an account; main email-link sign-in retains shouldCreateUser=false. Valid team/platform invitations retain separate verified onboarding and now offer first-time password setup after acceptance. New account creation alone grants no company or platform role.

- [x] Sidebar and email-only entry (Nov 14): left section labels now use full-opacity semantic colors, 700 weight and subtle theme-aware backgrounds in Modern/Workbench. Main, legacy-reset, team-invite, sandbox-handoff and QXO entries expose no Google/password/Lovable choices; secure one-time email links preserve same-origin invitation redirects and native PKCE return paths. Partner packet updated. 10 focused tests and preview build passed; browser verified Modern light/Workbench dark labels and all entry screens, with the only OTP submission intercepted so no email was sent. Actual inbox delivery and physical-device return remain unverified; external Renquest/Buddy Scope projects were not changed. Preview only; report docs/sidebar-email-auth-2026-11-14.md.

- [x] Vivid, accurate shared weather maps (Nov 14): Storm Center/dashboard now share a light-terrain map with vivid past-only RainViewer radar, exact local/UTC frame times, one active tile layer, bottom timeline and compact layer/key controls. Removed 28px blur/11-layer playback; added cache-busted refresh, reduced-motion pause, honest history/stale/error/empty states, NWS expiry + hole/axis handling, mobile overflow containment and verified touch panning. MRMS remains raw 0.01° cells with no inferred swaths and now ingests GRIB section-1 source time instead of download time; SPC points remain points and documented mph unchanged. 37 focused tests, typecheck/build, real NOAA decode, active-precipitation desktop/Command Center, Modern/Workbench/dark, mobile controls/no-overflow, reduced motion, provider failure and actual touch-center checks passed; no browser/radar request failures. Preview only, no orders/publishing. New timestamp semantics take effect on shared hail rows only after owner-approved deployment and the next scheduled ingest; RainViewer availability/rate limits and MRMS estimation limits remain external.

- [x] Imagery rights enforcement (Nov 14): official Maps §3.2.3(c,e) and Solar §20 reviewed; unverified new Google Solar calls, satellite tracing and map-box edits fail closed in UI/server. Stored work preserved. Added independent Start licensed ortho workspace and separate uploaded-image SVG tracer (no Google tiles/guides/raw response/panels), permission/calibration/bounds checks and immutable lineage; report underlays/Street View no longer mix providers. Nearmap survey-date/Web Mercator capabilities documented but connection/license/measurement rights remain pending. Browser passed fresh upload/calibration/trace/save/reopen with zero Google requests and no page errors; 111 focused tests and preview build passed. Temporary QA rows/files removed. Existing Solar raw-data retention needs negotiated-rights/retention review (Solar §20.2 includes 30-day caching terms); no deletion or violation claim. No purchases, accounts, key weakening or deployment.

- [x] Multi-source imagery comparison (Nov 14): migration 0092 adds tenant-scoped comparison workspaces, private upload metadata and immutable per-correction visual_source snapshots; shared collapsible panel offers connected Google Maps, private uploads and honest Apple MapKit/Nearmap Not connected states. Numerical Solar provenance stays separate; source switching never rewrites old reports. Uploads require permission attribution, valid PNG/JPEG/WebP signatures and remain visual-only until explicit scale/center/dimensions/north-up calibration; traces must stay inside calibrated bounds. Real browser/server QA passed upload, visual-only/invalid-scale/unsupported-provider/wrong-company rejection, calibrated save/reload, source switching and old-report/raw provenance immutability. 107 focused tests and preview build passed; all QA rows/files removed and no customer rows changed. Live map rendering remains sandbox-unverified; newlook needs an allowed customer-owned Google browser key. Apple/Nearmap need verified credentials, licensing and capabilities. Separate Buddy Scope app not modified. No purchases, accounts, scraping, key weakening, accuracy claims or deployment.

- [x] Measurement accuracy repairs (Nov 14): migration 0091 preserves original Google scope/raw response, building resource/name/center, correction lineage and match review; tracing now supports included multi-structure facets, individual pitch/uphill direction, classified deduplicated edges with signed 3D slope geometry, explicit incomplete review and consistent report/PDF quantities. Maps loader has retry/timeout/auth failure handling and static imagery retry; no multipliers or GAF substitutions. 96 focused tests passed; real server save/reopen, wrong-company review rejection and four-page PDF content passed. All QA reports removed and no customer rows changed. Live Google map behavior remains unverified in this sandbox; newlook custom-domain maps require a customer-owned allowed browser key. GAF equivalence remains unverified until authorized-origin live tracing of the same roof scope. No purchases, orders, deployment or publish.

- [x] Fresh GAF benchmark measurement validation (Nov 14): ran all four addresses through the real signed-in preview Measure a Roof workflow and saved four address-only reports at 00:01 UTC; all four reopened from history after reload with no browser/console errors. Fresh raw pre-waste areas vs GAF: Windgate 3,324.641810 vs 3,440 (−3.353436%), Anchorage 3,281.969082 vs 3,562 (−7.861620%), Meadowbend 5,243.250152 vs 5,987 (−12.422747%), Jennifer 3,051.551657 vs 4,297 (−28.984136%). Fresh values, facets, pitch and imagery exactly match the separate Nov 6 saved reports; Windgate still resolves 75034→75033. Source: Google Solar API (Buddy Scope engine), HIGH imagery. 72/72 focused math/geometry/waste tests passed; build OK. No formula/app-code changes, purchases, messages, supplier orders, deployment or publish. No in-app per-report credit ledger or payment prompt; external per-call connector cost is not exposed. GAF scope equivalence/building identity/line geometry remain unverified without diagrams and extracted edges.

- [ ] Restore team-invitation email delivery: Arturo's Nov 13 NBR invitation persisted but sender acceptance failed; `notify.stormbuddy.co` returns NXDOMAIN for public NS lookups and the sender reports `email_sender:provider` / domain-not-verified. Failure reasons now distinguish domain repair, disabled email and rate limits while preserving the manual single-use link fallback. 10 focused tests and typecheck passed; no email or publish. BLOCKED on the owner correcting the two Lovable NS delegation records at one.com via the exact values in More → Emails, then resending and verifying one authorized real recipient. Report: docs/team-invite-email-repair-2026-11-13.md.

- [x] Sandbox Team & Seats invitation repair (Nov 13): migrations 0089–0090 and the existing Team & Seats/acceptance flow now let authorized sandbox admins invite any valid email domain into the same workspace with selected roles, single-use email binding, no paid seats, and existing production/platform roles preserved. Target-company guards prevent sandbox/production action leakage. 42 focused tests, typecheck/build and 13 authenticated/browser checks passed, including Arturo's production-owner + super-admin account shape, wrong-email/non-admin/second-sandbox rejection and mobile/desktop UI; temporary fixtures verified removed. Full suite 627 passed with two unrelated pre-existing voice-billing failures. No real email, orders or publish; production UI awaits owner-authorized publication and real inbox verification. Report: docs/sandbox-team-invites-2026-11-13.md.

- [x] Production handoff and manufacturer warranty verification (Nov 13): migrations 0085–0088 add tenant/role-checked customer-agreed handoffs, idempotency, owner/PM in-app notifications, audited approval/reschedule reconfirmation, production action links, and sourced GAF/Owens Corning/TAMKO cart assessments with registration pending until an actual confirmation reference. 26 focused tests and 15 authenticated API checks passed; Modern/Workbench/mobile browser checks passed with no page errors or overflow. QA fixtures removed; no customer edits, orders, emails or publish. Manufacturer APIs/SKU mappings and certificate validation remain manual verification blockers. Report: docs/production-handoff-warranty-2026-11-13.md.

- [x] Live Team invitations and CRM disconnected-action audit (Nov 13): migration 0084 enforces company-scoped owner/admin invitations, confirmed-email 14-day single-use acceptance, resend/revoke, audit and live seat caps; real roster/teams/analytics/audit exports and truthful production empty/unavailable states replace major demo stubs while partner sandboxes stay isolated. 24 focused tests, 11 rolled-back DB checks, typecheck/build, signed-in screens and CSV downloads passed; full suite 614 passed with two unrelated voice-billing failures. No unsolicited email, charges, orders, outbound tests or publishing. Real recipient delivery/new-inbox confirmation remains unverified pending sender DNS and an authorized test; production UI requires owner-approved publish. Report: docs/team-invites-production-audit-2026-11-13.md.

- [x] Activation handoff (Nov 12): all four QXO/ABC values confirmed absent by name only; secure native editor entry documented; live UI confirmed older while shared migration 0082 functions already enforce access on live; signed-out signup, loaded access-review queue and preview/live supplier screens checked with no provider calls; fresh basic security scan passed. Tested release prepared but NOT published pending one explicit owner release decision; ABC callback still unconfirmed and Cloudways values inaccessible. Report: docs/activation-handoff-2026-11-12.md.
- [x] ABC sandbox preview implementation (Nov 12): official NEW "Storm Buddy 2.0" TPA confidential-client OAuth, environment endpoints/scopes, exact callback, Ship-To→branch, branch catalog/account pricing, documented order payload/confirmation/status, tenant checks and atomic no-ambiguous-retry submission. Migration 0083 applied; 36 focused tests, typecheck/build, rolled-back DB guards and signed-in draft/reload/mobile passed; QA drafts removed. No supplier request/order/publish. Live activation awaits ABC_CLIENT_ID_SANDBOX/ABC_CLIENT_SECRET_SANDBOX, exact portal callback confirmation and owner-approved deployment/UAT. Report: docs/abc-sandbox-preparation-2026-11-12.md.
- [x] Access lockdown (Nov 12): self-service company creation closed; signups land on a pending request screen; Super Admin approve/reject with audit; legacy record claim limited to super admins. Migration 0082. Rolled-back DB tests passed. Preview only.
- [ ] Review the 10 existing self-created companies (incl. 3 accounts created Nov 12) and decide which are legitimate — owner decision; nothing revoked.

- [x] QXO public-client PKCE correction (Nov 12): discovered realm endpoints, S256/openid offline_access, exact newlook callback, encrypted 15-minute single-use verifier bound to company/user/environment, environment-specific clients/refreshes and no QXO secret. Migration 0081 applied; SUPPLIER_TOKEN_KEY generated; 26 focused tests/typecheck/build and disconnected signed-in screen passed. Full suite 591 passed with two unrelated voice-billing failures. No live OAuth/order/publish; UAT awaits QXO_CLIENT_ID_UAT and QXO_API_SITE_ID. Callback registration CONFIRMED Nov 12 by Alex Castner (QXO) on the existing UAT client. Report: docs/qxo-pkce-2026-11-12.md.
- [x] Production Material Order repair (Nov 12): removed demo PO/job/catalog/practice banner from the real route; unified QXO, added verified company supplier settings/encrypted OAuth boundary, real job drafts/reference/ship-to/manual UOM lines, catalog adapter, review/explicit submit and receipt history. 20 focused tests/typecheck/build, signed-in draft reload, both styles/dark phone and rolled-back tenant/credential guards passed; QA draft removed. Report: docs/material-order-production-2026-11-12.md. Preview only; no supplier calls/orders.
- [ ] Supplier live activation — BLOCKED: QXO needs existing QXO_CLIENT_ID_UAT/QXO_API_SITE_ID (absent as of Nov 12 15:07 UTC; callback registration confirmed by Alex Castner) and an owner-approved publish, then one reviewed UAT order/receipt/account for Alex before production. ABC preview code is documented and tested but needs ABC_CLIENT_ID_SANDBOX/ABC_CLIENT_SECRET_SANDBOX, exact new-app callback/scope confirmation, owner-approved deployment and sandbox account/catalog/pricing verification before any separately approved sandbox order. SRS still needs its separate provider setup and confirmed order schema. SUPPLIER_TOKEN_KEY is configured. No production test orders or publish.

- [x] QXO readiness continuation: live production preserved; fresh two-rep plus unauthorized-user smoke passed magic-link acceptance, isolated seeded workspaces, denied cross-tenant access/reset, Jackie inbound/outbound, simulated QXO order, 11 pages, repeat login and own reset. QXO sign-up moved first and condensed on phones; CRM sign-in checked at 390px with no overflow. 22 tests/typecheck/build passed; exactly three QA logins/two workspaces and QA domain/events removed and verified zero. Real QXO inbox/link click and sender DNS remain launch blockers; no publish.

- [x] QXO self-service production release — deployed Nov 10 at owner direction; live https://newlook.stormbuddy.co/qxo-demo returned HTTP 200 and passed desktop/390px browser checks with no overflow or page errors; Gmail was rejected live without sending email. Exact qxo.com configuration, 22 tests, type check, and basic security scan passed; auth return allowlist includes newlook.stormbuddy.co/**.
- [ ] QXO real-inbox launch verification — BLOCKED externally: public DNS checks at 1.1.1.1, 8.8.8.8, and 9.9.9.9 found neither required notify.stormbuddy.co NS record. Add notify.stormbuddy.co NS ns3.lovable.cloud and notify.stormbuddy.co NS ns4.lovable.cloud at the DNS provider, verify in More → Emails, then confirm one real QXO inbox/link-click. No invitation was sent.

- [x] QXO self-service enrollment: exact qxo.com approval, magic-link sends, automatic isolated restricted-sales demo provisioning, unlimited/controlled capacity/rate limits/audit/revocation/emergency stop, non-QXO fallback. Two confirmed-user/rejected-domain/isolation/Jackie/navigation/repeat-login/cap/emergency QA and cleanup passed; 22 tests/typecheck/build pass. Actual QXO inbox receipt/link click remains unverified and sender DNS needs attention. Preview only; A–J report: docs/qxo-self-service-enrollment-2026-11-10.md.

- [x] Urgent QXO launch hardening: email-bound/forwardable personal invites, team expiry/limits/revocation, separate tenant roles, seeded demo/reset/navigation/Stormy/Jackie/QXO simulations verified with two QXO users plus personal-recipient and unauthorized QA users; 23 tests/build pass, all created fixtures cleaned, final 25-workspace/30-day code packet issued. Preview only, not published. A–J report: docs/qxo-sandbox-launch-hardening-2026-11-10.md.

- [ ] Owner explicitly authorized publishing on Nov 10: finish current storm-date and sandbox fixes, run security/build/tests, remove all QA fixtures, publish and report the deployment result accurately.

- [ ] Verify the Duval County 1.75-inch hail marker's actual source/date/unit and correct misleading displays; NOAA SPC confirms 1.75-inch hail diameter at 1 W Benavides on Nov 10 at 14:15 UTC, while other layers may not corroborate the single preliminary ground report.

- [ ] Partner sandbox end-to-end QA: temporary isolated rep verified signup/code redemption and fictional dashboard; fix Help/tour overlap, then verify tour, phone simulations, measurement, QXO simulation, Stormy, isolation/reset and clean up all fixtures. Preview only.

- [x] SEO review: corrected redirected-entry search/share defaults; initial HTTP metadata checks and signed-out browser entry passed, build OK. Sitemap intentionally not created: this CRM has no discoverable public content (entry redirects, partner/token pages are noindex, remaining pages are auth/account actions); sitemap finding left unchanged. No deployment.

- [x] Stormy Marketing foundation: proposed separate packages, brand onboarding, versioned approval-first drafts/calendar, metadata suggestions, manual export, recorded activity and conversational tools; 41 unit tests, 25 database checks and signed-in desktop/mobile draft/reload/approval/edit/cancel flow passed. Preview only. Report: docs/stormy-marketing-development-report.md.
- [ ] Marketing activation: verified billing bridge for the new product, owner approval, official tenant OAuth clients/provider permissions, publishing adapters and connected performance/attribution sources required. AI inference not verified without paid entitlement; Growth blog allowance needs owner definition. No live charges or publishing.

- [x] Collapse controls for lead widgets and individual roof/exterior measurement sections; signed-in collapse/reopen and unsaved input preservation verified desktop/mobile, 42 measurement tests passed, build OK; preview only. Report: docs/measurement-collapse-report.md.

- [x] Native mobile foundation: Capacitor iOS/Android projects, hosted HTTPS shell, startup/offline pages, camera/photos, location, sharing, system browser, back/keyboard, offline save blocking, push setup-required registration/revocation, deletion requests and production release checks.
- [ ] Native store release: real existing app IDs/signing references, app-link verification, APNs/FCM, privacy disclosures, deletion operations, brand assets, store-policy confirmation and physical-device builds required.

- [x] Dark map: replaced both CARTO layers with OpenFreeMap; signed-in Dark/Storm radar render without CARTO requests. Alert links/toasts preserve report coordinates/day; NWS warnings fit polygon. 24 tests passed; preview only.

- [x] Super-admin controls: persistent global/company Stormy/all-AI/account switches, audited restore, server AI checks and restrictive tenant RLS. Isolated tenant controls saved/restored and phone layout verified. clacy@tothpros.com has no existing login; current verified admin retained. Public integration/background bypass coverage remains open below.
- [ ] Complete account-cutoff audit of external integration/admin-client background paths; authenticated CRM, signing and crew access are guarded, but universal provider suspension is not yet verified.

- [x] Super admin: /super-admin, recorded analytics/status, separate platform access, verified owner grant, audited partner/admin assignments and last-admin protection. 15 tests/build OK; owner desktop/mobile and persisted access audit verified. Read-only Buddy Build overview, no raw backend/fulfillment editor. No publish. Report docs/super-admin-development-report.md.
- [ ] Current Storm Center marketing asset: map verified at 1920px (42 tiles); public release blocked by real tenant personal details and unavailable supported dedicated test-user session. Need authorized privacy-safe test tenant; no public asset or deployment.

- [x] Buddy Build: website service renamed and promoted to its own nav item (/dashboard/buddy-build) reusing the website_requests workflow — four paths (new site, rebuild, connect existing, update) matching the public stormbuddy.co/buddy-build offering, domain/services/areas/gallery/lead-routing/migration inputs, request history with fulfillment status, preview/live site links, withdraw-before-start, quote-required pricing. Marketing Center tab links to it (no duplicate module). 375 tests pass; signed-in desktop/mobile verified including a real update request (removed after test). Blockers: package prices unset (platform admin), no site editor/publishing connection exists so updates are team-fulfilled requests. Preview only, not published.
- [x] Marketing Center: brand profile, content/calendar drafts, paid email campaigns (audience preview with exclusion reasons, exact price before checkout, Stripe credit checkout, schedule/cancel, final-confirm send), permission-attested contact import, website service request workflow, Stormy marketing skill, provider webhook for bounces/complaints/unsubscribes. 13 new tests; 374 total pass; signed-in preview verified. Blockers: bulk provider secrets (MARKETING_EMAIL_*), platform pricing rates, and live Stripe are unconfigured — checkout and sending are blocked until set; no sends or charges possible now. Preview only, not published.

- [x] Contractor response foundation: First on the Door owner workflow, held draft queue/property alerts, channel/purpose/contact/tier guards, signed status receipt endpoint, explicit calendar confirmation and Stormy read-only planner. 100 tests pass; owner workflow save/reload desktop/phone verified; unsigned endpoint 503. Report docs/coordinated-storm-response-report.md. No sends, price approvals or publishing.
- [ ] Cross-project live response: HarborShield v2 receiver/sender, signed purpose/contact evidence, verified paid tier mapping, approved budget/providers and isolated round-trip acceptance needed. KoreKlient snapshot contains marketing pages, no agency backend. Other-project writes unavailable here; no signed positive queue/appointment flow verified.

- [x] Core/premium storm boundary: Core roofer alerts/manual follow-up preserved; separate paid live add-on, remote enrollment/legal evidence, opt-outs, quiet hours, budget and service-only event audit/dedup. 69 focused tests pass; signed-in property-panel disclosure desktop/phone verified; build OK. No sends/publish. Live activation still blocked as below; report docs/core-premium-storm-report.md.

- [x] HarborShield CRM-side foundation: explicit verified invitation acceptance, property IDs, separate homeowner consent/withdrawal, on-request stored MRMS checks/daily dedup, audited activity, local portal alerts and existing files/timeline/chat reused. 16 rule tests + 12 isolated security checks + 43 portal regression checks; homeowner consent withdrawal/reload and desktop/mobile verified. No outbound or publishing. Contract/report: docs/harborshield-integration-contract.md.
- [x] HarborShield confirmed-project CRM adapter/contract: tenant/property IDs, held sharing outbox, atomic versioned callback inbox, signing/replay checks and DB add-on/channel gate. 17 unit tests + 19 isolated live checks passed; build OK. No external API calls or outbound contact. Browser test account stuck loading, sharing UI flow not verified.
- [ ] HarborShield activation: needs deployed URL/auth and signing keys, matching portal callbacks, property-scoped storm/document/chat receivers, billing proof and legal/channel-contact review. No publish or dispatcher authorized. See docs/harborshield-integration-contract.md.

- [x] Severe Studios priority: first provider, exact pending status, admin integrations checklist/contact/copy request; null API/auth configuration, no guessed credentials. 24 tests passed; signed-in desktop/mobile navigation/copy/return verified, build OK. Fixed reproduced Leaflet delayed-zoom teardown error with nonanimated programmatic recenter. Preview only.

- [x] Live Storm Chasers in THIS CRM Storm Center: preserved map/NOAA; four official provider links, permission labels, official feed with observed/issued times, state/hazard/hail filters; 33 tests and signed-in desktop/mobile passed, real historical Oklahoma records and locate action verified, build OK. A–J report: docs/storm-chaser-access.md. Preview only, not published.
- [ ] Chaser in-app video/GPS: blocked for all four providers pending written commercial approval, approved embed/API documentation and any provider-issued credentials; no scraping or invented live status. SevereStudios offers licensed integration; costs need owner approval.

- [x] Storm tracker: radar-only hail triggers persistent glow, with separate spotter/cell labels; viewed-area hail legend also glows and radar starts visible. A changes: tracker/map; B reused: StormWatch, NOAA, existing glow; C DB: none; D integrations: existing MRMS/NEXRAD; E tests: 20 passed plus signed-in desktop/mobile, 17-second glow, neighborhood link and playback; F QC: PASS, build OK; G limits: 24h hail estimates aren't active-storm counts, upstream product timestamp remains unverified; H risks: radar default changes map appearance, SVG replaces canvas to avoid clearRect crash; I preview only, not published; J owner review. Oklahoma screenshot shows 47 viewed-area radar cells and storm precipitation; 21 stored tiles refreshed at 01:35 UTC.

- [x] Capture CRM screens: 48 reviewed PNGs + indexed ZIP in Files collection (Nov 6); available page views plus lead detail and Oklahoma desktop/mobile. Empty commercial account/catalog blocks record-dependent detail; Google photos unverified.
- [x] Oklahoma hail: ingestion fresh (125 cells in five Oklahoma tiles); map loaded only HQ radius while viewing elsewhere. StormMap now queries viewed center, constrains both tile axes, and Refresh reloads radar. Signed-in Oklahoma/refresh and mobile verified, 15 tests passed, build OK; not published.

- [x] Fix Stormy manual/page links: Owner Manual opens directly from saved chat; Guides/Academy links and Owner PDF download verified signed-in; all six PDFs return valid files; 55 regression tests pass, build OK. External-link review retained; not published.

- [x] Roof adjustment: per-box rotation handles/angle controls plus zoom in/out/reset and pan. Signed-in Avery report: rotation buttons/drag and zoom/reset verified; 22 tests pass, build OK. Satellite image unavailable in sandbox; photo alignment and saving rotated reports not visually verified. No scan, report save, or publishing in testing.

Approved plan: .lovable/plan/storm-buddy-platform-optimization-plan-2026-11-01.md

- [x] Step 1 — Navigation & global UX: + Create menu, breadcrumbs, global search, pinned favorites, recent pages (verified in preview)
- [ ] Step 2 — Unified customer & job records: customer record, Job Command Center (5 tabs), lead→job conversion
- [ ] Step 3 — Storm campaigns & canvassing integration
- [ ] Step 4 — Estimating & estimate-to-material-order workflow
- [ ] Step 5 — Business Management depth: job profitability formulas, aging, partial payments, payroll approval
- [ ] Step 6 — Stormy task routing + unified activity timeline
- [ ] Step 7 — Mobile field experience

- [x] P0 foundation: logins, companies, roles, data isolation, Phase 2 records in database (38/38 security tests)
- [x] Role-based workspaces: 7 roles, permission editor, teams, per-record access, health reports, sales steps, job assignments (80/80 security tests)
- [x] Feature breakdown PDF with screenshots

- [ ] Buddy Scope handoff: open straight in (no second sign-in), carry the address, auto-start measurement on "Yes" — needs changes inside the Buddy Scope app + shared sign-in
- Buddy Scope photo/measurement intake: StormBuddy side done; Buddy Scope app must send to /api/public/buddyscope/intake with a company connection key (blocked: needs Buddy Scope change)
- [done] Lead photos: add, name, folder, rotate, delete
- [done] Job Workspace upgrade on lead page (version history + customer sharing still open)
- [done] Storm Intelligence & Canvassing Center (Storm Center + Canvassing merged)
- [ ] English/Spanish switch on every screen
- [x] External Crew Portal: crews, secure invites, job package, material orders, requests, messaging, progress
- [ ] Master Production Readiness directive (14 phases) — Phase 4 crew portal done; awaiting owner pick of next phase
- [x] Trade Connect + My Vendors (StormBuddy side) — [ ] Trade Connect app must add the 'Add to My Vendors' button (prompt given to owner)
- [x] Hail history calibrated to hail-map sizes (smoothed radar), 731/731 days reloaded
- [x] Lead photo editor: zoom, circles/arrows/shapes, freehand drawing, text, save as edited copy
- [ ] Guided Photo Inspection spec (categories, checklists, templates, inspection PDF) — awaiting owner go-ahead
- [ ] Email domain: owner must add notify NS records at one.com (not found in DNS yet)
- [x] Diagnostic v4 + checklist PDF for Dave
- [x] HarborShield 360 Phase 1 (homeowner portal /home, invites, roadmap, 2-way files) + Phase 2 chat (customer chat, group/internal rooms, guest invites) — 43/43 tests
- [ ] HarborShield Phase 2 rest: signing from /home, email/push notifications (email domain not live) ; Phase 3: property profile, storm alerts, AI Concierge, marketplace links
- [x] Direct lead messaging (Chat with customer on every lead, shared with HarborShield My Messages)
- [ ] Connect StormBuddy to the old HarborShield 360 app (project e525c3b1): read its code, port what's missing, and decide how the two share data
- [x] Homeowner roadmap collapsible on both sides (contractor panel + /home) so pages stay short
- [x] HarborShield connection: use the new HarborShield built here (/home); old harborshield360.com site and old CRM retire — no link to the old app
- [ ] Retire old site: point harborshield360.com at this app once owner approves; move any old customer data in (needs export from old project)
- [ ] Visual color refresh (navy sidebar/toolbar, orange selection, #F0F4F9 canvas, colored KPI cards) — Command Center preview first, owner approval, then sweep other pages
- [x] Dashboard color palettes users can switch (toolbar palette button)
- [ ] Native BuddyScope inside StormBuddy (measure → estimate → proposal on the job, no embed/second login) — audit delivered, waiting on owner approval + usage-limit decision; keep current BuddyScope embed until native passes end-to-end
- [x] Macy Supplements page + job link + built-in Macy analysis + review/approve + package print + $125 order (checkout off)
- [ ] Macy adjuster email via Gmail + Outlook (needs per-company mailbox connection, human approval each send, reply matching)
- [x] $125 checkout for supplements (test mode)
- [ ] Writer directory inside StormBuddy (needs Writer Market data connection)
- [ ] Claim number / carrier / date of loss stored on jobs so supplements fill them automatically
- [ ] Share supplement docs/milestones to HarborShield homeowner
- [ ] Writer directory: link to Writer Market (needs its web address)
- [ ] Adjuster email from one company mailbox (needs Gmail or Outlook choice + connect)
- [ ] Contractor payments platform (Stripe Connect doc) — needs owner decision; built-in payments can't do Connect
- [x] Measure roof button on every lead (200/company/day)
- [x] Full roof measurement report (expand, full screen, PDF/print, history, waste)
- [x] Next-action cards open the lead itself (verified: opens /dashboard/leads/L-1040)
- [x] 1099 Contractor Tax Center (Accounting → 1099 Center tab): W-9 save w/ encrypted tax ID, year totals, recipient-copy print, delivery tracking — all verified. Open: IRS e-filing needs a paid provider (owner approval)
- [x] Stormy skills: books calendar appointments from chat + answers report questions (verified in preview)
- [ ] Tax1099 integration: selected by owner; roofing company pays fees. Blocked on confirmed API rates, per-company billing support, and provider onboarding; no live filings or charges authorized.
- [x] Dashboard: rearrange boxes (drag or arrows, saved per device, Reset)
- [x] Screenshot guide of every screen with explanations + glossary (PDF for Dave)
- [x] Guides & Downloads page (/dashboard/guides) — both PDFs served from /docs/, Download buttons verified to save real files (62,244 and 3,687,614 bytes, %PDF- headers)
- [x] Native Lead Generation foundation: Find/Details/Saved/Requests screens, preserved campaign demo, company-private activity and protected platform role; navigation and follow-up persistence verified.
- [ ] Pull existing lead-generation companies from Roof Lead Matchmaker: source must deploy the shared catalog contract in docs/roof-lead-matchmaker-handoff.md. Quotes/review publication, global administration and actual provider delivery remain blocked on its authenticated service; no copied directory or false delivery.
- [x] Paid preferred-vendor space in Lead Generation: prominent sponsored placements ordered by source administrator rank; paid visibility disclosed, review ratings independent (display/rules built).
- [ ] Paid preferred-vendor entitlement management and checkout: awaiting source-side admin connection and owner-selected price/billing cadence; no charges enabled.
- [ ] Sidebar visual redesign (mockup): navy logo header, light nav body, orange active item, decorative roofer-on-roof art at bottom with diagonal orange/navy divider; must not block nav, keep collapse + mobile working
- [ ] Push sidebar visually much closer to Curtis's mock-up: bigger roofer photo, cloud/bolt watermark in nav, white text on the orange active pill, taller navy brand header
- [x] Sidebar roofer photo as a faded background watermark with the menu text over it (mock-up style), not a solid block at the bottom
- [ ] Explain (and likely relabel/trim) the "Customer & property" phone/email fields on the lead page
- [x] Use the roofer photo from Curtis's mock-up as-is (he dislikes the generated one)
- [x] Fix the white line / unconnected seam at the top of the sidebar
- [x] More dashboard color palettes, NFL-team-colour themed (14 total, grouped menu)
- [x] Drag-to-rearrange widgets on the Jobs page and the lead page (same as Command Center), so e.g. property/hail map can sit at the top
- [x] Shorten the "My Pay" bar on the dashboard — it's far too tall/long, and make it stand out (money look: $ cues, stronger accent) since that's where the guy gets paid
- [x] Pay bar mood by last sale: green fresh → yellow after ~1 week with no sale → red glowing border after 2 weeks
- [x] Make the My Pay bar shorter in width — Curtis: "doesn't need to be that long"
- [x] Make the lead page's "Who & when" box make sense: drop the rep's own name, keep production/still needed, stop duplicating the road map
- [x] Owner-only Templates space: upload Word/PDF, paste, AI-generate; used in Documents & Contracts
- [x] Map street/satellite picker collapses to a small icon
- [x] Storm Intelligence: clicking a map pin opens a side panel with the address + street-level view (embed shows on deployed hosts; local preview shows a link)
- [x] Storm Intelligence copy: "free" dropped from the NOAA wording
- [x] Lead proposal builder with 4 designs, starter scopes, print/PDF
- [ ] Proposal access from inside a lead: opening a proposal must work and be one obvious click (owner report: "I am in the lead and I can't open the proposal", "make the path easier")
- [x] Lead page must stay put: opening a proposal (or any link) inside a lead should not bounce the user back to the dashboard
- [x] Proposals must open inside the lead (expand in place) with a visible Proposals button in the lead header — never bounce to the leads list
- [x] Dashboard "Hail detected" box: clicking it must open/zoom to the affected neighborhood (currently does nothing)
- [x] Dashboard: merge 'Hail detected' card and map hail box into one

- [x] Dashboard map auto-fits to monitored homes on open
- [x] Storm playback (radar loop) on maps
- [x] Storm map swaths: crisp nested size bands (isopleth layers) along the storm track, not a blended blob (Curtis's reference screenshot)
- [x] Storm map basemap: clean pale topographic style (Esri World Topo) with crisp nested hail bands drawn as vector polygons
- [x] Refresh Guides & Downloads: new screenshots + full feature breakdown (colors, Spanish, everything)
- [ ] QXO connection + live account/branch/pricing: inspect Material Order → QXO → Connect redirect and return flow described by Curtis, reuse it where present, then verify account/branch/prices. Keep submission disabled until verified; no production orders or publishing.
- [x] Measurements navigation: sidebar selects a lead, opens its built-in roof measurement, and returns with search preserved; measurement prompts/lead measurement links no longer go to Buddy Scope. Signed-in navigation verified; 18 tests pass. Existing shared mobile toolbar overflow remains outside this change.
- [x] Adjustable measurement boxes: drag corners, add/remove boxes, per-box pitch, live totals, saves as new report (original kept); areas scale from Google's measured plane areas, recomputed server-side; 16 math tests pass, signed-in drag/save verified
- [x] Simplify roof adjustment to one starting box plus optional additional boxes; 19 tests pass, signed-in drag/add/remove/cancel verified on Avery report, mobile report has no overflow; no report saved in testing. Satellite image unavailable in sandbox, so photo alignment remains unverified; not published.
- [x] Commercial Roofing MVP: properties/buildings/sections, low-slope takeoff, draft proposal, QXO not-connected status
- [ ] Commercial: change orders with e-sign approval (pending)
- [ ] Commercial NOT READY: progress billing/retainage, RFIs/daily logs/punch lists, maintenance contracts, manufacturer warranty registration, QXO live ordering
- [x] Stormy-first AI consolidation (registry, router, permission-filtered tools, audit log, Macy hand-off, /dashboard/stormy)
- [ ] Stormy: executive tasks skill (planned), social posting/outbound sending (needs connected accounts + confirm flow)
- [x] Stormy real skills: job summaries, pipeline Q&A, reports with missing-data disclosure, scheduling with confirm, role-based training
- [ ] Stormy material ordering skill (deferred by owner)
- [x] Command center "Measure a Roof" quick measure (address only, no lead); Google Places autocomplete replacing Photon; auto-measure on suggestion pick
- [x] Verified quick-measure addresses: 1715 Anchorage Dr Princeton TX, 3002 Meadowbend Cir Richmond TX (5,243 sq ft), 10339 Jennifer Cir Forney TX (3,052 sq ft) — all autocomplete and auto-measure on pick
- [x] Roof measurement calibration vs GAF QuickMeasure benchmarks (4 addresses): root cause diagnosed = Google segmentation misses eaves/sections (−3.4% to −29.0%); math, pitch, building match, projection all verified correct. Added "Trace on map" editor (editable lat/lng facet polygons over satellite imagery, per-facet pitch, add/remove facets, geometry-derived totals, saveTracedRoof server function, provenance labels). 257 tests pass, build OK, signed-in save verified. Satellite tiles don't render in the sandbox (key referrer-restricted) — Curtis must validate tracing on the live preview. Not published.
- [x] Map pins open the lead: dashboard map pin click navigates straight to the lead; storm map pin panel gained an "Open lead" button and clickable address (knock-zone and checked-address pins excluded). Verified signed-in: both paths land on /dashboard/leads/L-1037. Build OK; not published.

- [x] Putting Green saved scan/UI diagnosed: 53.945459 base vs 59.666667 order squares at 10% waste. Explicit quantities/export, manual structure groups/inclusion, preserved traced paths, excluded guides and server overlap guard; 48 roof tests pass, signed-in desktop/mobile controls verified, original record unchanged; build OK. Not published.
- [ ] Putting Green: fresh upstream/imagery, GAF diagram scope, actual main/shed outlines and corrected persistence require authorized-origin imagery and full report diagram; sandbox live Google validation unavailable.

- [x] Stormy can start Macy analysis (approval, dedupe, audit, status back)
- [x] iOS release prep (owner values pending): entitlement, AASA, deep links, privacy manifest, prototype wording, camera/auth, validation

- [x] Lead record Workbench (approved mockup): shared Workbench kit, folder header with live contact + Call/Text/Email, real status progression, file tabs, graph-paper measurements, clipboard estimate from saved proposal totals, chalkboard next action, binder details, appointment slip, ruled log, real photos, navy/cream shell. Built with WorkbenchKit; real data/empty states; desktop/mobile/dark checked. Preview only.
- [ ] Workbench rollout batch 2+: page-specific props (ledgers for tables, clipboards for forms, folder tabs) on leads list, jobs board, proposals/contracts, measurements, calendar, materials/vendors, financials, marketing, admin, dialogs. Global shell + paper cards already apply to every route.
- [ ] Workbench/Modern rollout: page-specific Workbench touches across remaining CRM pages, checked in both styles.

- [x] Make Stormy button bigger than Help button (Help smaller)
- [ ] Let user drag Stormy anywhere on screen; position persists; panel stays on-screen

- [x] Let user drag Stormy anywhere on screen; position persists; panel stays on-screen

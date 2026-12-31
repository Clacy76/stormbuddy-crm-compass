# Storm Buddy optimization roadmap


## Proactive Outreach (Dec 28, 2026, isolated draft)
- [x] Phase 1: button in Storm Intelligence & Canvassing, area handoff, six editable layouts, two-sided sample proof PDF, illustrative cost, on-device drafts. Not published, not merged.
- [ ] Phase 2 (waits on Curtis and print provider terms): vendor sandbox, verified address counts, real quote.
- [ ] Phase 3 (waits on Curtis): campaign QR links, inspection attribution, analytics.

## Company email default for lead messages (Dec 23, 2026) — preview only
- [x] Added the ready Company email as the default sender for general lead emails, retaining personal Gmail/Outlook choices, lead authorization, idempotent delivery and saved history.
- [x] 38 focused tests passed, including a rendered lead-composer check that Company email wins over personal Gmail without sending; automatic build is clean. Signed-in browser confirmed the active company's no-sender state without sending.
- [ ] BLOCKED ON COMPANY SETUP — no test proposal was sent. Muhammad's login has only Satanic Roofers, and that company has no Company email or personal mailbox connected. Connect and test a company-owned sender there before the requested proposal can be sent; no other tenant's mailbox or proposal was used.
- [x] Preview only: no publishing.

## Company email sending (Dec 23, 2026) — preview only
- [x] One mail server (SMTP) per company, set up by an owner/admin on Email; encrypted password; test email to the admin's own address required before staff can send.
- [x] Proposals: "Company email" delivery method (default when ready). Estimates, invoices, contracts: Email PDF now offers Company email, My Gmail or My Outlook.
- [x] Gmail and Outlook stay each person's own connection (decided Dec 23); no shared mailbox.
- [ ] NOT VERIFIED — no real mail server was used: sending is proven only against a local fake server in tests. The hosted (published) connection path and a real provider test need an owner to enter real details and press Send test.
- [ ] Release needs Curtis's sign-off; nothing published.

## Stormy team prospecting (Dec 22, 2026) — preview only
- [x] Stormy `prospectingPlan` (typed chat and read-only voice) + "Stormy prospecting recommendation" panel on Daily Team Plan; reuses Where to Knock ranking, roster/scorecard reads and the existing Save draft/Publish path. No migration, provider call, send or publish.
- [x] 16 new tests pass; full suite 1,187 of 1,189 (the two `concept-plan.test.ts` PDF `Blob.arrayBuffer` failures predate this work); typecheck and build OK.
- [ ] NOT VERIFIED — signed-in click-through (panel, editor prefill, live Stormy answer) was not run: it needs an isolated test company in the live database, which was outside this request's approval.
- [ ] LIMIT — area names are coordinates or saved list names (no geocoder call); company home area is per-device, so voice and devices without one fall back to the most recent plan's mapped target.


## Plan Builder calibration fixes — Dec 22, 2026

- [x] Scale check recomputed from current wall geometry; cleared when its reference wall is moved, resized, re-pointed or removed, including stale saved checks (read-only).
- [x] Underlay two-point calibration rejects out-of-range, non-finite and degenerate results instead of clipping; clipped widths never reopen as calibrated.
- [ ] Not browser-verified: clear-on-edit and underlay calibration in the live editor. Pre-existing: two PDF export tests in concept-plan.test.ts fail on Blob.arrayBuffer in the test environment.

## Unified lead contact editing — Dec 6, 2026

- [x] Reuse the lead editor for name, address, phone and email in one Edit contact action; retain confirmed deletion and saves.
- [x] Six focused tests and automatic build passed; signed-in lead showed one editor with all four fields, cancel preserved the record. No customer writes or publication.

## Lead name editing and deletion — Dec 6, 2026

- [x] Add Edit name and confirmed Delete lead to the existing lead header, preserving permissions and related records.
- [x] Passed 33 focused tests and automatic build; isolated signed-in owner verified name save/reload, delete cancellation, confirmed deletion/list reload, and desktop Modern/mobile Workbench confirmation with zero runtime errors. No platform grants or real customer changes; QA company removed. Preview-only.

## Lead → Invite to HarborShield 360 — Dec 2, 2026

- [x] Traced the lead invite: it produced a Storm Buddy /join link (Storm Buddy Login) and sent no email; no verification email was ever requested. App email domain is Active.
- [x] Added Send invitation / Copy HarborShield link using HarborShield's signed invite service, link-origin validation, explicit handling of existing/linked/ended invitations, the harborshield-invite app email and accurate per-link status. Old Storm Buddy page link relabelled. Evidence: docs/harborshield-integration-contract.md.
- [x] 24 focused and 1,156 full tests, build OK, signed-in preview check of the disabled state. Preview only; no signed call, email or migration.
- [x] CRM signing secret saved securely Dec 2; 43 focused contract/monitoring tests passed. Signed read using a made-up customer returned HTTP 401 unknown partner; no invitation, email or customer data sent.
- [ ] HARBORSHIELD SETUP — its project owner saves the same key as RENQUEST_SECRET_STORMBUDDY and confirmed company as RENQUEST_TENANT_STORMBUDDY, verifies active stormbuddy partner and deployed invite/auth redirects. Separate-project settings cannot be changed here. Then run an authorized QA-mailbox round trip before real invitations. See docs/harborshield-enable-status-2026-12-02.md.
## Current email capability and Arturo blocker — Nov 25, 2026

- [x] Verified production `d446ec2` includes send-only Gmail; preview `0dfccf5` has three later inspection/appointment commits. Reported Send via Storm Buddy, Gmail, and Outlook separately without sending email or reading mailbox contents.
- [x] Inspected current connector scopes/linkage and every distinct Arturo/Curtis connection and company membership. Arturo has no personal-mail connection on any identity; Curtis Outlook profile verification passes and Gmail needs reconnect. Official docs and safe non-consent checks neither prove nor disprove identity forwarding, so the conditional custom-OAuth fallback was not triggered.
- [x] Prepared the exact owner steps, updated current status evidence, removed stale Outlook linkage guidance, and passed 52 focused checks/typecheck plus signed-in browser checks. Fresh Gmail authorization reached Google's Sign in page with exact send-only scopes/callback and stopped before consent; nothing was published.
- [ ] GOOGLE FRESH CONSENT — Curtis must complete Email → Reconnect Gmail with `gmail.send` + `userinfo.email` to establish whether basic identity forwarding succeeds; stop after verified identity, with no email send. Google audience/verification remains owner-unverified. Immediate Arturo action remains Email → Connect Outlook from his company-owning CRM login.

## Inspection lead linkage and Plan Builder Coming Soon — Nov 25, 2026

- [x] Audit and repair Property Inspection launch, persistence, photos/findings/reports, lead history, Calendar links and cross-company rejection using stable authorized lead IDs.
- [x] Cover Plan Builder with a crossed-circle Coming Soon experience for standard users across dashboard, navigation, Stormy and direct routes while preserving data/code and any existing Super Admin preview.
- [x] Verify isolated QA desktop/mobile, Modern/Workbench, wrong-company denial, tests/typecheck/build; clean fixtures and commit preview-only.
- [x] Plan Builder Coming Soon cover applies to every role incl. platform Super Admin (tile, sidebar, search, lead, estimate). Direct route kept for Super Admin maintenance; not browser-verified.

## Lead-linked appointment and inspection scheduling — Nov 25, 2026

- [x] Made every valid Calendar month-grid date box a full-cell native button with hover/focus and keyboard/touch support; event cards are separate with propagation stopped, and adjacent-month boundary blanks are inert.
- [x] Verified blank-space/date-number/event clicks, Enter/Space, previous/next month boundaries and mobile with isolated QA; 1,136 tests, focused reruns, typecheck/build and zero browser errors passed; fixtures removed, no saves/notifications, preview-only.
- [x] Carried authorized stable lead IDs through direct lead, next-task, Sales Workflow, production, global Calendar, Stormy and sandbox-phone scheduling; client/contact/property/rep snapshots reset on lead changes, and ambiguous same-name legacy rows never auto-attach.
- [x] Reused one accessible create/edit editor with immediate company-scoped saves; signed-in desktop/mobile QA verified direct prefill, global picker, same-name isolation, rapid switching, save/reload/reschedule and lead display. Zero notifications; all isolated fixtures deleted.
- [x] Passed 54 focused and 1,133 full tests, typecheck and automatic build; preview-only with no publication.

## Gmail send-only — Nov 24, 2026

- [x] Inspected current linked custom client/offline support and authenticated authorization start: exactly gmail.send + userinfo.email, unchanged gateway callback; no Google consent or email. Existing grant returns reconnect, not verified basic identity.
- [x] Removed Gmail read/sync/reply-sharing paths in preview; preserved Outlook and stored data; added caller-authorized saved business PDFs and durable one-send reservations used by proposal and Gmail sender.
- [x] Updated help/privacy/catalog/status and reconnect guidance; 59 focused and 1,114 full tests passed, automatic build OK, signed-in fictional saved-PDF reviews/direct denials/mobile passed with zero page errors; fixtures cleaned. Evidence: docs/gmail-send-only-2026-11-24.md. Preview-only; no publication.
- [ ] GOOGLE / RELEASE — owner must securely confirm the linked client's Google branding/audience/send-only approval and run fresh no-email consent/basic-identity forwarding check; existing gateway docs do not prove /oauth2/v2/userinfo forwarding. Real sends and scoped public deployment need separate authorization; old production read/sync code remains until that approved release. No grants revoked.

## Embedded measurement technical-detail simplification — Nov 23, 2026

- [x] Remove Source & building match, requested/resolved provider details, IDs, coordinates, building-review controls, licensed-source tracing entry, and all provider-selection UI from regular users' embedded CRM measurement report; preserve property address, automatic property imagery, measurements, and simple imagery status/retry.
- [x] Keep the technical source/building and provider controls together for verified platform Super Admin only, with diagnostics-mode backend authorization on building review, ortho workspace creation, source selection/upload, and traced-report saves without weakening tenant/record checks.
- [x] Verify the exact embedded lead view as a company owner and as platform Super Admin, run full tests and automatic build/typecheck, clean temporary fixtures, and keep preview-only. Evidence appended: docs/crm-lead-provider-diagnostics-access-2026-11-23.md. Preview only; no publish.

## Lead measurement provider diagnostics access — Nov 23, 2026

- [x] Hid Image Resource Provider View from every non-platform-Super-Admin role in the CRM lead embedded measurement report; exposed it to Super Admin only as a deferred, collapsed admin control after the ordinary property imagery and results.
- [x] Added server-side is_super_admin enforcement to diagnostics-mode workspace reads, selection saves, reference uploads and deletion while retaining existing record/tenant permission checks and ordinary tracing/property-picture access.
- [x] Passed 1,079 tests, automatic typecheck/build and signed-in fictional owner/sales/Super Admin checks; direct sales diagnostics reads/saves/uploads were denied, ordinary workspace retrieval remained allowed, and Super Admin made zero diagnostics requests before expanding and one after. Evidence: docs/crm-lead-provider-diagnostics-access-2026-11-23.md. Preview only; no publish.
- [x] Uploaded screenshot follow-up: current lead report has no provider-placeholder text over the roof-geometry canvas and presents the separate Google property picture/error/retry above it; no provider overlay or measured-geometry change.
- [x] Removed the temporary fictional measurement and owner/sales registrations and memberships; cleanup query confirmed zero remaining test rows. Actual Google tile acceptance remains NOT VERIFIED in this sandbox.

## CRM lead inline Google imagery — Nov 23, 2026

- [x] Replaced the lead Overview's keyless Google iframe with the existing supported satellite viewer, without touching standalone BuddyScope or other map paths. Leads without coordinates reuse the latest authorized saved-measurement building/property center rather than guessing or making another geocoder request.
- [x] Passed 6 focused and 1,076 full tests, typecheck/build and signed-in read-only checks of Tiffany Antony's CRM lead Overview and saved report: both supported viewers present, no lead/report keyless iframe, 1,343 sq ft and three roof shapes preserved, provider failure/retry available and zero page errors.
- [x] Removed the shared loader's permanent newlook.stormbuddy.co hostname block so a future customer-owned authorized key can work; Google still evaluates and rejects the currently managed key on unauthorized origins.
- [ ] GOOGLE ORIGIN ACCEPTANCE — actual satellite tiles remain NOT VERIFIED because live Google rendering is unavailable in this sandbox. Owner must validate display/pan/zoom on the authorized Lovable preview; newlook.stormbuddy.co still needs a customer-owned browser key. Preview only; no publish.

## Supported Google satellite in saved CRM measurements — Nov 23, 2026

- [x] Traced Leads → lead overview → Roof measurements → Open measurements: saved roof totals and geometry are independent of imagery; the blank geometry panel is an intentional provider-separation fallback, while the temporary property-picture panel used a keyless embed rather than the configured Maps JavaScript API.
- [x] Replaced only the CRM measurement picture viewer with the configured supported Maps JavaScript satellite map, centered on the saved building/property coordinates, with real pan/zoom, attribution, loading/provider/no-tile states, retry/wider-view actions and no geometry overlays or synthetic imagery.
- [x] Found and corrected the second root cause: Solar planes/panels were projected around the geocoder instead of their saved building center, placing Tiffany's three shapes off-screen. Moved geometry explanatory text outside its zoom canvas without changing saved coordinates or calculations.
- [x] Passed 38 focused and 1,076 full tests, typecheck/build and signed-in read-only lead/saved-report checks with Google requests deliberately blocked: totals unchanged, three shapes visible, supported loader and retry confirmed, no measurement keyless request and zero page errors. Evidence: docs/crm-measurement-google-satellite-2026-11-23.md.
- [ ] GOOGLE ORIGIN ACCEPTANCE — actual tile rendering cannot be live-tested in this sandbox. Owner must validate satellite display/pan/zoom on the authorized Lovable preview. The managed key remains unauthorized on newlook.stormbuddy.co; that domain needs a customer-owned browser key before a separately approved release. Preview only; no publish.

## BuddyScope image display — Nov 23, 2026

- [x] Inspected all three uploaded screenshots and the separate Buddy Scope project's read-only source at commit `4a125283`: Maps JavaScript workspace, Street View, report static imagery and satellite panel counting all depend on the rejected website browser key; saved measurements and uploaded photos are unaffected.
- [ ] BUDDYSCOPE PROJECT FOLLOW-UP — that separate project must be opened for its own repair. Display-only satellite can reuse the keyless picture viewer without enabling tracing; report export and AI panel counting need an authorized image-source path rather than an iframe substitute. No BuddyScope code, credentials, provider settings or deployment changed here.

## Google property picture availability — Nov 23, 2026

- [x] Inventoried measurement selector/report, lead property map, screenshot-import verification, storm-map pin panel, exterior measurements, licensed tracing/upload flow, backend scan/imagery functions, APIs and database routines; preserved provider separation and tracing restrictions.
- [x] Replaced the pin panel's rejected key-based Street View embed with the verified keyless satellite picture and direct Street View alternative; Google pictures stay off independent uploaded-imagery reports.
- [x] Passed all 1,071 tests, typecheck and build; signed-in visual checks passed for Tiffany's measurement and a real map pin, with zero rejected keyed requests. Street View opened Google correctly but reported no imagery at the checked John Test property, so availability remains address-dependent. Preview-only; no publish.

## Commercial tower and skyscraper concepts — Nov 22, 2026

- [x] Removed the floor-count product cap and Stormy's 100-floor validation; added searchable/scrollable floors, range/count duplication and explicit storage/request-limit errors.
- [x] Typical copies receive independent geometry/trade IDs but exclude private photo additions and file underlays; active-story editing, whole-project undo and immutable per-floor revision saving are preserved.
- [x] Passed 1,068 tests/typecheck and fictional 3-story home plus 50-story tower browser checks: floors 2/3/50 edits, 360/5,000 sq ft totals, adjacent stairs, persistence, 3/50-page PDFs and real Stormy floor-50 targeting. Simplified tower elevation/3D passed. Preview-only; no publish. Evidence: docs/commercial-tower-plan-builder-2026-11-22.md.

## Multi-story Plan Builder — Nov 22, 2026

- [x] Add project-defined story counts, floor selection, names, heights/elevations, shared origin, optional below-floor outline, isolated native editing and whole-project undo; support independent typical-floor duplication and non-mutating scale verification.
- [x] Preserve old one-story revisions and existing tenant/lead authorization, immutable revisions, additions and trade layers; add validated paired conceptual stair links and per-floor/total areas.
- [x] Add selected/all-floor PDF export and stacked conceptual elevation/rotatable 3D; extend typed Stormy intents for named floors and typical-floor copies without cross-floor overwrites.
- [x] Passed 1,064 tests/typecheck and signed-in fictional five-floor drawing, isolation, stairs, undo, scale, views, save/reopen and five-page PDF checks; real Stormy added/duplicated floor six and saved revision two. Legacy one-story save/reopen and original storage shape passed. Preview-only; no publish. Evidence: docs/multistory-plan-builder-2026-11-22.md.

## Property Inspection photos — Nov 20, 2026

- [x] Preserved owner-profile work and existing health-report routes, record kind, IDs and embedded photos; applied inspection-scoped private-storage authorization in migration `0137_authorize_property_inspection_photos`.
- [x] Renamed visible navigation, headings, workflow labels and guide source to Property Inspection; added Take Photo, Upload Photos, automatic draft saving, previews, removal and PDF inclusion.
- [x] Passed 1,048 full tests, focused photo/camera tests, clean builds and signed-in fictional-owner browser checks for navigation, both actions, draft/existing reloads, failed/unsupported uploads, cancellation, PDF photos, removal and mobile overflow. Fixed duplicate draft creation and cancellation-listener timing found by browser tests; cleaned all test records/files.
- [ ] PHYSICAL NATIVE ACCEPTANCE — rear-camera direction and existing permission-denied handling are implemented, but an actual iOS/Android camera denial/capture was not device-tested. Web file/camera fallback is verified. Preview-only; no publish. Evidence: docs/property-inspection-photos-2026-11-20.md.

## Company Profile and My Profile settings — Nov 20, 2026

- [x] Reused the existing Settings route, canonical companies/profiles records, private company-branding logo record and invoice consumer.
- [x] Added validated company contact/address fields, private user contact details, owner-only company/logo writes, and an atomic personal-profile save without changing authentication email.
- [x] Passed 36 focused checks, 1,040 full tests, typecheck/build, signed-in fictional-owner save/reload and logo lifecycle, mobile, Accounting branding reuse and seven rollback-only authorization checks. Evidence: docs/company-my-profile-settings-2026-11-20.md.
- [ ] EXTERNAL ROLE ACCEPTANCE — temporary sales-user creation was unavailable; sales sidebar preview and direct database denials passed, but a separate real sales login/read-only Company Profile browser check remains unverified. Preview-only; no publish.

## Current manuals, screenshots and feature inventory — Nov 20, 2026

- [x] Audited the seven existing manuals and current app capabilities; preserved owner/staff focus with short customer and crew access notes.
- [x] Captured 67 fresh fictional-sandbox images: 48 CRM screens/workflows plus 19 palette/dark/Workbench examples; no real customer lists or credentials were used.
- [x] Rebuilt all seven PDFs (142 pages) with the 97-capability inventory, current instructions, access states and external-provider limitations; visually inspected every page and rechecked the final Guides captures.
- [x] Added the shared searchable inventory to Guides & Downloads with accurate dates, page counts and download sizes; all seven downloads returned HTTP 200, application/pdf and %PDF-.
- [x] Passed 27 focused tests, all 136 files/1,033 tests, TypeScript, current build OK, desktop/mobile inventory checks with zero browser errors and no mobile overflow. Preview-only; no publish or provider writes. Evidence: docs/manuals-feature-inventory-2026-11-20.md.

## Company-owner diagnostic scope and verified release — Nov 19, 2026

- [x] Confirmed the actual live deployment from production HTML metadata: full source SHA `9673bdc2d92e518568f4094dfd39eb66535335f4`, published 2026-11-19 15:44:34 UTC. Reviewed all 23 commits from historical `c4e7ee1`: supplier, approved Workbench, email/meeting, diagnostic and owner-vendor work was already explicitly requested and is already live; it is not pending in this release.
- [x] Replaced super-admin-only diagnostic fulfillment with shared platform-super-admin OR actual company-owner authorization. Owner queries are filtered before private reads to owned companies and their team users; platform-private Renquest/admin inventories are not queried for company owners. Non-owners and outsiders fail closed without role grants.
- [x] Added owner/non-owner/outsider/query-isolation unit coverage and hid System Status from non-owner company navigation while retaining the separate platform-super-admin link. Restricted grant-revoke controls to the platform view.
- [x] Passed 37 focused tests, 130 files/992 full tests, typecheck/build and Modern/Workbench/mobile preview checks. Published scoped app revision `5495a8872af6ced8e402ff1c33725abebc2a0d79`; verified the exact production SHA, live v3/Production status read and sales-preview mobile navigation with zero browser/same-origin errors. Updated diagnostic evidence. No provider side effects. Separate non-super-admin company-owner browser acceptance remains unavailable; unit tests cover owner/non-owner/outsider scope.

## Owner-only crew and vendor management — Nov 19, 2026

- [x] Inspected the existing role schema, crew/vendor routes, RLS/RPCs, inline/quick-add/import paths, production assignment and Stormy/tools before editing; preserved tenant/privacy and platform-superadmin boundaries.
- [x] Enforced company-owner-only create/edit/delete/approval/payment-detail management in applied migration `0134_owner_only_crew_vendor_management`, server functions, legacy CRM vendor records, imports, inline job entry and Stormy. Approved means active + owner license/insurance verified; safe non-owner lookup excludes private notes and vetting details.
- [x] Removed salesperson and non-owner manager crew/vendor management links and direct-route access while retaining owner Add crew/Add vendor paths; updated the system diagnostic and user guidance to describe legitimate restrictions accurately.
- [x] Passed rollback-only owner/sales/sales-manager/PM/office/admin/outsider direct-policy tests, 51 focused then 985 full tests, typecheck/build, and 10 Modern/Workbench/mobile browser screenshots with zero errors/mutations. Confirmed zero leftover QA records; made no real crew/vendor/payment changes or role grants. Separate non-owner browser sessions remain unverified.
- [x] Consolidated exact permission/navigation changes and evidence in `docs/system-pathways-diagnostic-2026-11-19.md`; committed preview app revision without publishing unrelated work. Shared database policy is applied now, so stale production non-owner controls fail closed until the comprehensive app release.

## Full system pathways diagnostic and release audit — Nov 19, 2026

- [x] Inventoried 110 route registrations, 48 canonical destinations, 22 APIs, scheduled jobs and 28 provider paths; consolidated completed/in-flight email, meeting, supplier, weather and measurement work without duplication.
- [x] Extended the owner-only `/dashboard/access` page into System Status / Connections with real configured/connected/tested/runtime states, safe timestamps/errors, environment, ownership and exact destinations. Per-user mail/meeting and company supplier/accounting states expose no secrets or private content.
- [x] Passed 87 browser checks across 80 unique owner/admin/real/sandbox/public paths in Modern, Workbench and mobile with zero browser/same-origin errors; repaired Stormy's crew link, BuddyScope's stale endpoint, QuickBooks stale sync claims, paid-company counting and MRMS failure signaling. Existing sandbox and real records remained unchanged.
- [x] Passed 975/975 tests and a clean build; compared the owner-identified `c4e7ee1` production baseline with 21 pre-existing unpublished commits. Did not publish because that release also bundles previously preview-only Workbench and supplier/email/meeting work requiring comprehensive owner release review.
- [x] Delivered `docs/system-pathways-diagnostic-2026-11-19.md` with route/integration coverage, evidence, repairs, remaining blockers, untested dynamic/token routes and one prioritized owner checklist. No orders, emails/invitations, external meetings/events, consent, credential rotation, charges/refunds or destructive changes.
- [x] RELEASE REVIEW COMPLETE — production metadata proved all 23 historical commits through `9673bdc` were already live and explicitly requested; only the scoped owner-access correction `5495a88` was added and verified on production. No blanket re-approval or unrelated bundling was required.
- [ ] EXTERNAL ROLE ACCEPTANCE — no existing authorized non-owner partner/salesperson/customer sessions were available. Display-only owner role preview is not RLS evidence; valid saved detail routes and valid invite/crew/signing completion remain unverified without those contexts/tokens.

## Zoom and Microsoft Teams connection pathways — Nov 19, 2026

- [x] Rechecked native catalogs: Teams is enabled but has zero workspace clients; Zoom has no native connector. Preserved separate Teams OnlineMeetings consent and documented that Outlook mail access is insufficient.
- [x] Implemented official Zoom General OAuth, exact state/callback handling, encrypted per-user/company access + rotating refresh tokens, profile verification, refresh/revoke/reconnect and real scheduled/instant meeting API support. Fixed the Teams popup never navigating to Microsoft.
- [x] Reused Plan, dashboard Meet now, Briefing and manual-link controls with truthful setup/error/create states, tenant/host authorization and preserved Modern/Workbench/mobile designs. Applied and verified the narrow Zoom OAuth-state database extension.
- [x] Passed 47 focused then 23 focused retests, 970/970 full tests and a clean preview build. Signed-in Plan/dashboard checks passed in Modern, Workbench and 390px mobile with zero overflow, browser errors or provider requests. Production read-only check confirmed the older manual-only Zoom/disabled Teams release. A–J evidence: `docs/zoom-teams-pathways-2026-11-19.md`.
- [ ] EXTERNAL — Zoom: owner must create the General OAuth app with the documented two scopes/callback and save `ZOOM_CLIENT_ID` + `ZOOM_CLIENT_SECRET`; real consent/provider acceptance remains unverified.
- [ ] EXTERNAL — Teams: owner must register/link the Entra-backed Teams App User Connector client with offline access and OnlineMeetings.ReadWrite; real consent/provider acceptance remains unverified. No publish, consent, email, invitation or actual external meeting occurred.

## Workbench pencil and estimator clipboard refinements — Nov 19, 2026

- [x] Refined only Plan Builder's pencil with a thicker faceted golden barrel, left pink eraser/brushed ferrule, right exposed-wood cone/graphite tip, shadow and overlapping oxblood keeper; preserved the approved portfolio.
- [x] Replaced only Workbench Create Estimate's green grid clipboard with worn dark walnut/charcoal board, brushed-steel spring clip, ivory ruled quantity/total sheet and calculator glyph; preserved live labels, footprint, route and responsive/keyboard behavior.
- [x] Inspected signed-in normal-scale desktop/mobile screenshots; both keyboard/click destinations passed, 144px desktop and 133.2px mobile footprints matched, Modern remained unchanged, and no overflow/browser errors occurred. Passed 11 focused appearance/routing tests, typecheck and preview build; committed preview-only without unrelated release.

## SRS/RoofHub 2.0 audit — Nov 19, 2026

- [x] Traced generic adapter versus official SIPS `client_credentials` authentication, current endpoints/settings, tenant isolation, customer/branch/job-account, UOM/catalog/pricing and templates. Confirmed no legacy admin/first-any credential fallback in 2.0.
- [x] Verified zero SRS connections/credentials/OAuth states/orders and only `SUPPLIER_TOKEN_KEY` present. Corrected SRS to server-to-server client-credentials authentication/reauthentication without browser OAuth; added HTTPS same-origin read guards, fail-closed account–branch pairing and null-price protection.
- [x] Added six SRS tests including a mocked JSON client-credentials token request; 11 focused and 952 full tests plus typecheck passed. Signed-in preview shows exact missing `SRS_CLIENT_ID`, `SRS_CLIENT_SECRET`, `SRS_API_BASE_SANDBOX` with actions disabled. Fictional standard job-linked unpriced draft saved/listed/reopened with zero RoofHub requests; all QA rows removed and read back at zero.
- [x] Documented remaining customer-validation/job-account/UOM/template/read gaps and exact source-only Cloudways command in `docs/srs-roofhub-audit-2026-11-19.md`. Preserved weather, Workbench, ABC and QXO; no provider calls, orders, login/consent, webhooks, email, credential rotation/migration, Cloudways changes or publish.

## Approved Workbench satchel, drafting portfolio and open cabinet — Nov 19, 2026

- [x] Matched Create Job to the cognac distressed-leather satchel with thick curved overlapping flap/deep shadow, two prominent antiqued-brass flap snaps, cream perimeter stitching, rounded bottom and ivory ruled work order. Removed the bow, eyelets, canvas artwork and retired texture.
- [x] Matched Plan Builder to crackled oxblood leather with contrast stitching, full wooden pencil in centered leather loop, taped translucent taupe tracing paper with ivory plan lines, warm cream serif/italic labels and bottom-center leather strap/brass snap. Removed the opaque note and side closure.
- [x] Rebuilt Add Lead as a perspective open-top worn slate-blue cabinet with receding dark interior, five staggered tabbed manila folders and three cream sheets, dimensional lip/sidewalls, pressed front and prominent brushed-silver recessed pull.
- [x] Preserved 144px desktop footprints, routes, responsive behavior and other areas. Inspected signed-in normal-scale desktop/mobile renders; keyboard/click navigation passed for all three on both layouts with no page errors or horizontal overflow. Typecheck and preview build passed; committed preview-only.

## Workbench Add Lead filing cabinet — Nov 19, 2026

- [x] Replaced only Add Lead's notebook with a miniature slate-indigo powder-coated metal filing cabinet, three staggered tabbed manila folders, two cream papers, dimensional sheet-metal rim and recessed pull; preserved live labels, route, 144px desktop tile sizing, keyboard access and mobile layout. Removed the superseded notebook-only texture.
- [x] Verified Create Job retains its canvas texture and bow. Inspected normal-scale desktop/mobile screenshots; desktop keyboard and mobile click navigation passed with no page errors or horizontal overflow. Typecheck and preview build passed; committed preview-only without publication.

## Workbench Add Lead and Create Job visible fiber textures — Nov 19, 2026

- [x] Added distinct localized macro material imagery for woven indigo bookcloth and coarse burnt-orange canvas; applied it at visible 200px texture scale to the faces, flap and stitched pockets, with natural wear, dimensional shadows, clean labels, intact bow and stacked cards.
- [x] Inspected normal-scale desktop/mobile screenshots beside Plan Builder's leather. Desktop keyboard and mobile click destinations passed, with no page errors or horizontal overflow; typecheck and preview build passed. Kept preview-only without unrelated publication.

## Workbench Add Lead and Create Job material refinement — Nov 19, 2026

- [x] Refined only these two Workbench tiles: Create Job gained a dimensional flap, recognizable tan two-loop cord bow and brass eyelets; Add Lead became a muted-indigo pocket notebook with layered prospect cards, copper detail and embossed person-plus artwork. Preserved Plan Builder, Modern, routes, sizing and keyboard/mobile behavior.
- [x] Browser-checked desktop/mobile appearance and both destinations, including desktop keyboard and mobile touch navigation, matching neighbor dimensions/baselines, no horizontal overflow or page errors, and unchanged Modern actions. Typecheck and preview build passed. Kept preview-only so unrelated QXO work is not released; commit and release status are reported in chat.

## Workbench Create Job tile — Nov 19, 2026

- [x] Replaced only the Workbench orange folder with the approved burnt-orange canvas field job jacket, ruled work order, stitched pouch and brass snaps while retaining the hardhat, live text, route, keyboard access, dimensions and mobile layout.
- [x] Browser-verified Create Job and Plan Builder on desktop/mobile, including desktop keyboard and mobile touch destinations, matching neighbor dimensions/baselines, no horizontal overflow or page errors, and unchanged Modern actions. Typecheck and preview build passed. Kept preview-only because unrelated QXO parser work remains unpublished; commit and release status are reported in chat.

## Workbench Plan Builder tile — Nov 19, 2026

- [x] Replaced only the Workbench Plan Builder tile's duplicated estimate clipboard with a dedicated `plan` ToolKind and scoped oxblood leather portfolio, stitched edge, taped inline floor plan, looped wood pencil and brass closure; preserved its slot, route, dimensions, Modern appearance and neighboring actions.
- [x] Browser-verified desktop/mobile appearance and equal estimate/plan alignment, both click destinations, no mobile horizontal overflow, unchanged Modern action and zero page errors. Typecheck and preview build passed. Kept preview-only because existing unrelated unpublished QXO parser work must not be bundled blindly; commit and precise release status are reported in chat.

## QXO 2.0 UAT verification — Nov 19, 2026

- [x] Traced current UAT/production credentials, PKCE realms/endpoints, exact canonical callback, per-company connection/token state and account/branch/catalog/pricing/draft paths. Preview and live both report only `QXO_CLIENT_ID_UAT` and `QXO_API_SITE_ID` missing for UAT; `SUPPLIER_TOKEN_KEY` is present, production client is absent, and zero QXO connections/credentials/OAuth states exist.
- [x] Verified QXO's public discovery/OpenAPI metadata and safe preview/live callback behavior. Fixed the documented `AvailableAccounts` parser (`accountLegacyId` plus account-bound branch) in both account-loading paths while retaining legacy shapes and rejecting closed/inactive choices. Passed 21 focused and 946 full tests, typecheck and preview build.
- [x] Saved and reopened a fictional non-sandbox job-linked unpriced QXO draft with submission disabled and zero provider requests; removed the temporary job/draft/event and verified zero retained QA rows. No OAuth login/consent/token mutation, authenticated provider read, order, webhook, email, Cloudways change, ABC/weather change or publish occurred.
- [x] Curtis saved `QXO_API_SITE_ID`; signed-in runtime checks confirm the preview server sees it, while live still lists it missing because no new publish occurred. A single safe UAT authorization GET used the recovered public client ID, fresh in-memory state/S256 PKCE and the exact canonical callback. QXO returned HTTP 400 **Client not found** before any login form, consent, redirect or token step. No credentials/state/tokens were logged or persisted, and no production test occurred.
- [ ] Real UAT OAuth/accounts/branches/catalog/pricing remain BLOCKED. Do **not** save the recovered ID as `QXO_CLIENT_ID_UAT`: UAT rejected it as **Client not found**, before redirect validation. One next step: ask Alex/QXO to provide the enabled UAT public client ID, or enable this client in the UAT realm and associate `https://newlook.stormbuddy.co/api/public/suppliers/callback`; then save only the confirmed UAT ID in Project Settings → Secrets. Live also needs a later separately authorized publish to receive the already saved site ID. Report: `docs/qxo-uat-verification-2026-11-19.md`.

## ABC provider authorization 400 — Nov 19, 2026

- [x] Reproduced the exact ABC-branded generic 400 before login/password/consent/callback/token exchange. Provider request ID `av6IKvtFxOXT2EEm_wkzmwABqBI`; no full URL, client ID, secret, state, code or session was logged.
- [x] Official docs and live sandbox metadata confirm the current realm/endpoints, `response_type=code`, all seven scopes and Basic confidential-client method. Safe GET variants ruled out space encoding, every individual scope removal and adding `sourceSystem=1520`; no concrete app request defect or justified code/portal/credential change was found. The earlier handoff check was syntactic only, not provider acceptance.
- [ ] ABC authorization remains provider-blocked before login. Next action: give ABC API Support the safe request ID/realm/response-type/registered-redirect diagnostic in `docs/abc-provider-authorization-400-2026-11-19.md` and ask whether the client ID, redirect association, or authorization-code grant configuration was rejected; do not send the full URL or secrets or change registration again first. No orders, account changes, webhooks, emails, weather changes or publish occurred.

## ABC published-runtime secret parity — Nov 19, 2026

- [x] Verified Curtis's publish at 05:15:08 UTC, revision `ba433e4`, with no unpublished changes. Production and preview now both recognize `ABC_CLIENT_ID_SANDBOX`, `ABC_CLIENT_SECRET_SANDBOX` and `SUPPLIER_TOKEN_KEY` through the existing request-time server `process.env` path; Connect is enabled and no setup warning appears.
- [x] Captured the live sandbox authorization handoff with client-ID/state presence and the exact canonical callback while aborting ABC before sign-in. No Worker-env rewrite, secret move/re-entry, code fix or new publish is needed. The earlier report was preview-only and did not explain that production receives newly saved secrets at the next publish; the immediate old screenshot could reflect propagation or a stale open page, not a reproduced persistent cache defect.
- [x] Curtis attempted the secure sign-in; the resulting provider 400 was reproduced and is tracked above in `docs/abc-provider-authorization-400-2026-11-19.md`. Ship-To/branch/catalog/pricing remain unverified. No order, webhook, email, account change or publish occurred in this parity follow-up.

## ABC 2.0 sandbox supplier verification — Nov 19, 2026

- [x] Traced current ABC sandbox OAuth/environment/callback, connection/credential records, Ship-To/branch, catalog/pricing and lead-to-draft paths. Verified fictional lead/job prefill and unpriced draft save/reopen with submission disabled; the QA draft was removed.
- [x] Confirmed `SUPPLIER_TOKEN_KEY`, `ABC_CLIENT_ID_SANDBOX` and `ABC_CLIENT_SECRET_SANDBOX` by runtime presence only. Reproduced and fixed the old QXO-only database rule that rejected ABC's required callback; migration 0132 now binds ABC only to `https://newlook.stormbuddy.co/api/public/suppliers/callback` while preserving QXO/SRS isolation.
- [x] Signed-in blocked diagnostic now captures the exact sandbox authorization URL, callback, scopes, client-ID/state presence and zero provider-page load. Final counts: zero ABC connections/orders/consumed states; two unused diagnostic states expire automatically. Passed 33/33 focused and 944/944 full tests.
- [x] Curtis subsequently registered the exact canonical callback as an additional ABC portal URI and published at 05:15:08 UTC. Production secret parity and syntactic handoff generation were verified in `docs/abc-published-runtime-secrets-2026-11-19.md`; the later provider 400 blocks authorization before Ship-To `2010466-2`, branch `340`, all 11 supplied items and account pricing can be checked. No token/provider account read, order, webhook, email or Cloudways change occurred.

## Storm Buddy 2.0 weather source and map audit — Nov 19, 2026

- [x] Traced actual NOAA MRMS/SPC/NWS/NCEI, Iowa Mesonet, Nominatim and RainViewer paths, active managed schedules, stored/live source times and provenance. No 2.0 weather dependency on legacy Cloudways hail files/endpoints; removed only the old login handoff. Cloudways and the database were not modified.
- [x] Repaired stale hail bounds carrying into a wind point, added explicit point/bounds evidence labels and coordinate-based MRMS area labels, and verified real affected-area selection, hail/wind-only modes, Show All Weather and Back/Forward in Modern, Workbench and mobile.
- [x] Hardened MRMS product/grid/time decoding and transient retries; rejected malformed coordinates/rings; made history failures visible and independent. Passed 944/944 tests, typecheck and preview build. No migration or production publication. Full evidence and residual atomic-write risk: `docs/weather-source-map-audit-2026-11-19.md`.

## Frame-safe Gmail/Outlook OAuth launch — Nov 19, 2026

- [x] Replaced the named preview window with a synchronously opened `_blank` top-level OAuth popup while preserving the same-origin one-time-code return and added a synchronous single-attempt guard/shared busy state. No CSP/provider setting was changed.
- [x] Verified from a real iframe: exactly one `_blank` top-level Google popup on double-click, preserved state/`response_type=code`/exact connector callback, and an explicit safe new-tab link when popups are blocked. Closed before account selection/consent; zero browser page errors. Outlook shares this launcher but still awaits project linkage.
- [x] Passed 20/20 focused tests, 933/933 full tests and a fresh preview build. No migration or production publication; unrelated accumulated work remains unpublished. Interim: open the Lovable preview in a new tab before connecting email. Report: `docs/frame-safe-mail-oauth-2026-11-19.md`.

## Outlook App User Connector linkage and visibility — Nov 19, 2026

- [x] Inspected the configured Microsoft Outlook App User Connector without reading secrets: one existing multi-tenant/personal-capable client (`tenant_id: common`), offline access allowed, but `linked_to_current_project: no`. `MICROSOFT_OUTLOOK_APP_USER_CONNECTOR_CLIENT_API_KEY` is absent; the Gmail key is present. No duplicate client or tool-level connection was created.
- [x] Confirmed the existing server flow already requests only delegated `openid`, `profile`, `email`, `offline_access`, `User.Read`, `Mail.Read`, and `Mail.Send`, uses the connector-gateway callback, supports work/school/personal account selection, verifies only the Microsoft profile after consent, and stores the per-user connection securely.
- [x] Made Connect Outlook visible but disabled while owner linkage is missing, with explicit Setup required guidance; connected/reconnect behavior remains intact. Corrected Outlook-specific OAuth/profile/callback/permission guidance instead of showing Google instructions.
- [x] Passed 17/17 focused tests, 930/930 full tests and a fresh preview build. Signed-in desktop/mobile checks confirmed visible-but-disabled Connect Outlook, enabled Connect Gmail, Microsoft setup help, no horizontal overflow and no browser page errors. Initial live and preview states matched; production remains unpublished. Report: `docs/outlook-connector-linkage-2026-11-19.md`.
- [ ] Owner must link the existing Microsoft Outlook App User Connector client to this CRM in Lovable's connector settings; this headless session cannot perform that link. Recheck key presence and enabled-button behavior afterward. No publish is required for the underlying production connection because its conditional Outlook flow already exists; publishing the new setup-help presentation remains withheld to avoid bundling unrelated accumulated work.

## Focused Hail/Wind weather modes — Nov 19, 2026

- [x] Added Hail-only/Wind-only weather layers from dashboard events, affected-area rows/overviews, report lists and top/map-layer controls; unrelated precipitation, report kinds and warnings hide while basemaps, labels and CRM geography remain independent.
- [x] Added Show All Weather with exact prior-checkbox restoration, validated history/deep links and precipitation autoplay/timeline/tile suppression during focused modes. Fixed a reproduced Back-state mismatch and preserved historical report dates.
- [x] Verified Hail → real NOAA wind report → Show All in Modern and Workbench, custom layer restoration, Satellite + labels, CRM pins, Back/Forward and zero late-load radar tiles/page errors. Passed typecheck and 929/929 full tests. Preview-only commit; no migration, production writes or publication. Report: `docs/focused-hail-wind-weather-2026-11-19.md`.

## Dashboard hail-area navigation and multi-area selection — Nov 19, 2026

- [x] Inspected the real dashboard/storm feed, stable event identity, filters, late map initialization and camera behavior without production writes. Diagnostic company center: Washington, DC; NOAA MRMS showed 12 fresh cells at source time Nov 18, 23:30 UTC with zero stale tiles. SPC had zero today hail rows and one yesterday Florida report outside the 250-mile company area. The existing production aggregate click fitted its event and remained stable; multi-area selection was missing.
- [x] Repaired dashboard-to-map selection, actual radar-bounds/report-point focus, event time/day/layer preservation, reselection and default-recenter guards. Added deterministic adjacent-cell areas and an all-area camera overview without treating points or bounds as damage footprints.
- [x] Added the clickable Hail Affected Areas list with factual labels/time/size and loading/empty/stale/unavailable states. Verified individual and seven-area overview selection, real SPC point/reselection, Modern/Workbench and desktop/mobile without overflow or browser errors. Radar city labels are not guessed; coordinates/cell counts are shown.
- [x] Passed typecheck, preview builds and 924/924 full tests. No migration, production writes or publication occurred; this patch is preview-only to avoid bundling unrelated accumulated changes. Report: `docs/hail-area-navigation-2026-11-19.md`.

## Live Gmail clearance and streamlined outbound email — Nov 19, 2026

- [x] Traced the live Dashboard → Email → Connect Gmail authorization URL before consent: configured client `372332830839-9i1ej46c25g4gr79pmb1m6dd2a5t05et.apps.googleusercontent.com`, exact connector-gateway callback, offline code flow and only `gmail.readonly` + `gmail.send`; no old-client/callback/scope mismatch was found. Google's Production/audience and clearance coverage are not exposed by connector metadata, so no settings were changed or guessed.
- [x] Reused the verified Storm Buddy outbound path and company Reply-To verification in the proposal-to-customer composer; **Send via Storm Buddy** is explicit when no inbox is available, Gmail remains optional for personal-mailbox sending/reply sync, and failed submissions retain the reviewed draft. Outdated instructions that presumed Testing or duplicate re-verification were replaced with exact-client/audience guidance.
- [x] Passed typecheck, preview build, 23 focused mail/delivery tests, 912/912 full tests and fictional mocked browser checks for sender/recipient/Reply-To review, blocked failed-send draft retention and independent verified-access signup. `notify.stormbuddy.co` is Active; no real OAuth consent, mailbox read, email send, access change, migration or publication occurred. Actual Google completion and provider acceptance remain unverified. Report: `docs/gmail-clearance-stormbuddy-delivery-2026-11-19.md`.

## Screenshot-to-lead and personal route workflow — Nov 18, 2026

- [x] Add mobile-friendly Add Lead → From Screenshot with reviewed AI extraction, private handling, partial-lead support, explicit duplicate resolution and idempotent tenant-scoped creation.
- [x] Add verified-address routing to the current user's daily route, fixed-appointment-safe next-stop ordering, follow-up reminders, Google Maps/Waze navigation and confirmed Stormy voice handoff for the latest imported lead.
- [x] Implement Android image-share intake plus browser file/paste fallback; iOS has no share extension. Migrations 0129–0131 are applied. Typecheck, preview build, 910/910 tests and rollback synthetic tenant/duplicate/idempotency/route/reminder/correction checks passed. Real AI OCR and mapped lead save passed with a fictional screenshot; embedded instruction text remained data and granted no access. Android compilation is blocked by missing Java in the sandbox; native install, voice navigation and the final route panel browser journey remain unverified. All QA fixtures were removed and nothing was published. Report: `docs/screenshot-to-lead-route-2026-11-18.md`.

## Website-ready authentic CRM captures — Nov 18, 2026

- [x] Captured the actual local-preview Workbench Storm Intelligence & Canvassing map using only the authorized **Audit Test Roofing — not a customer** fictional sandbox: Satellite + labels, 11 CRM house-pin elements, open layers, past-radar timeline and visible source attribution. No production records or access changes.
- [x] Captured matched 1920 × 1100 Modern and Workbench Command Center screens for Explore the Platform; both light-theme captures passed visual inspection with no horizontal overflow or browser page errors.
- [x] Exported four original PNGs, four optimized WebPs, `manifest.json`, transfer instructions and an integrity-checked ZIP under `/mnt/documents/stormbuddy-website-captures/` and `/mnt/documents/stormbuddy-website-captures.zip`. The website project must import the package in its own chat; neither project was published. Report: `docs/website-capture-handoff-2026-11-18.md`.

## Plan Builder editor/preview — Nov 18, 2026

- [x] Added dashboard, selected-lead and guided-estimate entries with tenant/role authorization and responsive Modern/Workbench controls.
- [x] Built secured concept plans, immutable atomic revisions, private image/first-page-PDF underlays with manual calibration, connected-wall/opening geometry, exact dimensions, closed-area totals, undo, persistence and scaled PDF export.
- [x] Added explicit immutable-revision quantity handoff into a separate guided estimate draft with zero prices and no automatic changes to existing estimates.
- [x] Verified only with isolated fictional sandbox fixtures: interactive 12 × 20 ft = 240 sq ft, opening placement, save/reopen, PDF and underlay PDF, lead/estimate entries, desktop/mobile themes, non-member and stale-revision rollback checks. Typecheck/build and 900/900 tests passed; all QA records/uploads were removed. Preview only; the branch and separate email upgrade were not published. Report: `docs/plan-builder-preview-2026-11-18.md`.

## Proposal email delivery upgrade — Nov 18, 2026

- [x] Reused new/saved proposal email actions with a reviewed sender-choice composer: authorized Gmail/Outlook by default, explicit Storm Buddy delivery/fallback, real From/To/Reply-To, reconnect/setup guidance and no automatic send or sender switch.
- [x] Added server-side tenant/permission/sandbox checks, verified sender identity and Reply-To resolution, provider receipts/outcomes, tenant delivery history, access audit and optional lead activity copies. Storm Buddy attachments fail closed; suppression and unconfirmed outcomes never display success.
- [x] Added owner-only Reply-To verification against the confirmed sign-in address, exact-content fingerprints and database uniqueness preventing repeat/double submissions and fresh-key retries after ambiguous timeouts. Definitive mailbox failures alone permit explicit fallback.
- [x] Passed typecheck, preview build, 890/890 tests across 115 files, signed-in desktop/mobile missing-connection/setup UI checks, and rollback database checks for Reply-To authorization, audit-write denial and duplicate prevention. No test rows remained, no real email/mailbox read occurred, and no publication was made. Real provider acceptance/delivery remains unverified. Report: `docs/proposal-email-delivery-upgrade-2026-11-18.md`.

## Proposal builder email action — Nov 18, 2026

- [x] Added **Email proposal** beside Save and Print / PDF in the lead proposal builder. It saves the proposal first, then opens the existing reviewed customer-email composer with the proposal text and customer email; a PDF can be attached manually and nothing sends automatically.
- [x] Passed typecheck, 20 focused proposal/mail tests, preview build and signed-in browser checks. A temporary proposal saved and opened the email review with no browser errors, then was deleted. This account has no connected mailbox, so provider acceptance/delivery was not tested and no email was sent.

## Internal all-tools demo readiness — Nov 17, 2026

- [x] Audited internal subscription gates and provider-dependent actions for Top Of The House Professionals (`2fd64296-23c1-480c-949f-3212decc7955`). Measurements and paid marketing were the substantive subscription gates; other internal tools primarily use company roles, with separate provider/external-action gates.
- [x] Applied migration 0124 and granted audited per-person `owner_internal/all_tools` access to Curtis and Arturo; added Will (`d72b21c5-2cae-4d5a-95c9-5dc0d8599c2b`) as owner only to that company. His Sundial company and alternate identity were not merged; platform roles were not copied.
- [x] Measurements, marketing drafts and First on the Door now distinguish owner-internal demo access from paid proof. Tenant, disabled-account, sandbox, provider, consent, purchase, sending, calling and publishing safeguards remain enforced; zero live CRM entitlements were created.
- [x] Added a 15-tool permitted/connected/tested checklist to My Login & Access, plus preferred internal-company selection and a direct switch. It reports actual saved-measurement evidence and current connection gaps without secrets.
- [x] Passed 883/883 tests across 114 files, typecheck/build and rollback marketing grant/revocation/cross-tenant checks with no retained runs. Signed-in preview checks opened 13 major tool pages with no subscription denials or browser errors; mobile has no horizontal overflow. No provider measurement, AI draft, communication, order, call, purchase or charge was run.
- [x] Published commit `8587377`. Production My Login & Access shows all three owner grants and 15 readiness rows; signed-in production checks opened the same 13 major tool pages with no subscription denials or browser errors, and mobile has no horizontal overflow. Basic security scan found no issues. Three grant audit records exist; no live CRM entitlement was created.

## Verified login and company-access consolidation — Nov 17, 2026

- [x] Added My Login & Access with owner-supplied recommended primary accounts, current memberships, connected-alternate status and no shared passwords.
- [x] Implemented recent-sign-in proof for both existing accounts, single-use 60-minute handoff codes, affected-company/role preview, explicit primary confirmation, audit and reversible grants. Platform roles are never copied; auth users/companies, attribution and billing are not merged, and supplier sandboxes are excluded.
- [x] Passed rollback checks for wrong-user, stale authentication, expiry, replay, tenant isolation, seat limits, privilege preservation, revocation and website-only identity rejection; zero requests or real membership changes were retained. Passed 879/879 tests, typecheck, preview build and signed-in desktop/mobile checks with no browser errors or horizontal overflow. Published commit `f2a155e`; production `https://newlook.stormbuddy.co/dashboard/login-access` passed the same signed-in checks after deployment propagation, and the basic security scan found no issues.
- [x] Curtis's `clacy@tothpros.com` remains website-only and cannot be connected by this CRM flow. Will and Arturo still need their own fresh one-time alternate-account sign-ins and explicit confirmations; no real consolidation has been performed for them.

## Guided estimate checklist and server completion — Nov 17, 2026, 17:04 UTC

- [x] Converted the saved estimate editor into a mobile-usable seven-step checklist with contextual required/N/A steps, exact draft progress resume, missing-item guidance and explicit final review.
- [x] Enforced completed status, applicable measurements/scope/cost/pricing checks, human review and completed-estimate-only proposal conversion on the server; rolled-back direct/RPC/proposal bypass and revision checks passed.
- [x] Routed Stormy estimate requests to the same lead-linked checklist without finalizing, sending, signing, invoicing or charging; preserved authorized saved measurements and totals transfer.
- [x] Preview and production sandbox save/resume/completion/$2,002 transfer passed; 850/850 tests across 111 files, typecheck, builds and basic security checks passed. Published under standing authorization and verified `https://newlook.stormbuddy.co/dashboard/estimates`; all QA fixtures removed, billing sandbox unchanged. Evidence and limitations: `docs/guided-estimate-checklist-2026-11-17.md`.

## True estimate workflow — Nov 17, 2026, 16:46 UTC

- [x] Traced every Create Estimate entry, selector continuation and builder. Root cause: shortcuts opened the Proposals list and the only builder saved a proposal with signature lines; no separate estimate record, draft reopen or transfer existed.
- [x] Implemented tenant/role-safe draft-only estimates linked to the selected lead and matching job, supported saved roof/siding/exterior measurement references, editable material/labor quantities/units/prices, waste/markup/discount/tax/totals, and reopen/edit. No contract, invoice, payment or BuddyScope checkout is created.
- [x] Added explicit Create Proposal from Estimate with exact item/subtotal/tax/total transfer and source linkage; internal estimate notes do not transfer to customer copy. Lead milestones and Stormy now distinguish estimates from proposals.
- [x] Verified isolated draft/reopen, authorization and proposal-transfer flows; 846/846 tests across 111 files, typecheck, builds and basic security checks passed. Published commit `7907961` and repeated the complete desktop/mobile workflow on production with exact $2,002 transfer and zero page/HTTP errors. All QA fixtures were removed; billing activation remains intact. Capabilities and limitations: `docs/true-estimate-workflow-2026-11-17.md`.

## Signed sandbox billing activation — Nov 17, 2026, 16:32 UTC

- [x] Confirmed `BILLING_BRIDGE_SECRET` by name only and republished the CRM under existing authorization. Production now returns HTTP 401 `Invalid signature` for an invalid caller instead of `bridge_not_configured`; no secret value was accessed.
- [x] Coordinated the genuine sandbox Stripe event `evt_1UcpKV2cBvUOSqeyPrc2HACu`. Initial membership registration failed safely; migration 0118 added a narrow StormBuddy/billing_bridge registration, and the same event completed on attempt 2. Exactly one isolated sandbox company, one CRM entitlement and one owner membership exist; the existing confirmed login was reused, platform roles stayed at 3, and duplicate/source-company claims reuse the tenant.
- [x] Confirmed sign-in readiness: the matched owner email is confirmed, the production StormBuddy Login remains live with no version choices or open signup, and the owner has the expected sandbox membership. No actual password/Google sign-in was attempted; no live charges or communications occurred.
- [x] Published repair commit `dc66dfe`, ran 838/838 tests and clean builds, recorded concrete receiver/activation evidence, and left Cloudways untouched. Production rejects invalid signatures with HTTP 401.
- [ ] Source website live-checkout gate — the separate source task may now use the passing sandbox evidence to enable and publish it; the latest inspected source still has `crmActivationConnected=false`. No live gate or charge was changed from this CRM.

## Single StormBuddy Login and paid activation continuation — Nov 17, 2026, 16:18 UTC

- [x] Keep one public CRM entry at `https://newlook.stormbuddy.co/auth`, with no 1.0/2.0 chooser or version labels in this project; preserve the legacy Cloudways backup untouched. Production website navigation and the legacy `/contractor-login` redirect now both open this one CRM login.
- [x] Repair paid-signup identity/tenant continuation so signed activation reuses an existing email account and external company atomically, grants only company owner membership, and never grants default platform administration or reports payment before verified source events. Migration 0117 and the receiver remove the 1,000-user lookup limit and serialize same-company claims.
- [x] Fresh-check `BILLING_BRIDGE_SECRET` by name only and receiver/source-contract readiness; the secret remains ABSENT in the CRM, the inspected signed sender contract matches, and production correctly returns `503 bridge_not_configured`. No charges, communications, mailbox reads or existing-user role changes occurred.
- [x] Run focused and full checks, publish verified fixes under existing production authorization, and smoke-test the actual production login and receiver. Typecheck, build, 838/838 tests and basic security checks passed; production `/auth` shows StormBuddy Login, no version labels, verified-access continuation and zero page errors.
- [x] Completed actual signed sandbox HTTP activation and same-login readiness read-back on November 17. The shared secret is configured; genuine event `evt_1UcpKV2cBvUOSqeyPrc2HACu` completed on retry attempt 2 after migration 0118. One sandbox company/entitlement/owner membership was verified, no duplicate user or platform role was created, and duplicate checks passed.

## Fresh production billing diagnostics — Nov 17, 2026, 15:00 UTC

- [x] Rechecked the live custom domain: HTTPS 200; signed-in Marketing Center loaded with checkout disabled, only Stripe's support frame, no visible payment form and zero page errors. The activation receiver returned the expected `503 bridge_not_configured`; no payment or activation was attempted.
- [x] Rechecked native CRM Stripe go-live: `claim_account=in_progress`; live-account setup, live app installation, live-key provisioning and readiness are not started/locked. Native live Stripe is NOT connected or ready.
- [x] Checked secret names only: `BILLING_BRIDGE_SECRET` remains absent in the CRM. Aggregate database reads found 0 total/live/sandbox entitlements, 0 billing events and 0 failed/processing events. Fresh billing/payment regression tests passed 78/78 across 5 files. No customer access changed.
- [ ] Complete platform-subscription activation: the signed sender implementation is now inspected in Stormbuddy 2.0 project `1ce03976-e93b-433c-b1b0-65ca53b93c20` (`7dd85a90`), but actual delivery is unverified. Owner must securely create one strong random `BILLING_BRIDGE_SECRET` and store the identical value in both projects' Project Settings → Secrets; never paste it into chat. Then pass sandbox fulfillment before deliberately enabling the source live gate. No live billing is claimed.

## StormBuddy live billing trace and authorized repair — Nov 17, 2026, 14:32 UTC

- [x] Located the exact message in Stormbuddy 2.0's platform-subscription gate (`crmActivationConnected: false`), separate from CRM Macy/marketing checkout and contractor invoice bookkeeping. Its payment tracker stored `pending_connection`; the inspected source snapshot had no CRM entitlement sender, so flipping the gate would collect without activating access.
- [x] Inspected current/native Stripe environment selection, product-price mappings, embedded checkout, signed webhooks and the CRM entitlement receiver. BuddyScope was not accessible as a workspace project; DealerIQ implementations remain separate and no credentials/configuration were copied. No actual Stripe account, charge, product or live-key query was made.
- [x] Repaired CRM billing-event retry/recovery, stale-event ordering, atomic company linking, sandbox tenant isolation, native campaign environment selection/embedded checkout, server-side order locking and settled-payment amount/mode/company/order attribution. Migration 0115–0116 applied; rolled-back database assertions passed with zero QA rows retained.
- [x] Typecheck, latest preview build, 66 focused tests, full 837/837 suite across 110 files and basic security checks passed. Read-only Marketing Center check showed checkout disabled with provider setup required and zero page errors; no checkout was started.
- [x] Published commit `55db976` and smoke-tested https://newlook.stormbuddy.co without starting a payment. Production Marketing Center loaded with checkout disabled, zero page errors and no visible payment form; the activation endpoint returned the truthful `503 bridge_not_configured`. Four billing RPCs exist; live entitlements remain 0.

## Day-mode contrast and Stripe readiness follow-up — Nov 17, 2026, 14:29 UTC

- [x] Reproduce the actual Day mode toggle at Curtis's current 998×675 viewport; the published contrast fix keeps Search/company text light in Modern and Workbench on preview and production. No further code defect reproduced; approved palette and textures unchanged.
- [x] Trace StormBuddy's actual Stripe go-live state and code/configuration blockers. Runtime correctly resolves the test environment and 2/2 configuration tests pass; live remains blocked at claim_account=in_progress with later steps locked. DealerIQ billing/credentials remain separate. Owner must claim/connect StormBuddy's Stripe account (an existing account may be linked), complete go-live and install the Lovable app; automated keys/readiness follow. No charges or cross-project credential copying.

## Toolbar contrast hotfix and live release — Nov 17, 2026

- [x] Scope legible light foreground/placeholder/icon styles to the actual purple Search pages and company-selector controls in Modern/Workbench and light/dark themes; preserve Create, textures and layout.
- [x] Verify control hover/focus/disabled/mobile states and contrasting dropdown menus on desktop and mobile without changing company or opening OAuth/messages. Eight desktop/mobile style-theme combinations passed at 7.15:1 contrast or higher; menus remained legible.
- [x] Run focused checks, publish to https://newlook.stormbuddy.co under the existing owner authorization, and smoke-test the actual production toolbar. Typecheck, preview build, security basic checks and 822/822 tests passed. Production desktop/mobile Search and company controls measured 9.12:1 contrast with legible menus and 0 page errors.

## Authorized production release — Nov 17, 2026

- [x] Security release check completed with no issues found. After the first publish served the prior release, a fresh publish updated https://newlook.stormbuddy.co; the new verified-registration screen is visible in production.
- [x] Production smoke-tested registration, internal Marketplace → Measurements, Storm, Chat, Customer Progress, Proposals, Team & Access, Email and Accounting/invoice upload. Zero page errors and zero same-origin HTTP errors; no messages, charges, role changes or provider purchases.
- [x] Rechecked live payment readiness: account connection remains in_progress and all later steps incomplete, so live billing stays disabled and no transaction was attempted.
- [x] Full suite: 822/822 tests passed across 109 files. Corrected two contradictory voice-overage test fixtures without changing production math or rates. Production status, external blockers and secure owner setup are recorded in the A–J report.

## Thirteen-issue CRM repair — Nov 17, 2026

- [x] 1. Map canvas blinking / unsupported zoom: paused default playback, safe street overzoom and tile-load error handling verified in preview with no page errors or unsupported-zoom text.
- [x] 2 + 6 + 12. Gmail connection, proposal email and customer email: send receipts/errors, editable proposal drafts and profile-only connection checks repaired. LIVE PROVIDER ACCEPTANCE BLOCKED: no saved Gmail/Outlook connection and Google tester/verification restrictions; no send attempted.
- [x] 3. New-customer registration: confirmed Request verified access implemented with Google identity verification and existing company approval/invitation flow; approved contractor requests use the existing tenant-creation authorization, customers use exact-email portal invitations, and no automatic CRM membership or platform-admin grant occurs. Actual Google account authentication not attempted.
- [x] 4. Live payments: accurate disabled/unconfigured states and origin guard. Readiness verified November 17: sandbox account connection is in_progress; live setup/app installation/key provisioning/readiness remain incomplete. Owner must connect Stripe, complete business/bank/security onboarding, install the live app and explicitly approve live billing. No activation or transactions.
- [x] 5. Buddy Scope charges / Create Estimate: all reviewed entries stay in-CRM; removed the remaining sandbox Marketplace standalone purchase links. New real provider measurements now require a verified active live CRM entitlement; BuddyScope/sandbox/no/expired rows do not qualify and no subscription is invented. EXTERNAL BLOCKER: billing_entitlements has 0 rows and BILLING_BRIDGE_SECRET is absent, so live provider measurement cannot be verified until the real billing sender is connected.
- [x] 7. Invoice branding: durable private company logo upload, signed previews and real invoice Print/PDF implemented. RECORD-DEPENDENT CHECK OPEN: account had no invoice and no isolated logo fixture was uploaded.
- [x] 8 + 9. Chat and participant invitations: latest history, per-room unread summaries, consistent reads and exact-email guest acceptance repaired; rolled-back acceptance/transfer/tenant checks passed. No real invitation/message sent.
- [x] 10 + 11. Team invitations and Administrator/Manager/Salesperson roles: authorized invitation/role workflows retained; stale company state fixed and team manager eligibility/owner-admin guards enforced. Sender domain notify.stormbuddy.co is Active; actual delivery remains unverified because no invitation was sent and no people/roles changed.
- [x] 13. Customer Progress: actual project_roadmaps/customer portal persistence, preview and project-chat updates reconnected; disconnected sharing switches removed. No real customer update posted.
- [x] Run 71 focused tests plus a final 58-test subscription/measurement/email pass, clean preview build, rolled-back DB checks and signed-in browser checks; A–J report saved at docs/thirteen-issue-crm-repair-2026-11-17.md. No production deployment.

## Urgent in-CRM measurement and email repair — Nov 17, 2026

- [x] Reproduced and traced measurement navigation, backend/report persistence and email compose/send/runtime errors without mailbox reads or real sends.
- [x] Lead/job measurement and Create Estimate use in-CRM paths with actionable backend failures; record-dependent saved report/PDF checks remain documented.
- [x] Repaired Gmail/email receipts, persistent errors and CRM-copy outcomes while preserving provider acceptance, OAuth tester restrictions, token handling and tenant isolation.
- [x] Focused tests, clean build, rolled-back DB checks and browser verification completed; external blockers and unverified provider behavior documented in docs/thirteen-issue-crm-repair-2026-11-17.md. No roles, memberships, real emails, mailbox content access or deployment.
- [x] Final review of commit 16243927bdaf9abca0da172fc81771ba544736d0: corrected Outlook-specific 403 guidance, prevented blank-address job/lead matching, and ignored stale measurement-load responses after lead/company changes. 23/23 focused tests and preview build passed; read-only browser confirmed internal Create Estimate → Proposals with zero BuddyScope frames, both mail providers Not connected, and zero page errors. Live provider send/refresh, saved-report viewing/PDF and measurement-provider behavior remain UNVERIFIED without fixtures; no emails, mailbox reads, access changes or deployment.

## Urgent storm-map tile and event-focus repair — Nov 16, 2026

- [x] Reproduced RainViewer HTTP-200 unsupported-zoom images at z8+, capped native requests at z7 with truthful overzoom, preserved source times/stale/error states, paused focused autoplay and made resize pan-free. Live signed-in requests peaked at z7; no placeholder grid.
- [x] Actual badge opened an 11-cell company-area aggregate with its real bounds/validity, selected card and target region—not Denver—and survived reload; actual radar cells replace substituted property coordinates. Forty-two tests, typecheck, build, manual pan/resize, Modern/Workbench and mobile checks passed with zero page errors. NWS geometry fixtures passed; no live warning button was available. Preview only. Report: docs/storm-map-event-focus-repair-2026-11-16.md.

## Sandbox email setup handoff — Nov 16, 2026

- [x] Preserved the signed handoff in the email return query, added exact handoff/auth-token parsing, retained PKCE/implicit auth parameters, and supported new-tab return without weakening signed verification, email binding, expiry, tenant isolation, or single-use redemption. Twenty-one tests, typecheck, preview build, and initial/new-tab/implicit/signed-in browser fixtures passed; all fixture redemptions were blocked and no email was sent. Preview only. Report: docs/sandbox-email-handoff-repair-2026-11-16.md.

## Urgent CRM navigation/theme regression + greeting — Nov 16, 2026

- [x] Consolidated the existing upgraded sidebar into direct Command Center/Calendar, Sales, Field, Operations, Communications, Business, and bottom Settings/Admin. All 44 prior routes remain permission-gated exactly once; pins reorder within groups, recents live only in search, expansion persists, active routes auto-open, and Favorites/Recent duplicate sections are gone. Thirty-one tests, typecheck, build, signed-in Modern/Workbench light/dark English/Spanish, keyboard, 820px narrow, collapsed, sales-preview and touch/mobile checks passed with zero page or same-origin HTTP errors. Existing non-sidebar dashboard content can overflow at 820px; no page redesign or DB/role change. Preview only. Report: docs/sidebar-theme-greeting-repair-2026-11-16.md.

- [x] Repaired the existing upgraded shared sidebar/toolbar across Modern/Workbench, light/dark, English/Spanish, reloads, collapsed/mobile and route transitions. Declarative shell labels, stale-locale guards, shared appearance subscriptions, semantic contrast, route-active groups, collapse persistence, mobile fixed positioning/scrolling/close behavior and Workbench texture are in place; no alternate toolbar or DB/role change. 27 tests, typecheck, build and signed-in visual/transition checks passed with zero page or same-origin HTTP errors. Preview only. Report: docs/sidebar-theme-greeting-repair-2026-11-16.md.
- [x] Restored browser-local dashboard/briefing greetings (morning <12, afternoon 12–17:59, evening >=18), preserving company name. Browser clock verified noon/18:00 boundaries and tab-return refresh; delayed locale response and cross-tab/system theme checks passed.


## Gmail OAuth verification readiness — Nov 16, 2026

- [x] Confirmed client/callback and fresh runtime scopes; minimized to Gmail read/send without reducing features; added public integration/privacy pages, consent logo, saved-mail deletion and clearer disconnect; repaired per-company message copies/sharing in live migration 0110; audited encryption, RLS and no-Stormy mailbox use. 14 tests, typecheck, rollback isolation checks, signed-in/public browser checks and build passed; zero fixtures. Report: docs/gmail-oauth-verification-readiness-2026-11-16.md. No consent, inbox access, sends, submissions, fees or publish. External blockers: owner Console/domain verification, public deployment, policy review, demo, Google submission and restricted-scope CASA assessment.

## Urgent Gmail OAuth blocker — Nov 16, 2026

- [x] Used Curtis-confirmed turomags@gmail.com for the remaining diagnosis and checked authorized administration paths. Google Cloud API/IAM connector capability exists, but no Google Cloud connection or Console-owner access is available; Testing cannot be confirmed and NO test-user change was made. Exact owning client/project number and owner-facing Audience/Credentials path are documented without mailbox reads or email sends.

- [x] Diagnosed the linked per-user Gmail client, offline access, exact read/send/identity scopes and live gateway callback; Arturo's wording matches Google's Testing/approved-tester denial, while console audience/owner status is not connector-inspectable. Repaired safe error propagation, persistent owner guidance, honest profile verification and disconnect behavior. Twelve tests, build and no-mailbox browser fixtures passed; exact Google Cloud owner action is in docs/gmail-oauth-arturo-2026-11-16.md. No test user, consent, inbox access, email or publish.

## Current launch repair — Nov 16, 2026

- [x] Audit launch capabilities with route/file evidence and preserve working changes.
- [x] Verify owner/admin-only team invites and partner approval; canonicalize partner invite links without blanket bypasses.
- [x] Finish Daily Team Plan naming and verify the embedded Where to Knock selector, persistent scorecard rules and owner Daily Report.
- [x] Verify production handoff persistence/review and add a job-specific Material Order action; remove legacy false handoff/signature/measurement completion.
- [x] Verify truthful supplier connection/catalog/order states and isolated sandbox behavior without provider calls.
- [x] Restrict hail simulation to sandboxes and use company home coordinates; preserve BuddyScope/weather provenance and accuracy limits.
- [x] Wire durable Stormy/job saves, real-ledger 1099 data, exact legacy-sample commission hiding, and persistent real-company/Super Admin support; verify manual assets.
- [x] Run 92 focused tests, rolled-back support authorization checks, signed-in no-submit browser checks and preview build; write docs/launch-repair-2026-11-16.md. No retained fixtures, real invitations, briefings, calls, orders, charges or deployment.

- [x] Daily Team Plan/report-card refinement: capital Team; actual Where to Knock selector/context; own-only doors/areas/calls/leads/follow-ups versus targets with company-local dates, known-zero vs unreported states, owner Daily Report totals and worker/area drill-down, and role/tenant enforcement without double counting or treating acknowledgement/Join as work. Implementation completed; final build and launch evidence remain under the current launch repair.

- [x] Company-owned virtual sales meetings (Nov 16): migration 0107 live for tenant/host/provider-scoped encrypted Teams connections, single-use OAuth state, scheduled/Meet now/manual-link meetings, explicit draft/publish, assigned recipients, Briefing join controls, reconnect/disconnect and role/audience enforcement. Teams server adapter fails closed and Zoom remains honestly setup-only. 54 focused tests, TypeScript, isolated production build, rolled-back DB role/privacy checks and signed-in Modern/Workbench screens passed; zero meetings/connections/recipients/OAuth states/notifications retained. No real provider calls, connections, invitations or publish. Report: docs/daily-team-plan-2026-11-16.md.
- [ ] Teams live OAuth/provider acceptance — BLOCKED on workspace Teams App User Connector client and Entra app registration with delegated OnlineMeetings.ReadWrite/User.Read/offline access; no real consent or Graph meeting tested.
- [ ] Zoom provider implementation/activation — BLOCKED on Curtis explicitly choosing custom per-user OAuth and a Zoom app registration/scopes; no Zoom App User Connector or credentials exist, and current UI is setup-required only.

- [x] Integrated day/week Plan + activity scorecards (Nov 16): migrations 0104–0106 live for linked Monday–Sunday series, source-dated territory/goals and own-only manual activity. Guided saved-knock-list/MRMS selection, target averages or explicit assumptions, follow-up assignment, personal/team actual-vs-target scorecards and manual door/area logging integrated with Briefing and Plan. 49 focused tests, TypeScript, isolated production build, rolled-back owner/sales/manager DB checks and signed-in Modern/Workbench screens passed; zero retained plans/logs/fixtures. No real plans/notifications, storm-zone calls or publish; real staff acknowledgement and external zone/address calls remain unobserved. Report: docs/daily-team-plan-2026-11-16.md.

- [x] Plan/Briefing refinement (Nov 16): Plan now lives only inside Today's Briefing; green unread leadership takes precedence while the blue assigned-task badge remains, with reduced-motion steady styling. Reads persist separately from Got it, updates require fresh acknowledgement, tasks match display name or email, and sales_manager/pm can publish only to their recorded teams. Migrations 0102–0103 live; 42 focused tests, typecheck, isolated production build, rolled-back DB role/read checks and Modern/Workbench/mobile visual fixtures passed. No real plans/notifications or publish; real staff browser acknowledgement and external address lookup remain unobserved. Report: docs/daily-team-plan-2026-11-16.md.

- [x] Owner/admin Daily Plan (Nov 16): migrations 0099–0101 live for dated/timezone plans, schedule/location/target/instructions/checklist/materials, company/team/selected-member recipients, staff acknowledgement, owner response totals, audited draft/publish and in-app alerts. Compact Modern and textured Workbench Plan actions plus collapsible dashboard My plan summary; address suggestions optional, no fake geocoding. 39 focused tests, typecheck, preview build, signed-in Modern/Workbench/mobile and sales-preview checks passed; rolled-back live DB owner/admin/sales/crew/cross-tenant/recipient/notification assertions passed with zero persisted test rows. No real plans, notifications, invitations, messages, emails or publish. Staff browser acknowledgement and external address lookup not exercised. Private staff DM/group chat remains unimplemented. Report: docs/daily-team-plan-2026-11-16.md.

- [x] Teammate access restriction and chat inspection (Nov 16): migration 0098 and UI/server checks now require actual company owner/admin for invitations, resend/revoke, invitation reads and member-role administration; saved overrides cannot grant it. Modern/hard-hat controls disappear in owner Sales Rep preview. 26 focused tests, rolled-back live owner/admin/sales/crew authorization checks, authenticated Modern/Workbench browser checks, fresh typecheck and production build passed; no invitations/messages sent. Internal-only lead rooms exist, but private employee direct messages and selected-staff groups are not implemented; customer notes are not staff chat. Preview UI only, database guard live, not published. Report: docs/teammate-access-and-chat-audit-2026-11-16.md.

- [x] Restore Google sign-in (Nov 15): Curtis explicitly reversed the prior Google-button restriction. Added managed Google OAuth with exact branded light/dark button alongside email/password, public same-origin return and sanitized invitation continuation; provider was already enabled. 18 focused tests, typecheck/build and real handoff/browser checks passed with no page errors; actual Google account authentication not attempted. Preview only, not published. Report: docs/google-signin-restore-2026-11-15.md.

- [x] Super Admin CRM access (Nov 15): migration 0094 adds audited, Super Admin-only open/create-owner-workspace with per-user dedupe; prominent Open CRM dashboard button tested through owner dashboard, reload and repeat use. Will's verified whoward@tothpros.com retains super_admin and is now ASSIGNED owner of the real non-sandbox Sundial Roofing company through Curtis's audited approval. 17 focused tests, typecheck, build, anonymous/partner negatives and browser checks passed; no real Will login observed. Preview UI only, not published. Report: docs/super-admin-crm-access-2026-11-15.md.

- [x] Curtis clacy@tothpros.com login correction (Nov 15): revoked the misspelled clacy@toppros.com invitation and created an audited seven-day super-admin invitation for the corrected exact email at 16:20:19 UTC. Production entry, first-time setup option and wrong-account rejection verified without sending email or consuming the token; access remains PENDING until Curtis accepts. Single-use link delivered only in chat, not stored in project docs.

- [x] Partner admin-access repair (Nov 15): migration 0093 is live; Will's verified whoward@tothpros.com super_admin grant is unchanged and his stale company request was withdrawn through the owner UI with audit at 16:02:45 UTC. Added owner Access Requests & Partner Access queue/badges/actions, correct platform-only admin routing, pending status/check-again/signout and 10-second refresh. 31 focused tests, typecheck, build, owner browser flow and signed-out/wrong-account/fake-token negatives passed. Preview UI only; production old screen confirmed. Real partner login not observed because session mint approval was unavailable. Report: docs/partner-admin-access-repair-2026-11-15.md.
- [ ] Arturo identity confirmation — BLOCKED on Curtis: arturo@topshield.com remains PENDING with the exact owner-approved invite and no account/role; separate existing arturo@stormbuddy.co is already owner-granted super_admin and a company owner. Accounts were not merged or changed; Curtis must confirm the intended login.


- [x] Measurement flow sweep (Nov 15): audited Command Center/quick measure, lead selector/detail, Leads/Storm prompts, Marketplace, Buddy Scope/Create Estimate/GlobalNav/SalesWorkflow, typed/voice Stormy, sandbox/phone demo, autocomplete, standalone intake, saved-data consumers, ortho/tracing, native links, background jobs and DB functions/RLS. Fixed real-company Marketplace routing to /dashboard/measurements and replaced real-company Buddy Scope sample/false order states with honest CRM/proposal links; sandbox examples explicitly demo-only. 121 distinct focused tests, TypeScript, build and signed-in Marketplace/Buddy Scope/lead-enabled checks passed with no page errors or new provider lookup. Preview only; live still awaits release approval. Report: docs/measurement-flow-sweep-2026-11-15.md.

- [x] Urgent measurement regression repair (Nov 15): removed the global Solar-rights shutdown from the established address flow while preserving auth, tenant permission, sandbox, dedupe, daily-limit, provenance, original records, tracing restrictions and calibrated ortho. Owner-only setup now distinguishes unverified general-roofing rights and the separate browser key. 84 focused tests, TypeScript and preview build passed. Real non-sandbox company-owner Windgate measurement returned 3,324.641810 sq ft raw / 3,325 displayed, saved report 321c3a50-fedf-4a8f-9475-28925268f648 with raw source/provenance and reopened after reload; no browser errors. Live newlook still shows the old pause; preview only, no publish/key changes/orders. Report: docs/measurement-regression-repair-2026-11-15.md.
- [ ] Custom-domain Google browser-map setup — BLOCKED on owner confirmation: server Geocoding/Solar succeeded through the existing linked managed connection, but browser rendering is a separate key. Current managed browser key does not authorize newlook.stormbuddy.co; external customer-owned key edits/match/save/link are unconfirmed. A separately connected customer-owned browser key needs exact domain referrers and Maps JS/Static capability. Live Google rendering not sandbox-verified; no restriction changes made.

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
- [ ] Supplier live activation — BLOCKED: QXO needs existing QXO_CLIENT_ID_UAT/QXO_API_SITE_ID (absent as of Nov 12 15:07 UTC; callback registration confirmed by Alex Castner) and an owner-approved publish, then one reviewed UAT order/receipt/account for Alex before production. ABC sandbox credentials are now configured and migration 0132 repaired local callback-state storage; exact portal callback registration and official test-account OAuth remain before Ship-To/branch/catalog/account-pricing verification and any separately approved sandbox order. SRS still needs its separate provider setup and confirmed order schema. SUPPLIER_TOKEN_KEY is configured. No production test orders or publish.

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

## Accounting repair (Nov 16)
- [x] Remove sample/seed fallbacks from accounting, job profit and other live CRM pages (sandbox keeps samples)
- [x] Fix accounting totals: invoiced vs collected, paid vs owed, rounding, errors not zeros
- [x] Tests, typecheck, browser check, report
- [ ] Owner decision: permanently delete ~274 hidden sample rows in real companies (blocked on Curtis's approval)

- [x] Arturo email setup investigation (Nov 19): clients verified, Arturo's live attempts only Connect Gmail and stop at Google; tothshield.com is GoDaddy Microsoft 365 → Connect Outlook; GoDaddy copy corrected. Report docs/arturo-email-setup-2026-11-19.md. Preview only. Open: Arturo's own provider attempt/screenshot (needs Arturo).

## Bulk lead import drag-and-drop and map marker control — Nov 19, 2026

- [x] Import dialog accepts drag-and-drop of one or several .csv/.xls/.xlsx files at once (drop anywhere in the dialog) and keeps click-to-choose; oversize and unsupported files are named with the reason, and files whose columns match merge into one preview that keeps each file's own row numbers. Files with a different layout are listed as not imported instead of being silently dropped.
- [x] Added pure coverage for merged row provenance, cross-file duplicate detection, unsupported names and empty files; focused and full suites plus typecheck pass.
- [x] A buyer repeated across two dropped files is caught as a duplicate even when the rows carry different source IDs, and merged preview rows are labelled with the file they came from (row numbers repeat across files).
- [x] Clicked lead marker is raised above every other pin, including the company star and hail-hit pins, and stays raised through data refreshes; hovering raises a pin too.
- [x] Storm-page pin panel gained an inline address change with autocomplete plus Save and Re-check, gated by real lead edit permission and using the same exact-house lookup as the import: only an exact match puts the pin back on the map, otherwise the lead goes to Leads → Map review. The panel follows the live record, so a corrected address shows without a reload.
- [x] Browser-verified in the preview: one dropped file and four files dropped together (two merged, one wrong layout, one .txt) load the same preview the picker does, with merged counts and per-file row labels; a clicked storm-page pin moves into its own map pane above every other pin and the panel's address-change controls render with the lead link.
- [ ] Not browser-verified: saving an address change from the pin panel, because that would edit a real lead's record.
- [ ] Publish decision: import button and map controls are preview-only until Curtis approves a release.

- [x] Draft with Stormy in Plan Builder (typed intent + deterministic one-story concept geometry, undo/save, voice) — preview only
- [x] Draft with Stormy: French windows on the front, front orientation, front elevation + conceptual 3D — preview only

## HarborShield 360 customer chat bridge (Dec 2, 2026)
- [x] Read-only audit: lead Customer chat was CRM-only; zero bindings, links or cross-app messages; live CRM callbacks 503, live HarborShield partner endpoints 401 unsigned.
- [x] CRM side built and switched off: tenant-header signed sender, post/read messages, connect action, open-chat sync, migration 0140 (dedupe fields, chat links, deliveries, service-only ingest). 15 contract tests, rolled-back database check (saved once, repeat ignored, refused before connect and after revoke), signed-in browser check of chat and lead panel. Preview only.
- [x] First company chosen by Curtis (Dec 2): Top Of The House Professionals, a real company. Curtis confirmed the Nov 1 company with 96 leads (2fd64296-23c1-480c-949f-3212decc7955), saved as HARBORSHIELD_CHAT_COMPANY_ID. Curtis confirmed the live portal address https://newlook.harborshield360.com, saved as HARBORSHIELD_PORTAL_ORIGIN.
- [x] HARBORSHIELD_PARTNER_SECRET saved here through secure form Dec 2; no value exposed.
- [ ] HarborShield owner setup: RENQUEST_TENANT_STORMBUDDY + RENQUEST_SECRET_STORMBUDDY (same secret) in the HarborShield 360 project; live synthetic signed read returned 401 unknown partner Dec 2.
- [ ] After setup: harmless signed read for a made-up customer, then fictional company/homeowner round trip in both apps (send, reply, resend, revoke, second company) and cleanup. NOT VERIFIED until then: any signed call, HarborShield live secrets/partner row, enrolment flow in the live HarborShield app.

## Cybersecurity questionnaire (Dec 5)
- [x] Cybersecurity questionnaire drafted for all 28 Renquest apps (saved to Files); owner-only items marked CURTIS TO COMPLETE; legacy Cloudways server not reviewed.

## Internal Sales CRM (Dec 22, 2026)
- [x] Workspace type (migration 0141), Super Admin entrance, business-prospect list/detail on the existing leads route, Apollo import mode, saved-prospect filters, email outcomes, trimmed menu. Preview only.
- [ ] Owner action: press Internal Sales CRM on Super Admin and confirm Create (not done by the build); then add team members through the normal team invitation.
- [ ] NOT VERIFIED: prospect screens against a real workspace, live business search (no lookup was run), calendar/reminder round trip.

## Supplement Partner Office demo (Dec 28, 2026)
- [x] Isolated `/partner-office` demo in the native shell with fictional in-memory data; manager, writer and contractor views. Draft preview only, not merged or published.
- [x] Demo My Profile and shared-only contractor job/documents links; editable example initials, no logo upload or real branding.
- [x] Demo logo picker, service invoice tied to the approved quote, and branded correspondence drafts; browser-only, nothing sent, stored or billed.
- [x] Super Admin entrance, server-checked super-admin gate on every address, return link and sample-data label. Waiting on Curtis to accept the draft and publish.
- [ ] Waiting on Curtis: approve building real partner accounts, a per-job sharing contract, staff access, file sharing, sending and any referral terms.
- [ ] Live-version gaps and approvals: `docs/partner-office-production-gaps.md`.

## Approved corporate logo update — Dec 31, 2026
- [x] Import exact local industrial wordmark and unused protection shield; retain previous artwork for rollback.
- [x] Replace corporate imagery in QXO demo, dashboard sidebar, Partner Office shell, Gmail information page, shared auth email image and browser icons only. Preserve all partner/customer branding and behavior.
- [x] Public QXO/Gmail desktop/mobile light/dark and synthetic Partner Office expanded/collapsed/mobile checks passed; typecheck exit 0; 28 focused tests passed. Details: docs/corporate-logo-update-2026-12-31.md.
- Publication remains owner-controlled; no deployment or backend changes authorized. Authenticated dashboard/partner routes not exercised with live data.

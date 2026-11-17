# StormBuddy 13-issue repair — A–J Development Report

Date: November 17, 2026  
Scope: preview UI, authorized Lovable Cloud authorization/storage changes, and the owner-authorized November 17 production release.

## A. Changes delivered

1. **Map canvas / zoom:** Radar now starts paused so visible tiles are not continuously replaced before the next frame loads. Catalog refreshes preserve manual playback unless focus/reduced-motion rules pause it. Street tiles overzoom safely at map zoom 19; radar remains capped at native zoom 7. Tile error state clears only after a successful load.
2. **Gmail/customer email:** Send failures remain visible instead of disappearing as brief pop-ups. Gmail must return a message receipt before StormBuddy reports provider acceptance. CRM-copy save failure is reported separately, with a duplicate-send warning. Connection checks request only the profile, never mailbox contents. Provider 400/401/403/429/5xx responses now have actionable safe messages; token refresh remains gateway-managed.
3. **Create New Account:** Added the owner-confirmed **Request verified access** path. It uses Google identity verification, then the existing company request/invitation screen. Approved contractor requests use the existing authorized tenant-creation flow; customers use exact-email portal invitations. It does not expose open self-registration or grant a company/platform role.
4. **Payments:** The exact message is in Stormbuddy 2.0's platform-subscription signup gate: `crmActivationConnected` is `false`. Its payment tracker records `pending_connection`, but no signed sender to CRM activation exists; simply enabling live checkout could collect without granting CRM access. The separate CRM project now has recoverable billing-event retries, stale-event ordering, atomic company linking and sandbox isolation. Native campaign checkout now uses the actual configured environment and embedded checkout, locks the exact company campaign/recipient/price server-side, and fulfills only settled payments matching Stripe mode, USD amount, company and order. Missing/malformed keys still fail closed. No live gate was flipped and no charge was initiated.
5. **Create Estimate / Buddy Scope charges:** Main Create Estimate entries stay inside StormBuddy proposals/measurements. Removed the remaining sandbox Marketplace links to standalone BuddyScope measurement purchase and replaced its inquiry with the internal measurement workflow. New non-sandbox provider measurements now require a verified active live CRM entitlement; BuddyScope, sandbox, missing and expired entitlements do not qualify. Native saved roof reports count as completed measurement work. Job addresses open a matching lead's measurement workspace or the internal selector.
6. **Generate Proposal email:** Linked proposals now offer **Prepare email**, opening an editable in-CRM draft. Nothing sends automatically. Stormy now validates and saves the same-company lead association when creating proposals.
7. **Invoice logo / customization:** Added private per-company logo storage (PNG/JPEG/WebP, 2 MB maximum), durable branding metadata, signed preview URLs, and a real invoice document with saved billed/credit/payment/balance figures and Print/PDF.
8. **Chat:** Inbox summaries now use per-room latest messages/unread counts instead of a capped company-wide scan. Rooms load the latest 500 messages with Load earlier messages; read markers consistently use `room_reads`. Empty rooms say “No messages yet,” and load/send failures are visible.
9. **Chat invitations:** Repaired exact-email guest acceptance against the existing member guard. Same-guest retry is idempotent; used invitations cannot transfer. Link copying now reports accurately and explicitly says no email was sent. Participant removal checks database/audit outcomes.
10. **Team invitations:** Existing owner/admin invitation and delivery-status workflow retained. Company switches clear stale results and ignore out-of-order responses. No invitations were created or sent during testing.
11. **Team roles:** Existing Administrator/Manager/Salesperson company-role controls retained. Team administration now requires fixed owner/admin roles, not an overrideable admin permission. Only eligible company members can be team managers; salespeople are rejected, and manager assignment never changes company roles.
12. **Customer email:** Uses the repaired personal Gmail/Outlook connection and lead/proposal composers. No sent success is shown without provider acceptance.
13. **Customer Progress:** Replaced disconnected display-only milestone/sharing state with the actual `project_roadmaps` data used by customer portals. Saves await database acceptance; visibility and customer previews share the same stages. Post update uses project chat and clearly states portal/email/SMS delivery. Disconnected bulk document/invoice/appointment switches were removed.

**Follow-up toolbar contrast hotfix:** Workbench's paper-toolbar ink token was overriding the Search pages and company-selector foreground while their purple brand backgrounds remained. Added a semantic `crm-topbar-control` role to only those two controls, with light brand foreground, icon, hover/open, focus and disabled styling in both Modern/Workbench and light/dark themes. The mobile search button also has an explicit accessible label. Create, paper textures, layout, palette choices, and portaled popover/menu surfaces were not redesigned.

## B. Existing systems reused

- Native measurement engine, saved reports, proposal builder, personal mail connector, and lead/job records.
- Existing room invitations, hashed tokens, expiry, exact-email binding, revocation, and audit.
- Existing roadmap/customer portal, team invitation server functions, permissions, and accounting ledger.
- Existing Stripe checkout/go-live controls, managed connector, signed webhook endpoints and the Stormbuddy 2.0 → CRM billing-bridge contract; no replacement account or cross-product revenue redirect.
- Existing embedded Stripe checkout components and per-user customer attribution for native campaign orders.

## C. Database and storage

Applied migrations:

- `0111_repair_room_acceptance_and_team_guards.sql` — lead-scoped room staff/admin access, exact guest acceptance transition, message/room company consistency, fixed team administration and manager eligibility.
- `0112_add_scoped_room_inbox_summary.sql` — authorized per-room latest-message/unread summaries.
- `0113_add_company_invoice_branding.sql` — tenant-scoped branding metadata and private storage policies.
- `0114_scope_customer_portal_to_lead_access.sql` — lead-scoped roadmaps, homeowner links, shared items, and portal invitations.
- `0115_repair_billing_event_retries_and_ordering.sql` — retryable event states, attempt/error tracking, source-event ordering and recovered company links.
- `0116_make_billing_company_claim_atomic.sql` — atomic company create/reuse/link for a claimed billing event, with sandbox events required to create sandbox tenants. Billing RPCs remain service-role-only.

Created private `company-branding` bucket with a 2 MB file limit. All new public tables have explicit grants and RLS. No financial history, ambiguous records, users, roles, or memberships were deleted or changed.

## D. Integrations and external status

- **Gmail:** No Gmail/Outlook connection is saved for any CRM user, so live provider sending/token refresh could not be tested. The linked workspace-owned Gmail App User Connector uses BYOK OAuth2 client `372332830839-9i1ej46c25g4gr79pmb1m6dd2a5t05et.apps.googleusercontent.com` (Google project `372332830839`). Its Google Cloud owner must add exact testers while in Testing or complete verification. This is not the Lovable-managed CRM sign-in client; no bypass was attempted.
- **Team invitation email:** `notify.stormbuddy.co` now reports **Active** and ready to send; the historical DNS blocker is no longer present. Existing sender acceptance/delivery status remains visible. No invitation email was sent, so current provider acceptance and recipient delivery remain unverified.
- **StormBuddy platform subscriptions:** The read-only Stormbuddy 2.0 source has `crmActivationConnected: false`; its Stripe webhook records paid CRM subscriptions as `pending_connection` and contains no CRM entitlement sender. Its historical docs report Stripe go-live complete, but no fresh provider/account check was available from this project, so that is not claimed as current live-readiness evidence. The separate CRM native Stripe go-live check remains at account connection `in_progress`, with later steps incomplete. BuddyScope/DealerIQ payment history cannot substitute for Stormbuddy 2.0 fulfillment or the CRM's native onboarding. No credentials were read or copied; no accessible BuddyScope project was found.
- **Native CRM payment repairs:** Campaign checkout previously hardcoded `sandbox` and used redirect checkout; it now derives the real environment, uses embedded checkout on the approved production origin, resolves the signed-in Stripe customer, and locks the exact persisted company campaign before creating a session. Webhook fulfillment now rejects unsettled payments and mode/amount/currency/company/order mismatches and checks database write errors. These are code-verified only: no Stripe session or charge was created.
- **Platform activation receiver:** Failed events can now be reclaimed, duplicate/in-progress events are handled, older subscription snapshots cannot overwrite newer access, and company creation/linking is atomic. A fresh 15:00 UTC secret-name check confirmed `BILLING_BRIDGE_SECRET` remains absent in the CRM. Stormbuddy 2.0 is being directly tasked with sender implementation; this CRM check has not verified that task's completion, so live platform billing remains intentionally blocked.
- **Measurements:** Existing Google measurement provider remains in-CRM; actionable server-key/quota/address errors were added. `billing_entitlements` returned 0 rows and `BILLING_BRIDGE_SECRET` is absent, so no company was treated as paid. New live provider measurements fail closed until verified CRM entitlements arrive; sandbox samples remain isolated. No new provider measurement or purchase was made.

## E. Verification performed

- **71/71 focused tests passed** across measurement routing/errors, email receipts/errors, radar, invoice branding, payments configuration, roadmap rules, authenticated entry, team invitations, and communications.
- Final authoritative follow-up: **58/58 tests passed** across billing access, measurement routing/errors and email formatting, including active-live inclusion, canceled paid-period access, missing/sandbox/BuddyScope/expired entitlement rejection.
- Final preview build: **build OK** (latest observed entry 14:09:56 UTC).
- Rolled-back live database checks passed: exact-email guest acceptance, safe same-guest retry, invitation transfer rejection, accepted-room inbox visibility, cross-company message rejection, and salesperson team-manager rejection. Read-back confirmed **0 QA rooms, 0 QA teams, 0 QA messages** retained.
- Signed-in browser: map started paused, three zoom-in actions produced no unsupported-zoom text or page error; chat, Team & Access, Customer Progress, Email, Proposals, Accounting, and registration screens loaded with **0 page errors and 0 same-origin HTTP errors**.
- Browser confirmed the new verified-access screen has Continue with Google and no open password-signup form.
- Browser confirmed the logo uploader and empty accounting state. Main Create Estimate was previously observed on the internal Proposals page with no BuddyScope frame.
- Final browser follow-up: Marketplace **Roof measurements** linked to and opened `/dashboard/measurements?q=`; the page contained **0 external links, 0 page errors and 0 same-origin HTTP errors**. No measurement was ordered.
- Full release suite: **822/822 tests passed across 109 files**. Two voice-overage fixtures initially contradicted the authorized aggregate-round-up rule; the fixtures were corrected (60 seconds = 1 minute, 61 = 2) without changing production math or rates.
- Billing follow-up: typecheck and latest preview build passed; **66/66 focused tests** passed across billing bridge, payment fulfillment, Stripe environment and marketing rules; full suite passed **837/837 across 110 files**. Basic security checks found no issues.
- Fresh 15:00 UTC diagnostics: production returned HTTPS 200; signed-in Marketing Center had checkout disabled, only Stripe's support frame, no visible payment form and **0 page errors**. The activation endpoint returned expected `503 bridge_not_configured`. Native Stripe remained `claim_account=in_progress` with later live steps not started/locked. Secret-name inspection found no CRM `BILLING_BRIDGE_SECRET`; aggregate reads found **0 entitlements and 0 billing events**. Fresh billing/payment regression tests passed **78/78 across 5 files**. No charge, activation or access change occurred.
- Rolled-back billing database assertions passed: concurrent active claims reject, failed events reclaim with attempt 2, completed events dedupe, repeated company claims return one tenant, sandbox events create `is_sandbox=true`, and live events create `is_sandbox=false`. Read-back confirmed **0 QA events and 0 QA companies** retained.
- Signed-in read-only Marketing Center check showed the campaign checkout button disabled with bulk provider setup required, no new campaign/checkout created, and **0 page errors**. No Stripe session, payment, email or campaign send was attempted.
- Production `https://newlook.stormbuddy.co`: verified the new identity-first registration screen, internal Marketplace → Measurements navigation, Storm, Chat, Customer Progress, Proposals, Team & Access, Email and Accounting/invoice upload. **0 page errors and 0 same-origin HTTP errors**. Team role options include company administrator, sales manager, sales rep, project manager, office manager and crew. Settled email state: Gmail **Not connected**, Outlook **Not set up yet by the account owner**. No send, purchase, invitation, role change or customer update was attempted.
- Toolbar hotfix preview: signed-in Playwright checks covered Modern/Workbench × light/dark at desktop 1280×1800 and mobile 390×844 with the purple palette. Search/company normal, hover, focus and disabled states passed; measured text/background contrast was **7.15:1 or higher**. Search entered text, placeholder, result menu, company menu and menu hover were visually checked; no company switch, OAuth flow or message was opened. Typecheck and preview build passed; **0 page errors**.
- Toolbar hotfix release: security basic checks completed with no issues found; full suite **822/822 tests passed across 109 files**. The first production check still served the prior release and was not counted as live. After deployment finished, signed-in production desktop and mobile checks at `https://newlook.stormbuddy.co/dashboard` found the scoped controls, **9.12:1** Search/company contrast, legible search/company menus and **0 page errors**. Screenshots confirmed the paper texture and Create button were preserved. A subsequent 998×675 check clicked the actual **Switch to light mode** control from dark mode in both Modern and Workbench, on preview and production; Search and company text remained light in every run.

## F. Quality-control result

**PASS for the implemented rules and tested preview paths.** Authorization was tightened rather than bypassed. No success is claimed for real email delivery, payment acceptance, invitation delivery, or record-dependent previews that were not exercised.

## G. Remaining limits / unverified behavior

- This account had **0 saved proposals and 0 invoices**, so Prepare email and branded invoice preview/print could not be exercised against a record. The uploader was visible, but no real logo was uploaded because an isolated branding fixture was not available.
- No real mailbox connection, provider send, token refresh, or inbox access was tested.
- No real team/room invitation or customer message was sent; those paths were tested with rolled-back database fixtures and read-only UI checks.
- Direct legacy `/dashboard/buddyscope` capture remained on its account-access loading screen at the capture timeout; no BuddyScope frame appeared. Main internal Create Estimate navigation was verified separately.
- Saved-measurement report/PDF controls remain record-dependent and were not retested in this account.

## H. Risks and safeguards

- Room/portal access now follows each lead's own/assigned/team/company scope. This may intentionally remove access previously granted by company-wide room policies.
- Invoice logos are private signed assets, not public URLs. Signed preview URLs expire; saved branding persists.
- Proposal email is a draft containing editable proposal text, not an automatic PDF attachment or delivery guarantee.
- Accounting remains operational bookkeeping, not a double-entry general ledger.

## I. Deployment and access state

- **Owner/access:** no owner, platform administrator, company role, or membership grant changed. Existing access remains as it was; nothing is newly PENDING from this repair.
- **Preview:** repaired UI is available in the current preview.
- **Backend:** migrations 0111–0116 and the private bucket are applied to the project's Lovable Cloud instance. The new billing operations remain service-role-only.
- **Production:** owner authorized deployment on November 17. Publishing was scheduled; the first smoke test still served the previous release, so a fresh publish was requested. The subsequent custom-domain smoke test confirmed the new registration flow and repaired pages at `https://newlook.stormbuddy.co`. The toolbar contrast hotfix was also published and subsequently verified on desktop and mobile production. Billing commit `55db976` was then published and production-smoke-tested: Marketing Center loaded with checkout disabled, no payment form and zero page errors; `/api/public/billing/entitlement` returned `503 bridge_not_configured`, proving the unsigned/unconfigured path remains closed. No emails, invitations, orders, charges, provider purchases, activations or real customer messages were sent.

## J. Required owner/next steps

1. In Google project `372332830839`, the OAuth client owner must add the exact intended Gmail accounts as approved testers while the app is in Testing, or complete Google verification; then connect one authorized test mailbox and perform a reviewed send. Secure setup: `https://console.cloud.google.com/auth/audience?project=372332830839`. The app's active `notify.stormbuddy.co` sender remains the legitimate path for team invitations and signing notifications, not personal customer mailbox sending.
2. For the CRM's separate native Macy/marketing Stripe integration, connect the Stripe test-environment account, complete Stripe business/bank/security onboarding, install the Lovable app on the live account, and allow automated key provisioning/readiness to finish. This does not replace Stormbuddy 2.0 platform-subscription fulfillment.
3. **Stormbuddy 2.0** project `1ce03976-e93b-433c-b1b0-65ca53b93c20` is being directly tasked with the verified sender from its paid Stripe webhook/tracking path to `https://newlook.stormbuddy.co/api/public/billing/entitlement`. Owner-blocking secure action: generate one strong random value locally and save the identical private `BILLING_BRIDGE_SECRET` in both projects' **Project Settings → Secrets**; never expose it in chat. The source task must pass sandbox activation/retry before changing `paymentRules.crmActivationConnected` to `true`. Real live CRM entitlement events are required before provider measurements; the fresh count remains 0.
4. Exercise proposal email and branded invoice preview with authorized test records, and test one private logo upload in an isolated company. The sender domain is Active, but one reviewed invitation test is still needed to verify provider acceptance/delivery.
5. The verified repairs are now on the production/custom domain. External Gmail, billing-bridge and Stripe readiness steps above remain PENDING; future code changes require their own review and deployment authorization.

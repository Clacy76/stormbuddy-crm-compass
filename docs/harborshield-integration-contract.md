# HarborShield ThreeSixty — verification contract (2026-11-06 UTC)

## Identity and currentness
- **Confirmed main portal project: e525c3b1-773f-4a1f-ae4e-6070c024443c**, explicitly confirmed by Curtis at 03:28 UTC Nov 6. Deployed production URL/auth still not verified. No external customer data sent.
- Local CRM homeowner experience exists at `https://newlook.stormbuddy.co/home`; source and signed-in preview are distinct from evidence that a separate production HarborShield deployment is approved.
- Candidate workspace project `e525c3b1-773f-4a1f-ae4e-6070c024443c`, snapshot `9cc9fd9b`, began as Screenshot Match but now contains real property, weather and Renquest partner API code. This does NOT prove production identity, deployment configuration or permission to connect. No rejection based solely on its old description.
- Kore Klient snapshot `9631b5fd` links to legacy `https://ap.tothshield.com/login`; that is not verified as the intended customer portal and was not connected.
- Workspace connections include no HarborShield service connection. `HARBORSHIELD_API_URL` and `RENQUEST_SECRET_STORMBUDDY` were not configured.

## Existing verified source integration points
CRM: `homeowner_links`, expiring SHA-256 invitation tokens, verified email acceptance, `/join/$token`, `/home`, `shared_items`, private field-photos files, `project_roadmaps`, `room_messages`, `CustomerPortal`, `RoomChat`. Local sharing stays local; no parallel external chat was introduced.

Candidate HarborShield source exposes:
| Endpoint | Contract |
|---|---|
| POST `/api/public/renquest/v1/customers/invite` | external_customer_id, optional external_lead_id, email, name → link_id/status/invite_url |
| POST `/api/public/renquest/v1/projects` | external_customer_id, external_project_id, title, stage/stages/status/version → project_id/applied |
| GET `/api/public/renquest/v1/messages` | external_customer_id and optional since → up to 200 messages |
| POST `/api/public/renquest/v1/messages` | external_customer_id, external_message_id, sender_name/body/sender_type → message_id/duplicate |

Headers: `x-renquest-partner`, `x-renquest-timestamp` (milliseconds), `x-renquest-signature`. HMAC-SHA256 hex over `${timestamp}.${METHOD}.${pathWithQuery}.${rawBody}`, GET empty body; per-partner `RENQUEST_SECRET_<SLUG>` and active integration_partners row. Source permits five-minute skew. No call was made.

### Required corrections/verification BEFORE that contract is safe to activate
Candidate API lacks property storm event endpoints, channel-consent receipts, robust revocation and invite expiry/atomic acceptance. Customer-level chat associations and partner-wide credentials do not establish company/property-scoped authorization. Timestamp parsing lacks a finite-number check. Source-only version checks must be tested for concurrent updates. Do not bridge existing chat into its customer-global thread until isolation is proven.

## CRM pieces implemented now
- `monitored_properties`: stable UUID per company+lead, no automatic enrollment of existing records.
- Explicit project acceptance; verified matching email, atomic locked claim, no invited-email disclosure on mismatch. Creating an invitation verifies per-record lead edit permission and registers the property without consent.
- Separate optional homeowner monitoring/email/SMS/call choices, disclosure `monitoring-v1`, audited changes, immediate withdrawal; contractor cannot grant consent for homeowner.
- Homeowner-confirmed coordinates. Address edits invalidate location and permissions. No automatic paid geocoding calls.
- On-request sync of already stored NOAA MRMS rolling-24h radar cells within 0.5 mile, threshold 0.5 inch. Event timestamps are PRODUCT TIMES, not exact observations. One event per property+UTC product day, transactionally audited and deduplicated. Different storms inside that rolling window are not distinguishable. No historical backfill or scheduled notification loop claimed.
- In-app local portal alerts reuse same event rows and existing job timeline on `/home`. No messages, calls, emails, push or external deliveries.
- Optional `first_on_door_entitlements` is service-write-only and defaults to no subscription; no owner checkbox can fabricate a paid entitlement. No billing adapter/charge was created.

## Cross-app contract and implemented CRM endpoint
Identity handshake must establish owner-approved HTTPS origin, deployment/project identity, active partner and key ownership with a harmless signed challenge. Store verified configuration server-side; never accept caller-supplied destinations.

External IDs MUST namespace company: `crm:<company_uuid>:homeowner:<link_uuid>`, property UUID and explicit tenant mapping. Never match customers by address/email alone across companies.

Events: `{schema_version:1,event_id,company_id,property_id,enrollment_id,type,occurred_at,source,source_product_time,payload,consent_version}`. Types: enrollment.accepted/revoked, consent.changed, storm.detected, milestone.updated, document.shared/unshared. Homeowner receipt must prove matched verified identity. Channel permissions require purpose, exact disclosure hash/version, verified contact, affirmative evidence and withdrawal timestamp; legal/provider review needed before automated outreach.

Delivery: transactional outbox only after identity/consent approval, unique destination+event_id, signed request, recipient deduplication, explicit durable receipt, retry backoff for known failures, no blind retry for ambiguous writes; opt-out rechecked immediately before dispatch. No outbox dispatcher exists yet because target contract is unverified. Shared document URLs must be short-lived scoped links; never public bucket URLs or full CRM payloads.

Jackie: verified unexpired add-on AND active enrollment AND monitoring consent AND applicable verified channel permission AND verified destination AND explicit owner release gate. Otherwise intelligence/manual follow-up only. Current pure eligibility tests cover this AND logic; no Jackie dispatcher is wired.

## Access needed
Owner-confirmed intended portal URL/project, deployment owner's identity attestation, approved endpoint documentation, active tenant-scoped partner registration, strong server signing secret, consent/opt-out callback contract, receipt/replay requirements, and subscription provider webhook proof. Put private credentials in Project Settings → Secrets only after verification; never chat. No customer export requested or other project's private database queried.

## A–J Development Report
A. Changes: consent/property/event controls, explicit verified acceptance, CRM/portal monitoring panels, pending integration status.
B. Reused: local homeowner invitations, roadmap, shared files, chat, MRMS ingestion and audit.
C. Database: additive migrations 0033/0034; no old records deleted or auto-consented. Shared database changes apply immediately, even while frontend remains unpublished.
D. Integrations: local only; candidate Renquest source documented, not connected.
E. Tests: 16 rule/regression unit tests passed; 12 isolated live security checks passed; 43 existing homeowner portal checks passed. Signed-in homeowner UI proved persisted monitoring/SMS choices, stored-data check, withdrawal, reload readback and disabled storm check after opt-out. Desktop/mobile homeowner view: no runtime errors or phone overflow. No positive storm match or external delivery was fabricated; positive-event insertion remains unverified.
F. QC: local consent workflow PASS; external integration NOT VERIFIED. Build OK. CRM page retains an existing narrow-screen toolbar overflow; homeowner page has none.
G. Limits: no external identity, storm receiver, delivery receipts, live entitlement billing, legal channel language/contact verification or scheduled monitoring.
H. Risks: new verified-email requirement may require existing unverified homeowners to verify; old invitations remain valid but require explicit acceptance. Legacy concepts remain visibly simulated. Manual coordinates can be wrong; location confirmation is not survey proof. Synthetic property/consent/events and test users removed; an empty test company is retained because the last-owner trigger prohibits tenant deletion. No production constraint was bypassed to remove it.
I. Release: not published; not authorized for outbound outreach.
J. Next: configure deployed URL/auth for the now-confirmed portal, align provider-side scope/consent fixes and run signed end-to-end tests before connecting.

## Confirmed-project coordination update — 03:28 UTC onward
Implemented `harborshield-contract.ts`, `harborshield-adapter.server.ts`, `harborshield-sync.functions.ts` and CRM callback route `/api/public/harborshield/events`.

### Matching IDs (all provider external IDs under 128 characters)
- contractor: `crm:<company_uuid>`
- homeowner/customer link: `crm:<company_uuid>:h:<local_homeowner_link_uuid>` — isolated per invited property relationship, not global email
- property: `crm:<company_uuid>:p:<property_uuid>`
- project/job workspace: `crm:<company_uuid>:j:<property_uuid>` — current one-lead/property workspace, not a false distinct job association
- storm: `crm:<company_uuid>:s:<property_storm_event_uuid>`
- event delivery: outbox UUID, binding UUID and stable event key

Database migrations 0035/0036 add binding/outbox/inbox and authoritative add-on/remote-enrollment/channel gate. Browser cannot apply remote acceptance. Signed callbacks validate exact company/binding/property/customer ID match; versions are monotonic under row lock, event UUIDs deduplicate, local revocation cancels held events and cannot be undone by remote acceptance. No cross-project JWT or shared database assumption.

`Prepare portal sharing — no delivery` prepares property invitation, project roadmap, document metadata manifest, direct-chat room manifest and existing storm events. Payloads stay **held**, with audit entries; file paths, file bytes and private/internal chat bodies are not exported. External document transfer and chat sync are NOT implemented because reviewed HarborShield endpoints lack the required property-scoped contract. Existing local documents/chat continue working.

Adapter knows only the reviewed invite/project endpoints, signs exact raw request paths/bodies and refuses redirects. Ambiguous results are not retried. It is NOT attached to a dispatcher. No emails/invite notifications are sent even when an invitation manifest is prepared. Invite payload must ultimately be assembled from the authorized link at dispatch, not arbitrary client data.

### CRM receiver configuration to hand to HarborShield
Endpoint: `https://newlook.stormbuddy.co/api/public/harborshield/events` after explicit publishing approval. It is preview-only code currently; do not claim deployed receiver availability.
Headers: `x-renquest-partner: harborshield`, `x-renquest-timestamp` (13-digit UTC milliseconds), `x-renquest-signature` (64-char lowercase HMAC SHA256 hex).
Signature: `${timestamp}.POST.${pathname+query}.${rawBody}`. Finite timestamp required, five-minute skew maximum, strict 64KB body bound, strict JSON schema.
Envelope: `{schema_version:1,event_id,company_id,binding_id,property_id,external_customer_id,version,type,payload}`.
Types accepted: `enrollment.accepted`, `enrollment.revoked`, `consent.changed`.
Acceptance payload: verified_email + remote_homeowner_id + remote_property_id + remote_enrollment_id (UUIDs); receipt must come from verified homeowner acceptance on HarborShield, not registration alone. Consent payload: same remote_enrollment_id, disclosure_version, monitoring/email/sms/call booleans. Returns event_id and duplicate/applied/stale/revoked receipt. Tenant mismatch returns 409; invalid signature 401; malformed JSON 400; disabled connection 503.

Secrets/config (not supplied): `HARBORSHIELD_API_URL` exact approved HTTPS origin; `RENQUEST_SECRET_STORMBUDDY` for CRM→portal; separate `HARBORSHIELD_WEBHOOK_SECRET` for portal→CRM, each at least 32 random characters; `HARBORSHIELD_CALLBACKS_VERIFIED=true` only after deployed sender tests. Future dispatcher must additionally require `HARBORSHIELD_DEPLOYED_AUTH_VERIFIED` and `HARBORSHIELD_SYNC_ENABLED`; no dispatcher reads these or sends yet. Add private values in Project Settings → Secrets in each appropriate project, never chat or VITE variables. HarborShield must activate the stormbuddy partner and implement the matching signed callbacks/property consent/revocation scope.

### A–J current implementation report
A. Confirmed identity reflected in CRM; secure adapter, ID contract, held sharing and callback receiver added.
B. Reused local property/invitation/roadmap/documents/chat/storm history; no duplicated homeowner account.
C. Additive 0035/0036 tables/functions/RLS; no production data auto-shared.
D. Existing Renquest invite/project compatibility documented; no real calls, SMS, email or portal API requests.
E. 17 unit tests passed; 19 isolated live checks passed, including cross-tenant denial, browser callback denial, durable queue dedup, service acceptance replay and disabled outreach without add-on.
F. Build OK. Browser sharing workflow could not complete because test account remained on “Loading your account”; not claimed verified. External signed webhook round-trip remains unverified.
G. Blocked: deployed portal origin/keys/auth, receiver coordination, document/chat property scope, storm receiver, legal contact validation, real subscription webhook and external sync dispatcher.
H. Separate local vs remote consent maintained; remote acceptance does not create a local session. Synthetic test company retention follows existing last-owner safety.
I. Not published; no outbound contact enabled.
J. HarborShield project should implement this envelope and scope, then both projects run signed isolated acceptance/opt-out/tenant tests before activation.

## Core/premium safeguards — owner rule 06:24 UTC November 6
- $249 Core retains storm tracking, canvassing, monitored lead/customer property alerts **to the roofer** and manual follow-up, regardless of First on the Door. Existing monitoring consent/location requirements remain privacy safeguards, not a premium paywall.
- First on the Door is separate paid opt-in automation. No premium price is invented. Storm-triggered email/SMS/Jackie calls, AI booking and HarborShield homeowner alerts require active paid live add-on, verified remote HarborShield acceptance, property monitoring and legally reviewed applicable channel consent. Manual user-confirmed Stormy scheduling is not storm-triggered automation and stays unchanged.
- Local CRM lead/client flags, local invitation acceptance and communication preference checkboxes are not remote enrollment/legal consent. Remote accepted binding must carry verified homeowner/property/enrollment IDs. Local revoked invitations veto automation immediately.
- `storm_channel_evidence` holds service-verified channel evidence: binding/company/channel, matching current remote_version, disclosure hash, receipt ID, affirmative consent time, contact verification, legal review, withdrawal/opt-out and IANA timezone + quiet hours. No browser writes. Portal `monitoring-v1` preferences cannot populate it or pass the gate.
- `storm_automation_policies` defaults to zero approved units and delivery off. Missing/expired/exhausted budget blocks eligibility. Units/cost schedule must be owner/provider-approved; no monetary limit is invented. No usage is consumed because **no dispatcher exists**. A future dispatcher must reserve budget atomically and recheck current consent/entitlement/timezone immediately before a send; this implementation does not claim that live delivery is ready.
- `harborshield_outreach_eligibility` accepts call/sms/email/portal, enforces the above and always returns `delivery_allowed:false` during verification. `record_storm_automation_decision` is service-only, validates company/property/storm identity, locks binding and deduplicates `(binding,storm,channel,action)` for outreach/appointment/homeowner_alert; decisions and existing access audit retain blocked-event evidence. Blocked decisions are terminal for that event/action; no automatic retry or send.
- Homeowner storm rows are withheld by RLS during verification; roofer per-record access remains unchanged. Jobs, documents and customer chat are not put behind this premium gate.

### Confirmed portal coordination evidence
Read-only HarborShield snapshot `0ebba26e` at project `e525c3b1-773f-4a1f-ae4e-6070c024443c` has `src/lib/portal-rules.ts`: outbound off, subscribed/enrolled/legal-channel-consent/opt-out/quiet-hours/dedup checks. `portal.functions.ts` saves requested communication preferences, explicitly **not legal consent**. The CRM matches overnight/equal-endpoint quiet-hour semantics and adds timezone validation, paid live proof and budget requirements. No code was pushed into that project, no cross-project customer records were read, and no signed round-trip is claimed.

Portal must implement matching **verified receipt** ingestion and immediate opt-out/channel withdrawal callbacks, map voice→CRM call and in-app storm alerts→portal channel, carry property/company/binding/remote-version identities and honor the same budget/release policy. Existing v1 callbacks remain preference/enrollment callbacks only: they do not accept legal evidence. Until a reviewed signed receipt contract is implemented on both sides, evidence stays empty and automation fails closed. Signing keys, live billing proof, verified URL/auth, legal review, approved usage units and end-to-end acceptance/withdrawal tests remain blockers. No calls/SMS/emails/in-app storm alerts or automated appointments were initiated; not published.

## Customer chat bridge — CRM side (2026-12-02 UTC)
Supersedes "Do not bridge existing chat" above only for the tenant-bound path described here. Verified against HarborShield snapshot `4d242d28`; live HarborShield secrets and partner row remain unverified.
- HarborShield now requires `x-renquest-tenant` (company UUID) and a company-bound secret (`RENQUEST_SECRET_STORMBUDDY_<TENANT>` or `RENQUEST_TENANT_STORMBUDDY` + `RENQUEST_SECRET_STORMBUDDY`). The CRM sender sends that header on every call.
- CRM server settings (all three required, otherwise every call is held): `HARBORSHIELD_PORTAL_ORIGIN`, `HARBORSHIELD_PARTNER_SECRET`, `HARBORSHIELD_CHAT_COMPANY_ID` (the one company the bridge is on for).
- Connect: staff action on the lead's HarborShield panel calls `customers/invite` with `crm:<company>:h:<link>`; HarborShield returns its own invite link; nothing is emailed. Requires an unrevoked CRM homeowner link and edit permission.
- Enrolment proof: the first successful signed `GET messages` (HarborShield returns it only for an enrolled, unrevoked customer with a live property). No callback is needed.
- Out: staff text in the lead's direct room written after connecting, `external_message_id` = CRM `room_messages.id` (idempotent on HarborShield). Never internal/group rooms, internal notes, or attachments.
- In: HarborShield never pushes. While a staff member has the chat open (30 s interval, paused when the tab is hidden) the CRM reads with the `(created_at,id)` cursor and saves only `sender_type=homeowner`, `origin=harborshield` messages once via service-only `harborshield_chat_ingest`.
- Stop: CRM "Remove access" revokes the binding (existing trigger); HarborShield 403/404 after an active connection sets the chat link to `stopped`. Saved history is kept.
- Not built: background fetch, attachments, HarborShield-side changes.

## Lead → Invite to HarborShield 360 (2026-12-02 UTC, preview only)
Verified against HarborShield snapshot `1d5f2621`. No signed call, email or database migration was made.

### What was wrong
- The lead panel's "Invite homeowner" built `https://<this CRM>/join/<token>`: a Storm Buddy project-page link under a HarborShield 360 label. Signed out, it led to the Storm Buddy Login page.
- That button never sent email. The only verification email in the path was the Storm Buddy sign-in page's optional "invitation setup link" (`requestAuthorizedInviteLink` → Cloud Auth one-time link, default auth sender). Auth logs show no such request, so no verification email was ever issued for the two pending invitations.
- App email (`notify.stormbuddy.co`) is Active; it was simply not used by this path.

### What the lead now does
- `Send invitation` and `Copy HarborShield link` (`HarborInvite.tsx` → `issueHarborInvite`). Both call HarborShield's existing signed `POST /api/public/renquest/v1/customers/invite` with headers `x-renquest-partner: stormbuddy`, `x-renquest-tenant: <company uuid>`, `x-renquest-timestamp`, `x-renquest-signature` and body `{external_customer_id: crm:<company>:h:<link>, email, name, external_tenant_id, external_property_id: crm:<company>:p:<property>, external_lead_id: crm:<company>:l:<lead>}`. Response `{link_id, status, invite_url}` is unchanged.
- The returned link is used only when it is `https://<HARBORSHIELD_PORTAL_ORIGIN>/invite/<48 hex>` (`validHarborInviteUrl`); any other address is refused as `untrusted_link`. No Storm Buddy link is substituted.
- Existing invitations: same email reuses the CRM homeowner link and binding. Current HarborShield snapshot fcdabf35 preserves an unexpired invitation without extending expiry; expired unclaimed invitations rotate their token atomically. A different email starts a new homeowner link (new external customer ID). `status: linked` returns no link and reports the homeowner as already connected. HTTP 403 (homeowner-revoked) is reported as ended; only the homeowner can re-authorize.
- Email: `harborshield-invite` app email, one per press (`harborshield-invite-<link>-<attempt>` idempotency key), sent only after HarborShield confirmed the invitation.
- Email ownership is verified by HarborShield: its `claimInvite` requires a confirmed account email equal to the invited email. The CRM adds no bypass.
- Status comes from `access_audit` rows per homeowner link (`harborshield_invite_link_issued|linked|refused|email_accepted|email_failed|email_blocked`) plus the chat link state: Not switched on → Not invited → Waiting for homeowner (email: not sent / handed to email service / not accepted / blocked) → Email confirmed · connected → Connected · property chosen, or Ended by homeowner. "Handed to email service" is never shown as delivered or verified.
- Enrolment receipt: HarborShield has no sender for the CRM's `/api/public/harborshield/events` receiver. `linked` is read from the invite response; `enrolled` from the first successful signed message read (existing chat bridge).
- The old Storm Buddy project-page link remains, relabelled as such.

### Blocks enablement
1. This project: `HARBORSHIELD_PARTNER_SECRET` was saved through the secure form Dec 2. `HARBORSHIELD_PORTAL_ORIGIN` and `HARBORSHIELD_CHAT_COMPANY_ID` are set. A synthetic signed consent read returned HTTP 401 `unknown partner`; local configuration is not proof of counterpart readiness.
2. HarborShield 360 project: `RENQUEST_TENANT_STORMBUDDY` = the chosen company ID and `RENQUEST_SECRET_STORMBUDDY` = the same secret; an active `integration_partners` row with slug `stormbuddy`; `/invite/$token` and the invite endpoint published at the configured address. None verified from here.
3. HarborShield's own sign-up confirmation email uses its default auth sender independently of the CRM invitation email. Snapshot fcdabf35 documents email enabled and auto-confirm disabled, plus signup/resend/recovery return-path repairs. Actual hosted inbox delivery and callback allowlist remain unverified; a custom HarborShield app-email domain is not required for default auth verification.
4. Publishing this CRM preview.

# HarborShield ThreeSixty — verification contract (2026-11-06 UTC)

## Identity and currentness
- **Verified production HarborShield URL: none.** No external connection was created or customer data sent.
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

## Proposed future cross-app contract (NOT deployed endpoints)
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
J. Next: owner provides intended production identity, then provider-side fixes and signed isolated acceptance/tenant tests before connecting.
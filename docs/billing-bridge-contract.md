# Billing Bridge Contract — Stormbuddy 2.0 → StormBuddy CRM Compass

Version 1 · November 6, 2026 · Status: CRM receiver built and published; signed source sender implementation inspected in Stormbuddy 2.0 commit `7dd85a90`; CRM shared secret not yet configured.

## Purpose

Stormbuddy 2.0 (marketing/billing site, project `1ce03976-e93b-433c-b1b0-65ca53b93c20`) is the system of record for payments. When Stripe confirms a paid subscription there, it notifies this CRM so the roofer's company, owner login, seats and AI-agent entitlements are created automatically. The CRM never trusts client-sent prices or self-reported status — only signed server-to-server events.

## Endpoint

- Production (published and smoke-tested November 17): `https://newlook.stormbuddy.co/api/public/billing/entitlement`
- Preview/testing: `https://project--57bab958-80ba-4682-a74a-cdec72e772d6-dev.lovable.app/api/public/billing/entitlement`
- Method: `POST`, `Content-Type: application/json`

## Authentication

Shared-secret HMAC, same scheme as Stripe webhooks:

- Header: `x-billing-signature: t=<unix_seconds>,v1=<hex_hmac_sha256>`
- Signature payload: `<t>.<raw request body>`
- Secret: `BILLING_BRIDGE_SECRET` — must be identical in both projects' Project Settings → Secrets. Create one strong random value (`openssl rand -hex 32`) and paste it into both. Until it is set here, the endpoint returns `503 bridge_not_configured` and provisions nothing.
- Timestamp tolerance: 5 minutes.

## Payload

```json
{
  "event_id": "unique-per-event id (idempotency key, e.g. Stripe event id)",
  "environment": "sandbox | live",
  "kind": "activated | updated | past_due | canceled",
  "occurred_at": "ISO-8601 source-event time (required for replay ordering)",
  "customer": { "email": "owner@roofing.com", "name": "…", "external_user_id": "2.0 user id" },
  "company": { "name": "Top Roofing", "external_company_id": "2.0 company_accounts id" },
  "subscription": {
    "id": "sub_…", "customer_id": "cus_…", "status": "active",
    "product_key": "stormbuddy_cip_monthly",
    "extra_seats": 3, "agents": ["stormy_sales"], "jackie": false,
    "billing_cycle": "monthly", "current_period_end": "ISO-8601 or null"
  }
}
```

## CRM behavior

- **Idempotency and recovery**: `event_id` is unique in `billing_events`. Completed retries return `{received: true, duplicate: true}`; failed or abandoned processing claims may retry and recover their linked company. Concurrent active claims return `409 event_in_progress` so the sender retries later.
- **Replay ordering**: `occurred_at` is required. Entitlements retain `source_event_id` and `source_occurred_at`; older or same-time competing snapshots are acknowledged as `stale_event` without changing users, companies, memberships or access. Same-event retries are allowed to finish partial work.
- **Product mapping**: `stormbuddy_cip_monthly` / seat / agent / jackie keys → CRM access. `buddyscope_*` keys are recorded for audit but never create CRM access (BuddyScope is a separate app). Unknown keys are rejected.
- **Provisioning** (CRM products only): find-or-create the auth user by email (new users set their password via the sign-in page reset flow — no password crosses the bridge), find-or-create the company by `external_company_id`, upsert the owner membership, upsert the entitlement with seat limit (1 + extra seats, max 201), agents, Jackie flag and period end.
- **Access rule** (mirrors 2.0's `subscriptionAccess`): `active`/`trialing`/`past_due` count while the paid period runs; `canceled` keeps access until `current_period_end`; `incomplete` never counts.
- **Atomic company recovery**: `claim_billing_company` creates or reuses and links the company in one transaction. A retry cannot leave an unlinked duplicate tenant; repeat subscriptions for the same external company reuse its CRM tenant. Migration 0117 serializes different event IDs for the same external company with a transaction lock, so simultaneous activation events cannot create two tenants.
- **Complete identity lookup**: migration 0117 adds the service-role-only `find_billing_user_id` lookup across the entire auth directory. The receiver re-resolves the email after a concurrent create attempt instead of depending on a 1,000-user page or creating a duplicate identity. It writes only company owner membership; no platform role is granted by the receiver.
- **Environment isolation**: `sandbox` events provision isolated `is_sandbox` companies so the flow can be tested end to end, but `environment='sandbox'` entitlements must never count as live paid access (`isLiveEntitlement` in `src/lib/billing-bridge.ts`).
- **Tenant isolation**: entitlements are readable only by members of the linked company (`is_member` RLS); `billing_events` is service-role only.

## What Stormbuddy 2.0 must implement (sender side)

1. Add `BILLING_BRIDGE_SECRET` (same value) to its Secrets.
2. In its Stripe webhook handler / `trackSubscription`, after a verified paid event, POST the payload above to the endpoint, signed as described. Send `activated` on first payment, `updated` on plan changes, `past_due` on failed renewal, `canceled` on cancellation. Use the Stripe event id as `event_id`.
3. Treat any non-2xx as a failure and retry with backoff (the CRM dedupes).
4. Set `paymentRules.crmActivationConnected` to `true` only after a sandbox end-to-end test passes.

## Current blockers — refreshed 16:18 UTC November 17

- `BILLING_BRIDGE_SECRET` is absent in the CRM by secret-name inspection. The source project's current secret state was not inspected here. Owner action: generate one strong random value locally (for example `openssl rand -hex 32` or a password manager), then add the identical value under that exact name in **both** projects' **Project Settings → Secrets**. Never paste the value into chat, code or documentation.
- The signed sender implementation is present in the inspected Stormbuddy 2.0 source snapshot (`7dd85a90`). Its payload uses the expected `stormbuddy_cip_monthly` product key, HMAC header, source environment, event ID and complete subscription snapshot. Verified Stripe webhook reconciliation queues deliveries; immediate delivery is best-effort and a protected retry route preserves pending deliveries. Actual source scheduling/delivery was not invoked from this CRM check.
- The source live gate must remain off until the identical secret is present, the verified sender passes sandbox fulfillment/retry checks, and the owner deliberately enables live billing.
- The CRM endpoint is published. A fresh November 17 production smoke test returned `503 bridge_not_configured`, so no signed activation is possible until the shared secret is configured.
- Fresh aggregate CRM reads after the rolled-back migration 0117 checks found **0 entitlements, 0 billing events and 0 QA fixtures**. No paid access has been fabricated or granted. Actual signed sandbox end-to-end activation remains NOT VERIFIED until the shared secret is configured.

## Measurement entitlement (owner decision, November 17)

The CRM does not block sign-in for companies without a live entitlement — existing companies (including the owner's) must not be locked out. New non-sandbox provider measurements now fail closed unless `billing_entitlements` contains CRM access with `environment='live'` and the access rule above. Built-in measurements and estimates create no BuddyScope checkout or separate measurement charge. Sandbox workspaces keep their labeled sample-only path. Existing saved reports remain readable; this gate does not fabricate an entitlement or mark an unpaid company paid.

On November 17 the table contained no entitlement rows, so live provider measurements remain externally blocked until the verified billing sender supplies real CRM entitlements.

## Owner clarification: Core versus premium (06:24 UTC November 6)
Storm Buddy **$249 Core** includes storm tracking, canvassing, monitored lead/customer property alerts **to the roofer** and manual follow-up. No live catalog/price was changed. First on the Door is a **separate paid opt-in add-on**, with no premium price specified here.

The authoritative billing sender must include this optional object inside `subscription` only after verifying the purchased add-on line item and paid Stripe invoice server-side:
```json
"first_on_door": {
  "subscribed": true,
  "payment_verified": true,
  "paid_through": "2026-12-06T06:24:00Z",
  "stripe_price_id": "actual verified add-on price ID",
  "stripe_invoice_id": "actual paid invoice ID"
}
```
Example is a contract shape, not a subscription or invented catalog key. `jackie:true`, an agent purchase, Core purchase or BuddyScope product never proves First on the Door subscription. Automation requires live + active + verified paid add-on + future paid-through. Sandbox/trialing/past_due/canceled/incomplete never activate automation; Core's existing access/grace remains unchanged. Live events without the object revoke an existing add-on linked to that same subscription. Signed sender events must represent the complete current entitlement snapshot. Migration 0115 and the updated receiver reject older/same-time competing snapshots and allow failed or abandoned processing claims to recover; same-event retries remain valid. Live sender activation still requires the shared secret, sender implementation and a passing sandbox end-to-end test.

Migration 0038 adds payment evidence to the service-write-only premium record. Older records default to sandbox/unverified and cannot authorize automation. CRM gate cross-checks the live active billing row. No paid webhook, price or invoice was fabricated; sender changes must occur in Stormbuddy 2.0 project `1ce03976-e93b-433c-b1b0-65ca53b93c20`.

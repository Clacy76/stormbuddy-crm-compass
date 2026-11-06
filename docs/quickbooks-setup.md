# QuickBooks Online setup

The CRM integrates with **QuickBooks Online only** (Desktop is separate and unsupported).
Each contractor company connects its own QBO company (realm); tokens are stored
pgcrypto-encrypted and are readable only by server code.

## Required secrets (Project Settings → Secrets)

| Secret | Where it comes from |
| --- | --- |
| `QBO_CLIENT_ID` | Intuit Developer app → Keys & credentials |
| `QBO_CLIENT_SECRET` | Intuit Developer app → Keys & credentials |
| `QBO_TOKEN_KEY` | Random 32+ char string you generate; encrypts stored tokens |
| `QBO_WEBHOOK_VERIFIER` | Intuit Developer app → Webhooks → verifier token |
| `QBO_ENVIRONMENT` | `sandbox` while testing, `production` after Intuit production approval |
| `APP_ORIGIN` | e.g. `https://newlook.stormbuddy.co` (no trailing slash) |

Until `QBO_CLIENT_ID`, `QBO_CLIENT_SECRET` and `QBO_TOKEN_KEY` are present, the
QuickBooks panel shows "not configured" and Connect is disabled — nothing is faked.

## Intuit Developer app configuration

1. Create an app at https://developer.intuit.com with the scope
   `com.intuit.quickbooks.accounting`.
2. Add the redirect URI (must match `APP_ORIGIN` exactly):
   - `https://newlook.stormbuddy.co/api/public/qbo/callback`
   - Preview/testing: `https://project--57bab958-80ba-4682-a74a-cdec72e772d6-dev.lovable.app/api/public/qbo/callback`
3. Enable webhooks for the **Invoice** and **Payment** entities with endpoint:
   - `https://newlook.stormbuddy.co/api/public/qbo/webhook`
   Copy the verifier token Intuit shows into `QBO_WEBHOOK_VERIFIER`.
4. Production keys require Intuit's production approval; until then use sandbox keys
   with `QBO_ENVIRONMENT=sandbox` and a sandbox QBO company.

## How it works

- **Connect**: owner/accounting admin clicks Connect → single-use 15-minute OAuth
  state (CSRF) → Intuit consent → callback verifies state, exchanges the code and
  stores tokens encrypted. Sync starts **off**.
- **Mapping**: the admin maps existing QBO customers/items/accounts/tax codes.
  Unmapped invoice lines are rejected, never guessed.
- **Export**: approved invoices (with customer, line items, recorded payments) go to
  QBO through a durable queue with a unique idempotency key per entity version, plus
  the QBO `requestid` header — retries never create duplicates. Failed rows back off
  exponentially (1m → 60m cap) and surface in the panel.
- **Import**: webhooks queue a canonical re-fetch of the changed invoice/payment
  (the webhook payload itself is never trusted); payment/balance status is
  reconciled back. QBO is the source of truth for payment status; Storm Buddy is
  the source of truth for invoice lines and amounts.
- **Conflicts**: if both sides changed an entity since the last export, a human
  resolves it in the panel — no silent winner, no sync loops.
- **Never**: bank transfers, payment processing, summary journals alongside
  individual invoices (double counting), or automatic historical backfill.
- **Disconnect**: wipes stored tokens and disables sync; the QBO-side grant can be
  revoked in Intuit's settings.

## Permissions

Every read/write checks `has_perm(company_id, 'accounting', ...)` server-side;
RLS on all `qbo_*` tables enforces the same per-tenant isolation. The browser role
picker cannot grant access.

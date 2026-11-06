# src/lib notes

- Platform overview uses platform_roles, independent of company roles; authorize every server read before privileged aggregates, and access changes use an audited DB function protecting the last admin. Why: platform oversight must not grant tenant impersonation or leak tokens.

- QuickBooks Online: QBO access only via `qbo.server.ts` (encrypted tokens, refresh rotation) behind accounting-gated `qbo.functions.ts`; OAuth/webhook under `/api/public/qbo/*` (single-use state, HMAC); sync starts off, sample ledger rows never sync. Why: no guessed auth, no double counting, tenant isolation server-side.
- Marketing Center: pricing/audience/credit/status rules pure in `marketing.ts`; bulk sends only via `marketing-mail.server.ts` (Resend-compatible, `MARKETING_EMAIL_*` secrets) — never through the transactional app-email service. Credits activate only from the signed Stripe webhook (`kind=marketing_credits`); debit is an optimistic-locked admin update; per-recipient `idempotency_key` is unique. Why: marketing must not harm transactional deliverability, and no double charge/send.

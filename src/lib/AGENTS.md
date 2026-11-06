# src/lib notes

- Native apps are Capacitor hosted shells for the fixed production CRM origin; device adapters live in `mobile.ts`, rule checks in `mobile-policy.ts`, and native purchases stay disabled. Why: server functions and secrets must remain hosted while existing customers get device features safely.

- Dark-map support is browser-only OpenFreeMap/MapLibre with an explicit Vite worker; storm navigation preserves report coordinates/day and NWS polygon bounds. Why: keep Leaflet overlays without CARTO key requirements or stale home focus.
- Operational controls use global/company deny-wins flags, audited admin RPCs and server AI/account guards plus restrictive tenant RLS. Why: shutoff is enforced beyond presentation without deleting records or altering billing.

- Platform overview uses platform_roles, independent of company roles; authorize every server read before privileged aggregates, and access changes use an audited DB function protecting the last admin. Why: platform oversight must not grant tenant impersonation or leak tokens.

- QuickBooks Online: QBO access only via `qbo.server.ts` (encrypted tokens, refresh rotation) behind accounting-gated `qbo.functions.ts`; OAuth/webhook under `/api/public/qbo/*` (single-use state, HMAC); sync starts off, sample ledger rows never sync. Why: no guessed auth, no double counting, tenant isolation server-side.
- Marketing Center: pricing/audience/credit/status rules pure in `marketing.ts`; bulk sends only via `marketing-mail.server.ts` (Resend-compatible, `MARKETING_EMAIL_*` secrets) — never through the transactional app-email service. Credits activate only from the signed Stripe webhook (`kind=marketing_credits`); debit is an optimistic-locked admin update; per-recipient `idempotency_key` is unique. Why: marketing must not harm transactional deliverability, and no double charge/send.
- WishBox: wishes are user-owned (insert trigger fixes identity/status); admin-only fields live in wish_reviews, changed only via super-admin `wishbox_review` RPC, which writes wish_updates as in-app notifications; the shared board exposes only admin-written public text from opted-in ideas via `wishbox_board()`. Why: submitters never see internal notes and other tenants never see confidential details.

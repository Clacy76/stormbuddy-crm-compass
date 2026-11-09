# Renquest admin access & Command Center connector — StormBuddy CRM (2026-11-09)

## URLs
- Login: https://newlook.stormbuddy.co/auth (published), preview: https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app/auth
- Super Admin: /super-admin · Administrator Access: /super-admin/admins (linked from Super Admin header) · Invite accept: /admin-invite/$token
- Hub (authoritative): Renquest parent project 9752d27d-1425-4094-89ee-6e1745639320 — deployed origin NOT yet configured.

## Owner
- ASSIGNED: mrlacystoyotas@gmail.com — super_admin, is_owner=true (verified login). Cannot be demoted/revoked locally or remotely.
- Other platform admin: arturo@stormbuddy.co (super_admin, pre-existing grant, preserved).
- clacy@tothpros.com: no login in this app — nothing granted.

## Local controls (implemented)
List, grant to verified login, change super_admin/partner, revoke, email-bound single-use 7-day invites, cancel invites, audit history. Server-enforced: super-admin only, no self-removal, owner and last super admin protected, typed-email confirmation.

## Connector routes (implemented, all HMAC-signed both directions)
- POST /api/public/renquest/capabilities — handshake; performs hub selfcheck introspection before replying; reports access.ok=true, sso.ok=false.
- POST /api/public/renquest/access — grant/change/revoke. Checks: signature, ±5 min timestamp, single-use nonce (DB), issuer, exact audience (allowlisted own origin), expiry, actor aal2, completed handshake, online `access` introspection with exact match (≤10 s, fail-closed), idempotent by request_id/idempotency_key, audited.
- POST /api/public/renquest/status — signed aggregate counts only (no identities).
- SSO: NOT implemented (sso=false); /renquest-sso does not exist.

## Role mapping (real model, no permissive defaults)
- tenant "all": admin → platform super_admin (never owner); viewer → partner (read-only); manager → rejected.
- tenant <company uuid>: admin → company admin; manager → sales_manager; viewer → rejected.
- Always rejected: owner role, platform owner, company owners, last super admin, unverified target emails, unknown tenants.
- Revoke/change takes effect immediately for privileged actions (roles are re-read server-side per request); existing sign-in sessions are not terminated.

## Audit representation
Remote changes record actor=NULL, actor_source='renquest_hub', remote_actor_id/email/aal from the hub-verified request (aal must be aal2). A DB check forbids NULL actor for local entries, so no local actor is ever fabricated.

## Verification performed (this session)
- Unit/protocol tests src/lib/renquest.test.ts: 22 passed (bad signature, tampered body, expiry, replay, wrong key, wrong audience, expired request, no MFA, wrong tenant, unsupported roles, introspection mismatch/inactive, unsigned/badly signed/401/network-error/key-mismatch hub replies).
- DB fixture scripts/renquest-access-db-test.sql run against the real database with synthetic accounts/company, forced rollback: ALL CHECKS PASSED (grant, idempotent replay, change, company grant/revoke, platform revoke, truthful remote-actor audit, unverified target, no MFA, missing actor, forged local audit, wrong tenant, owner role, owner protection). Post-run check: 0 leftover requests/connections/test company; platform roles unchanged.
- Full suite: 544 passed, 2 failed in src/lib/commercial-terms.test.ts (voice overage pricing: tests expect $0.30/min, unrelated to this work, pre-existing).
- Typecheck clean; latest build log: build OK.
- Not tested: live handshake with the real hub (no secrets/hub origin), last-super-admin path via remote revoke (logic present, not exercised because two real super admins exist).

## Missing setup (blocks remote use)
1. Create connection in Command Center; add secrets RENQUEST_KEY_ID, RENQUEST_KEY_SECRET, RENQUEST_HUB (https). Until then endpoints return 503 not_configured.
2. Publish this app, then run the handshake from the hub. Access requests are refused until a handshake passes.

## Deployment
Not published. No emails, purchases, provider calls or partner grants made.

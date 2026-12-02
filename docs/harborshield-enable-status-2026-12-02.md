# HarborShield connection enablement — December 2, 2026

## Changes and checks

- Owner requested completion of the missing connection/email setup. CRM `HARBORSHIELD_PARTNER_SECRET` saved using the secure secret form. No value, signature or credential-derived output recorded.
- Existing configured destination and selected tenant retained: https://newlook.harborshield360.com and company `2fd64296-23c1-480c-949f-3212decc7955`.
- Read-only counterpart snapshot fcdabf35 inspected: partner verification requires company-bound secret and active `stormbuddy` partner. Current invitation/auth fixes preserve explicit verified-email acceptance, resend/return flow, binding, revocation and deduplication.
- Harmless signed GET `/api/public/renquest/v1/consent` with a made-up customer ID returned HTTP 401 `unknown partner`. No invitation/write endpoint called; no customer data, email or message sent. This rejects before partner-row inspection, so its active status remains unverified.
- Ran existing contract and monitoring tests: 43/43 passed. No application code changed, no new migration, no publishing or remote project mutation. Full suite and real inbox round trip not rerun.

## Exact next setup in HarborShield 360

1. In that project's secure secret form, save `RENQUEST_SECRET_STORMBUDDY` with the same key used in the CRM form. Generate once and copy only between secure forms; never paste in chat. If the key was not retained, coordinate replacement in both secure forms rather than inventing a second unrelated key.
2. Save `RENQUEST_TENANT_STORMBUDDY` as `2fd64296-23c1-480c-949f-3212decc7955` (fixed company identity, not a secret).
3. Verify the existing `integration_partners` entry `stormbuddy` is active. Do not grant roles or bypass MFA.
4. Verify deployed invite/auth return-path changes and canonical redirect allowlist. Publication requires Curtis's separate approval; this request does not silently deploy either project.
5. Use an owner-approved QA mailbox to prove invitation → verification → explicit acceptance → enrollment receipt and correct same-lead readback, resend/revocation/deduplication. Real customers remain off limits until proof and authorization.

## Email distinction and access limits

CRM app-email sender `notify.stormbuddy.co` is active. CRM sends an invitation only after HarborShield accepts the signed invite and returns a trusted URL. HarborShield's default auth sender issues verification emails separately; counterpart evidence says email enabled and auto-confirm disabled. No custom sender domain is necessary for default auth verification. Actual verification inbox delivery remains NOT VERIFIED.

This chat can inspect HarborShield source read-only but cannot save its secrets, read its protected live settings, or publish its code. Complete its setup in [HarborShield 360](/projects/e525c3b1-773f-4a1f-ae4e-6070c024443c).

## A–J Development Report

A. Changes: CRM connection key saved; current enablement evidence recorded; stale expiry/setup documentation corrected.
B. Reused: existing signed Renquest invite/consent endpoints, tenant binding and invitation tests.
C. Database: no changes.
D. Integrations: synthetic signed read only; counterpart rejected unknown partner.
E. Tests: 43 focused tests passed; no real inbox or accepted signed round trip.
F. QC: CRM key SAVED; counterpart connection NEEDS CORRECTION; verification delivery NOT VERIFIED.
G. Known issues: counterpart key/tenant configuration, active partner, deployed auth redirects and delivery unverified.
H. Risks: local key presence alone enables attempting the existing action; remote rejection still fails closed before emailing. No auth or role controls weakened.
I. Release: not published; no release authorization inferred. No owner assignment changed; current owner assignment not re-audited in this turn.
J. Next: counterpart secure setup, then approved synthetic/QA-mailbox proof before real invitations.
## Retest — December 2, 2026, 18:10 UTC

After the owner reported saving both HarborShield entries, the same harmless signed GETs (`/consent` and `/messages`, made-up customer ID) against https://newlook.harborshield360.com still returned HTTP 401 `unknown partner`. CRM side confirmed: portal address set, key present and at least 32 characters without edge whitespace, company ID equals `2fd64296-23c1-480c-949f-3212decc7955`.

Per counterpart source (snapshot f4767ec9, `src/lib/renquest/partner-auth.server.ts`), `unknown partner` is returned before the key is compared: the live site found no key for this company. That means `RENQUEST_TENANT_STORMBUDDY` does not equal the company ID exactly, an entry name is misspelled, or the live site has not picked up the saved entries. Whether the two keys match is therefore still NOT VERIFIED (a mismatch would show as `bad signature`). HarborShield's preview copy requires sign-in and could not be compared. No invitation, email, message, write call, code change or publish.

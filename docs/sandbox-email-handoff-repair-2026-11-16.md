# Sandbox email setup handoff repair — November 16, 2026

Finding: `c31aac39-aa75-5d77-b496-faea90c956fe`

## Root cause

The one-time email return URL contained only `/sandbox/handoff`, so a new tab had no copy of the original signed website handoff. The page also used an unanchored `token=` hash regex, which could capture the value inside `access_token=` and overwrite the real handoff with an authentication token.

## A — Changes

- Added the signed handoff as a separate `handoff` query parameter on the email return URL, allowing a new browser tab to recover it.
- Replaced regex matching with exact query/hash-key parsing. `handoff` and the legacy initial `#token=` value are captured; `access_token`, `refresh_token`, PKCE `code`, and unrelated return parameters are preserved for authentication.
- Removed only handoff credentials from the visible URL after capturing them. Existing session storage remains a same-tab fallback.
- Kept signed-token verification, email binding, five-minute maximum lifetime, partner enablement, tenant isolation, and single-use server redemption unchanged.

## B — Reused components

Reused the existing sandbox handoff route, server functions, signed-token verifier, authentication client, and redemption RPC. No signup flow or alternate sandbox authorization path was introduced.

## C — Database changes

None. No migration, account, role, company, invitation, or sandbox record was created or changed.

## D — Integrations

No new integration. The existing email sign-in redirect now carries the handoff explicitly. No email was requested or sent.

## E — Tests run

- `bunx vitest run src/lib/sandbox-handoff-url.test.ts src/lib/sandbox-handoff.test.ts src/lib/mobile-policy.test.ts`: **21/21 passed**.
- Five new return tests cover complete redirect round-trip, initial hash capture, new-tab PKCE return, implicit `access_token` separation/preservation, and unrelated parameter preservation.
- Existing signature, wrong-secret, expiry, audience, lifetime, configuration, and partner checks remain green.
- `oj typecheck -b --noEmit`: **passed**.
- Preview build at 2026-11-16 20:47:56 UTC: **build OK**.
- Browser fixtures confirmed initial token capture, new-tab email return, implicit-auth token separation, and a signed-in redemption request containing the original fixture handoff. All fixture redemption requests were blocked before reaching the server: **0 real redemptions**.

## Changed files

- `src/routes/sandbox/handoff.tsx`
- `src/lib/sandbox-handoff.functions.ts`
- `src/lib/sandbox-handoff-url.ts` (new)
- `src/lib/sandbox-handoff-url.test.ts` (new)

`src/routes/auth.tsx` was inspected but did not need a change.

## F — QC

**PASS for the implemented URL, storage, and blocked-fixture redemption paths.** This does not claim a real provider email or sandbox redemption was completed.

## G — Known issues / not verified

- A real setup email, provider redirect, first-time account creation, and successful database redemption were not exercised; doing so would require a real expiring handoff and authorized recipient.
- Actual inbox delivery remains dependent on the existing email-provider configuration.
- Published production behavior was not changed or retested.

## H — Breaking risks

Low and limited to sandbox handoff return parsing. The original hash-token entry remains supported, authentication parameters remain intact, and all server-side verification and redemption controls remain enforced.

## I — Release readiness

**Preview-ready; NOT PUBLISHED.** The production finding remains reproducible until this preview change is published.

## J — Next action

After owner approval, publish and run one authorized new-rep handoff using a real recipient and a fresh short-lived token, confirming email return and single-use sandbox entry without exposing the token.

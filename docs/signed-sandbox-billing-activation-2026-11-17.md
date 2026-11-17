# A–J Development Report — Signed sandbox billing activation

**Owner authorization:** Curtis Lacy, November 17, 2026  
**CRM production:** https://newlook.stormbuddy.co  
**Genuine sandbox event:** `evt_1UcpKV2cBvUOSqeyPrc2HACu`

## A. Requested outcome

Load the owner-configured shared secret into the published CRM, reject invalid callers, complete the source website's genuine sandbox Stripe → signed sender → CRM receiver activation, verify one isolated sandbox company and entitlement, prevent duplicate users/tenants, and preserve the single StormBuddy Login. No live charges, communications, mailbox reads, platform-admin grants or Cloudways changes.

## B. Initial diagnosis

The shared secret loaded correctly, but the genuine event's first attempt failed during owner membership creation:

`Only registered sandbox accounts can join a sandbox company`

The failure was safe and retryable. It created one sandbox company but no membership or entitlement. Existing sandbox rules intentionally require a registered sandbox account; billing activation had no StormBuddy-specific registration path. Reusing supplier enrollment provenance would have violated isolation.

## C. Implemented repair

Migration `0118_register_verified_billing_sandbox_owner.sql` and `src/routes/api/public/billing/entitlement.ts` add a service-role-only `register_billing_sandbox_owner` step before owner membership for sandbox events.

The registration requires:

- an actively claimed sandbox billing event;
- a linked sandbox company;
- a confirmed CRM auth email exactly matching the signed event owner;
- `StormBuddy` / `billing_bridge` provenance;
- no conflicting prior sandbox workspace for that login.

Authenticated users cannot execute this privileged function. Existing supplier sandboxes, company isolation and the one-sandbox-per-login guard remain intact.

## D. Receiver evidence

- Secret existence was checked by name only; no value was retrieved, printed or displayed.
- After republication, invalid HMAC returns HTTP **401 `Invalid signature`**, not `bridge_not_configured`.
- A valid genuine source event passed HMAC verification and reached business provisioning.
- After the repair was published, the same event completed on **attempt 2**.

## E. Exact activation result

| Check | Result |
|---|---|
| Billing event | `complete`, attempts 2 |
| Environment / kind | sandbox / activated |
| Company | `Audit Test Roofing — not a customer` |
| Company isolation | `is_sandbox=true` |
| Product | `stormbuddy_cip_monthly`, product area `crm` |
| Entitlement | active, monthly, seat limit 3, period ending 2026-12-06 |
| Owner memberships | exactly 1 |
| Matching confirmed owner login | exactly 1 |
| StormBuddy/billing_bridge registration | exactly 1 |
| Source-company entitlement rows | exactly 1 |
| Source-company tenant count | exactly 1 |

Baseline-to-result aggregate changes were exactly: +1 sandbox company, +1 owner membership, +1 sandbox entitlement and +1 billing event. Auth users stayed **14**, proving the existing account was reused. Platform roles stayed **3**, proving no platform role was granted. The test owner already held a platform role before this event; this activation did not add or change it.

## F. Duplicate and isolation verification

Against the genuine completed event:

- reclaiming the same event returned `duplicate` and the original company;
- a temporary second event for the same external source company reused the original tenant;
- all temporary duplicate-check rows rolled back; zero QA events remained;
- no second user, company, membership or entitlement was created.

The earlier rollback test also confirmed that the new privileged registration cannot be called by an authenticated application user and that unrelated sandbox provenance is rejected.

## G. Login readiness

Production `/auth` remains the single **StormBuddy Login**, with no 1.0/2.0 choices or labels and no open password registration. The activated owner email is confirmed and linked to the sandbox company, so the account is ready for the existing login flow. No actual Google/password sign-in was attempted and no credentials were accessed.

## H. Automated and release checks

- Focused billing/access checks: **51 passed**.
- Full suite after the repair: **838/838 tests passed across 110 files**.
- Typecheck passed; latest preview builds report `build OK`.
- Repair commit: `dc66dfe`.
- Production repair publish completed before the successful retry.
- Invalid-signature production check after repair: HTTP 401.
- No remaining secure owner setup action is required for the bridge secret.

## I. Remaining boundary

The latest inspected source snapshot still has `paymentRules.crmActivationConnected=false`. The separate source project task may now use this passing sandbox evidence for its explicitly authorized live-gate release. This CRM report does not claim that source live gate is enabled. Live CRM entitlements remain **0**; the verified entitlement is sandbox-only. No live charge was initiated.

## J. Restrictions preserved

No real customer communications, mailbox reads, live charges, existing-user role changes, duplicate account/tenant creation or Cloudways changes occurred. The only access mutation was the expected new sandbox owner membership and sandbox entitlement for the genuine paid test event.

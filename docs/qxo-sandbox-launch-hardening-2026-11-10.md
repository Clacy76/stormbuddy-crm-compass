# QXO Partner Sandbox Launch Hardening — November 10, 2026

## A — Changes
- Personal single-use invites are locked to the invited email unless a platform admin explicitly allows forwarding. Wrong-email redemption is rejected in the database.
- Personal invites have a 1–90 day expiry and an admin Revoke action while unused.
- Reusable partner team codes now expose expiry and workspace-limit controls alongside generate/rotate/disable/revoke. Each colleague receives a separate sandbox company and an owner role only in that company.
- Fixed a dashboard crash for leads with a missing/blank rep; they now group as Unassigned.

## B — Reused
Existing email authentication, company membership/RLS, sandbox seed/reset, guided tour, Stormy cap, scripted phone scenarios, simulated QXO catalog/orders, partner PDF generator, and platform-admin authorization were retained.

## C — Database
Migration `0073_harden_partner_sandbox_invites` added forwarding consent metadata, email enforcement, platform-admin exclusion for personal invites, and expiry-aware team-code configuration. No production customer rows were edited. Only the four explicitly created QA companies and their associated test fixtures were deleted.

## D — Integrations and charges
No Twilio, supplier, SMS, payment, or other live provider action occurred. Jackie remained a browser script and QXO returned a DEMO identifier marked simulated/not sent. Email signup itself was verified through the normal confirmation-required response; confirmed temporary QA users were then created through authorized admin test access for the browser walkthrough.

## E — Executed tests
- 23/23 focused Vitest checks passed: invite forwarding/email rules, Stormy cap/demo rules, phone scenarios, QXO rules, and missing-rep regression.
- Browser: two distinct QXO users redeemed the same team code into different companies, each with 10 seeded leads and owner membership only in its own company.
- Browser: a wrong-email user was rejected from a personal invite; the correct recipient redeemed it.
- Browser: team-code workspace cap, disabled code, expired code, and revoked code all rejected redemption.
- Browser: unauthorized non-sandbox user could not open the phone demo, read QXO records, or read sandbox membership.
- Browser: second QXO user could not read, insert into, or reset the first user's company.
- Browser: nine major pages opened; inbound created a simulated lead; outbound created a simulated unconfirmed appointment; QXO returned a DEMO order marked simulated/not sent; Stormy answered the read-only task query.
- Browser: reset removed the first user's demo lead/appointment/order while preserving the second user's marker lead. Fresh sign-in afterward passed for both QXO users with no page errors.

## F — Quality control
Latest build log: build OK. The generated three-page onboarding PDF was rendered and visually inspected page by page; no clipping, overflow, blank pages, or ordering problems were found. Final QXO settings read back as active, 25-workspace limit, expiry 2026-12-10 23:59:59 UTC, zero redemptions, code present.

## G — Limits
Verification ran against the preview at localhost with the shared backend. The new UI/code fixes were not published. The public onboarding address is `https://newlook.stormbuddy.co/qxo-demo`; publishing is still required before calling the hardened preview version publicly deployed. Each colleague gets a separate training company, not a shared partner workspace.

## H — Risks and cleanup
The four QA logins and four QA companies were deleted; remaining QA-company count is zero. Unknown earlier fixtures were not touched. Curtis and Arturo access was not changed. Revoking a reusable code also suspends workspaces created from that code; rotating/disabling only affects future redemptions.

## I — Launch state
Nathan Heinz: access code ASSIGNED through the final QXO organization packet; individual login and company remain PENDING until he redeems it. Colleagues may use the same organization code within its expiry/limit and receive separate companies. The full reusable code is stored only as a hash and is available in the generated packet; platform admins can rotate it later from `/super-admin/sandbox`.

## J — Next action
Share `QXO_Partner_Sandbox_Onboarding.pdf` privately with Nathan. Do not publish automatically; owner may publish the verified changes when ready for the public QXO launch.

# Access flow sweep — November 14, 2026

## Rule
An authorized person must be able to use their own email/password or verified invitation without any QXO, SRS, or ABC dependency. Creating an account alone grants no CRM company or platform role. Supplier training remains isolated, and every other provisioning path requires its own verified authorization.

## A. Changes made
- Repaired the supplier-code dead end with a separate `/sandbox/redeem` flow. SRS/ABC codes are validated before email setup and again by the authenticated database function at redemption. Existing users can use password entry; new users verify their exact eligible email. Raw codes stay in same-origin session storage, not URLs.
- Repointed QXO's SRS/ABC link, sandbox admin instructions, and generated partner packet to that flow.
- Added signed website-handoff email setup for an unexpired, email-bound HMAC token; normal password entry remains available. The five-minute handoff is still revalidated at redemption.
- Extended authorized invitation setup to homeowner and project-room invitations and added optional first-time password creation after acceptance.
- Added native return support for team/admin/project invitations and both sandbox flows.

## B. Reused components and authorization
- Reused Cloud Auth, `requestAuthorizedInviteLink` semantics, existing invitation acceptance functions, `InvitedPasswordSetup`, `accept_sandbox_invite`, signed handoff verification, and semantic UI components.
- Files changed in this sweep: `src/lib/auth-invites.functions.ts`, `src/lib/auth-entry.ts`, `src/lib/sandbox-enrollment.functions.ts`, `src/lib/sandbox-handoff.functions.ts`, `src/lib/sandbox-rules.ts`, `src/lib/mobile-policy.ts`, `src/lib/partner-packet.ts`, `src/routes/join.$token.tsx`, `src/routes/qxo-demo.tsx`, `src/routes/sandbox/redeem.tsx`, `src/routes/sandbox/handoff.tsx`, `src/routes/_authenticated/super-admin_.sandbox.tsx`, and focused tests.

## C. Database and Will's actual status
- No migration or schema/RLS change was made in this sweep.
- Curtis explicitly confirmed Will's correct login is `whoward@tothpros.com`. The existing verified account last signed in successfully at `2026-11-14 19:48:55.995438+00`.
- Will is **ASSIGNED `super_admin`**, granted through the owner workflow at `2026-11-14 19:51:53.095426+00` and read back from `platform_roles`.
- The unused `whoward@tothshield.com` invitation was revoked through the audited owner RPC at `2026-11-14 19:52:35.441094+00`. No role was copied from a display name or similar domain. Arturo remains pending under his separate exact invitation.
- No settled customer, billing, supplier, or historical transaction records were changed.

## D. Every access surface audited

| Surface | Result after sweep |
|---|---|
| `/auth` password and existing-account email link | Follows: password cannot create an account; ordinary email link uses `shouldCreateUser:false`; no supplier requirement. Live password/forgot-password forms verified. |
| `/reset-password` | Follows: public recovery destination, no account creation or supplier dependency. |
| `/team-invite/$token` and `/admin-invite/$token` | Follows: exact verified email, expiring single-use invitation, authorized acceptance, optional first-time password. |
| `/join/$token` homeowner and room modes | Fixed: authorized new-account email setup now validates the exact pending token/email; misleading arbitrary-create wording removed; password setup offered after acceptance. |
| `CompanyProvider` onboarding and access-request queue | Follows: generic `accept_invite` only; new company access needs approval, invite, or verified billing; no supplier-prefix branch. |
| Super-admin existing grant/invite/revoke | Follows: owner/super-admin authorization and verified target email required; Will assigned through this path. |
| `/qxo-demo` | Follows: approved exact corporate domain provisions only an isolated sandbox; SRS/ABC link now goes to separate code entry. |
| `/sandbox/redeem` | Fixed: supplier codes have their own verified onboarding and cannot grant normal CRM/platform roles. Invalid-code browser rejection passed. |
| `/sandbox/handoff` | Fixed: existing password entry and signed email-bound setup are available; signed token still expires and is single-use. |
| Native deep links | Fixed: all current invitation/sandbox returns allowed only on the production origin; privileged API/arbitrary paths remain blocked. Physical-device return not tested. |
| `/crew/$token` and `/sign/$token` | Follows: separate expiring token-only external workflows; they do not create CRM accounts or require suppliers. |
| New-user database trigger | Follows: creates only a profile, never a company membership or platform role. |
| `accept_invite`, `accept_platform_invite`, homeowner/room accept functions | Follows: authenticated verified-email checks, pending/expiry/revocation checks, tenant-scoped grants. |
| QXO/sandbox database provisioning | Follows: isolated sandbox rows only; existing real-company/platform accounts are blocked where required. |
| Billing bridge | Follows: HMAC-signed entitlement events only; BuddyScope products never create CRM access. No supplier login dependency. |
| Renquest remote access | Follows: signed request, hub introspection, exact verified target, remote MFA evidence and audit; no first-signup or supplier grant. |
| Other background jobs | No additional account/company/platform provisioning callers were found in the source sweep. |

## E. Tests actually run
- `86/86` focused tests passed across auth entry, CRM access, platform admin, team invites, sandbox handoff/rules, QXO enrollment, native policy, and billing bridge.
- Preview build entries remained `build OK` through the changes.
- Browser passed: mobile invalid supplier-code rejection with no email/success state; existing-password code handoff; QXO-to-SRS/ABC route; fake project-room rejection; homeowner authorized entry; no page errors.
- Live `https://newlook.stormbuddy.co/auth` showed email/password sign-in and the forgot-password form with no supplier names or requirement.
- Auth log/read-back evidence confirmed Will's recovery, successful sign-in, assigned role, and wrong-email invite revocation.

## F. QC status
- **PASS (preview):** all repaired sweep flows, focused tests, build, invalid/authorization-negative browser paths, and mobile layout.
- **PASS (live main login and Will's access):** password/recovery forms exist; Will's verified account and super-admin role are assigned.
- **NOT VERIFIED:** real new sandbox/homeowner account creation and inbox acceptance, physical native-device returns, and a new valid supplier-code redemption. No test emails, accounts, orders, or workspaces were created for these checks.

## G. Remaining limitations
- These additional sweep repairs are preview-only until separately approved for publish. The earlier main password/recovery release is already confirmed on the normal site.
- Actual inbox delivery remains external and must be checked per recipient; no delivery claim is inferred from a form or accepted provider response.

## H. Breaking risks
- Supplier codes intentionally no longer enter through generic CRM onboarding. Admin instructions and packets now use `/sandbox/redeem`.
- Installed native apps need the published association/hosted update before the new return paths can be exercised on devices.

## I. Release readiness
- Will's immediate issue needs no further release: his role is in the shared live backend and the normal site's password/recovery UI was verified.
- New supplier/homeowner/native sweep code is not published; no silent publishing occurred.

## J. Next action
- Will should use `whoward@tothpros.com` with his password or **Forgot password?**, then open Super Admin.
- If Curtis wants the additional sandbox/homeowner/native repairs on the public site, publish them after explicit release approval.

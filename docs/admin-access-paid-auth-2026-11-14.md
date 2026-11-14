# Administrator invitations and paid-access authentication — Development Report

Date: 2026-11-14  
Release state: database invitation is live; UI/server code is preview only and not published.

## A — Changes
- Checked for an existing verified `arturo@topshield.com` account before granting anything; none existed.
- Used the existing owner-only Administrator Access workflow to create an audited, email-bound, single-use platform super-admin invitation. The latest pending invitation expires November 21, 2026 at 19:26:50 UTC; creating a replacement revoked the earlier pending invitation.
- Arturo is **PENDING, not ASSIGNED**: no account or platform role exists until his verified matching email accepts the invitation.
- Will Howard is also **PENDING, not ASSIGNED**: no existing `whoward@tothshield.com` login was found. Created an audited, email-bound, single-use platform super-admin invitation expiring November 21, 2026 at 19:29:55 UTC. The owner-supplied `tothshield.com` spelling was used exactly, not Arturo's separate `topshield.com` domain.
- Main sign-in now blocks arbitrary new-account creation with `shouldCreateUser: false`.
- Restored existing-account password recovery and password setup without restoring password sign-in.
- Added a server-verified onboarding path for valid team/platform invitations so authorized new users can still create the account needed to accept. QXO keeps its separate approved-domain enrollment.

## B — Reused components and safeguards
- Reused `create_platform_invite`, `accept_platform_invite`, the platform audit trail, the Administrator Access screen, Cloud Auth email links/recovery, team invitation status rules, and existing auth screens.
- Platform invitations remain token-hashed, expiring, single-use, and verified-email-bound. Company roles remain separate from platform roles.
- Invitation email links use the current request origin, not a caller-provided external return URL.
- Privileged database reads use the server admin client only after the request reaches the server handler; actual Auth sign-in uses a separate publishable client with the opaque-key header shim.

## C — Database changes
- Data only: new rows in `platform_admin_invites` and `platform_admin_audit` through the existing authorized RPC. Replacement revoked the previous pending Arturo invitation.
- No migration, schema, RLS, role-policy, membership, customer, or billing change.
- No `platform_roles` row for Arturo or Will as of final verification.

## D — Integrations
- Cloud Auth existing-user email links and password recovery.
- Existing QXO approved-domain onboarding remains separate.
- No email was sent, no provider setting was changed, and no external project was modified.

## E — Tests and checks actually run
- `bunx vitest run src/lib/auth-entry.test.ts src/lib/team-invites.test.ts src/lib/qxo-enrollment.test.ts src/lib/mobile-policy.test.ts`: 4 files, 27 tests passed.
- Preview build log: `build OK`.
- Real Administrator Access browser workflow created Arturo's super-admin invitation and displayed the one-time link; no email was sent.
- Database read-back confirmed the latest invitation is pending, `super_admin`, unaccepted, unrevoked, and expires at the timestamp above. Audit read-back confirmed `invite:create` with `days: 7`.
- Browser with Auth requests intercepted confirmed main sign-in sends `create_user: false` and existing-account recovery shows its confirmation. No actual email left the test environment.
- Browser confirmed the recovery-only password setup form appears; no real password was changed.
- A fake team invitation was rejected without an Auth email.
- Arturo's and Will's real invitation tokens with a deliberately mismatched reserved test email were rejected; no sign-in success, account, or role grant occurred.
- Database read-back confirmed Will's pending `super_admin` invitation and `invite:create` audit at November 14, 2026 19:29:55 UTC.

## F — QC
PASS for audited pending-invite creation, wrong-email rejection, existing-only main sign-in, and mocked recovery UI.  
NOT VERIFIED: Arturo's real inbox/account creation/acceptance, a valid new team-invite account acceptance, actual password-update submission, and physical-device authentication.

## G — Known issues and blockers
- Arturo must open the supplied invitation and use exactly `arturo@topshield.com`; Will must use exactly `whoward@tothshield.com`. Both remain pending until their own verified-email acceptance.
- Actual email delivery still depends on working auth-email delivery; no real inbox test was performed.

## H — Breaking risks
- Arbitrary visitors can no longer create accounts from the main sign-in page. This is intentional.
- Authorized new users must enter through their valid team/platform invitation or approved partner enrollment.
- Existing users can set/reset a password, but the main page still does not offer password sign-in.

## I — Release readiness
- Arturo's invitation and audit rows are in the shared live database.
- The new authentication UI/server behavior is preview only; nothing was published or deployed.
- Owner review and an authorized release are required before the new signup/recovery behavior appears in production.

## J — Next action
- Give Arturo and Will their separate direct invitation links supplied in chat and have each accept with his exact verified email.
- After any owner-approved release, test one authorized real recipient's inbox and acceptance; do not treat this pending invitation as completed administrator access.

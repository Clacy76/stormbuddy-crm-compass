# CRM password access and named partner onboarding — November 14, 2026

## A. Changes
- Made email-and-password the primary `/auth` entry for existing authorized CRM users. Existing-account one-time email links and password recovery remain available; Google and Lovable sign-in choices were not added.
- Added first-time password setup after verified team/platform invitation acceptance. New passwords are chosen by the invited user; no shared or hardcoded password exists.
- Removed supplier-prefix routing from generic CRM company onboarding. Company invitations always use `accept_invite`; supplier sandbox invitations remain in their separate sandbox flows.
- Reset the auth form correctly when its invitation destination changes.

## B. Reused components
- Reused Cloud Auth, the managed authenticated route gate, existing platform/team invitation RPCs, semantic Button/Input/Label components, and existing Modern/Workbench styling.
- Added one shared `InvitedPasswordSetup` component for team and platform invitations.
- Files: `src/routes/auth.tsx`, `src/routes/reset-password.tsx` (unchanged recovery destination), `src/routes/_authenticated/admin-invite.$token.tsx`, `src/routes/team-invite.$token.tsx`, `src/components/app/InvitedPasswordSetup.tsx`, `src/lib/company.tsx`, `src/lib/auth-entry.ts`, `src/lib/crm-access.ts`, and focused tests.

## C. Database and owner access
- No schema migration and no role-policy change.
- Cloud email/password authentication was already enabled and was confirmed enabled.
- Arturo: **PENDING, not ASSIGNED**. No `arturo@topshield.com` auth account or platform role exists as of final read-back. Fresh audited `super_admin` invitation expires `2026-11-21 19:39:50.720462+00`; previous pending invitation was revoked.
- Will: **PENDING, not ASSIGNED**. No `whoward@tothshield.com` auth account or platform role exists as of final read-back. Fresh audited `super_admin` invitation expires `2026-11-21 19:44:33.592207+00`; previous pending invitations were revoked. A duplicated-link handoff issue was caught before sharing, and Will's replacement token fingerprint was read back against his exact pending invite; Arturo and Will now have distinct links.
- Acceptance requires the exact verified email. No company membership, cross-tenant impersonation, supplier permission, paid seat, order, or customer grant was created. Existing legitimate administrator grants were preserved.

## D. Integrations
- CRM sign-in has no QXO, SRS, or ABC dependency. Their enrollment, OAuth, credentials, and sandbox functions were not changed.
- No email was sent. The previously documented `notify.stormbuddy.co` sender-domain/DNS delivery blocker remains outside this code change.

## E. Tests actually run
- `40/40` focused tests passed across `auth-entry`, `crm-access`, `platform-admin`, `team-invites`, `sandbox-handoff`, and `qxo-enrollment`.
- Preview build log: `build OK` at `2026-11-14T19:38:55Z`.
- Browser checks passed on localhost: password endpoint receives normalized email/password; mocked invalid-password error renders; recovery succeeds with the email request intercepted; fake platform invite rejected without an OTP request; authenticated fake acceptance grants nothing and does not expose password setup; real admin page shows both exact invitations pending; no browser page errors.
- Mobile Workbench/dark password entry was visible with no horizontal overflow. Screenshots inspected for password entry, recovery, invite rejection, administrator pending states, and mobile sign-in.
- Both final production link token fingerprints were checked against distinct, pending, exact-email `super_admin` invitation rows. No production link was shared before the duplicate-link issue was corrected.

## F. QC status
- **PASS (preview):** supplier-independent CRM entry, password form, recovery UI, invitation validation, authenticated admin read-back, focused tests, and build.
- **NOT VERIFIED:** either partner's real inbox, real first-time password save, real password sign-in, or accepted role. Those require the named partner to complete their own verified onboarding; no test password or account was created for them.

## G. Known issues / blockers
- Both partners remain pending until they accept. Invitation creation is not role assignment.
- Transactional invitation email delivery still depends on the sender-domain repair; direct single-use links are the no-email fallback.
- Platform access does not grant blanket tenant CRM data access. Separate company membership remains required for company records.

## H. Breaking risks
- Generic company onboarding no longer redeems supplier sandbox codes. Those codes must use the existing separate supplier sandbox flow. Unknown codes fail through the normal authorized invitation RPC.
- Existing-account email-link entry remains available, so this is additive for current users except the intentional removal of supplier-prefix routing from generic onboarding.

## I. Release readiness
- Curtis explicitly approved **Publish now** after being told the normal website required publication.
- Required release check: completed basic security checks reported `No security issues found`; this was not deep code analysis. The preceding scanner results were stale and had no listed findings, so a fresh basic scan was run before publishing.
- Publishing was scheduled for `https://newlook.stormbuddy.co`. The single post-publish normal-site check still rendered the previous email-only auth screen; deployment completion and the production password flow are **NOT CONFIRMED**. No polling loop was run.

## J. Next action
- Wait for the scheduled deployment; the last normal-site check still showed the old auth screen. Curtis receives the two distinct direct links in chat, with the release limitation stated.
- After the password screen is serving, each partner opens their own link, uses the exact invited email, verifies the one-time email, accepts, creates a private password, and opens Super Admin. Later sign-ins use that email and password.

# Sidebar readability and email-only authentication — Development Report

Date: 2026-11-14  
Release state: preview only; not published or deployed.

## A — Changes
- Strengthened every left-sidebar collapsible section label, including Communications and Jobs & Operations, with full-opacity semantic text/icons, bold weight, a subtle background, and a border that follows light/dark theme tokens.
- Replaced the main password/Google/Lovable sign-in screen with Supabase secure one-time email-link sign-in.
- Replaced the legacy password-reset form with a route to secure email sign-in.
- Updated team-invitation, sandbox-handoff, native sign-in-return, and partner-onboarding instructions to match email-link entry.
- Preserved same-origin invitation redirect validation and allowed the existing native shell to retain same-origin PKCE `code` returns.

## B — Reused components and safeguards
- Reused the existing Cloud Auth/Supabase browser client, TanStack routes, Button/Input/Label components, sidebar primitives, and semantic theme variables.
- Reused the existing QXO one-time-link pattern and existing company invitation/approval gates.
- No provider credentials, account roles, tenant policies, or authorization rules were changed. Backend providers were not silently disabled; their entry buttons were removed from this CRM.

## C — Database changes
None. No migration, customer record, membership, role, or company change.

## D — Integrations
- Cloud Auth email-link entry is the only authentication choice exposed by this CRM's inspected screens.
- Google and Lovable generated integration code remains unused and unchanged.
- No external Renquest, Buddy Scope, HarborShield, supplier, or marketing-site project was modified.

## E — Tests and checks actually run
- `bunx vitest run src/lib/auth-entry.test.ts src/lib/mobile-policy.test.ts`: 2 files, 10 tests passed.
- Focused source audit found no password input, `signInWithPassword`, `resetPasswordForEmail`, Google button, or Lovable button in application routes/components/lib. The generated unused Lovable integration module remains.
- Preview build log: `build OK`.
- Browser: main auth, legacy reset route, signed-out team invitation, and QXO partner entry checked at 1280×1800.
- Browser: mocked exactly one OTP request for `qa-no-send@example.com`; verified `create_user: true`, invitation return URL behavior through unit tests, and the Check your email confirmation. The request was intercepted, so no email was sent.
- Browser: Communications and Jobs & Operations computed opacity `1`, font weight `700`; Modern/light and Workbench/dark screenshots checked at the user's 998×675 viewport.
- No browser page errors in the completed run. React reported an SSR input `style` hydration warning; it did not block the tested flow.

## F — QC
PASS for the requested preview UI and mocked email-link submission.  
NOT VERIFIED: real inbox delivery/link opening, physical iOS/Android universal-link return, and authentication screens in separate projects.

## G — Known issues and external blockers
- The previously documented `notify.stormbuddy.co` sender-domain/DNS problem can still prevent actual email delivery. This UI change does not repair that external blocker.
- Other company systems require separate inspection and authorized changes before claiming they are Google/password/Lovable-free.

## H — Breaking risks
- Existing users must now use their account/invitation email link; visible password sign-in and account-recovery forms are intentionally removed.
- New accounts still receive no company access without an invitation or approval.
- Native email-link return code is preserved and unit-tested, but physical app-link configuration and behavior remain unverified.

## I — Release readiness
Preview is ready for Curtis/Arturo to review. Nothing was published, deployed, emailed, ordered, or charged. The live production UI remains unchanged until an owner-authorized release.

## J — Next action
Review `/auth` and the left sidebar in preview. If the same removal is required in standalone Buddy Scope or other Renquest systems, inspect and change those projects separately; repair sender DNS before relying on real email delivery.

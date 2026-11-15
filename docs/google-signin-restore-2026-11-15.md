# Google sign-in restoration — Development Report

Date: 2026-11-15  
Release state: preview only; not published.

## A — Changes
- Restored **Sign in with Google** on the main StormBuddy login at Curtis's explicit request, reversing the earlier button restriction.
- Kept email/password, forgot-password, secure email links, invitation setup, tenant authorization, and supplier independence intact.
- Google returns to the public `/auth` page with a sanitized same-origin destination; administrator and team invitation destinations are preserved rather than sent directly through a protected OAuth callback.
- Updated login copy to state that authentication alone does not grant company or administrator access.

## B — Reused components and safeguards
- Used the generated `src/integrations/lovable` managed OAuth client, existing Cloud Auth session handling, existing role/membership routing, Button styling, and exact Google logo/brand themes.
- No Google credentials or provider restrictions were changed. No role is inferred from a Google email, and no supplier account is required.

## C — Database changes
- None. Existing profiles, platform roles, company memberships, invitations, and RLS remain unchanged.

## D — Integrations
- Ran managed social-auth setup for Google; the tool reported Google **was already enabled**.
- `@lovable.dev/cloud-auth-js` and the generated integration are present. No custom OAuth client, secret, or third-party provider was added.

## E — Tests and checks actually run
- `bunx vitest run src/lib/auth-entry.test.ts src/lib/platform-admin.test.ts`: **18/18 passed**, including safe Google public return URLs, invitation preservation, and rejection of external destinations.
- `oj typecheck -b --noEmit`: passed.
- Preview build: **build OK**.
- Browser verified the exact four-path Google logo, 18px size, light theme `#FFFFFF` / `#1F1F1F` / `#747775`, and settled dark theme `#131314` / `#E3E3E3` / `#8E918F`; fixed a Workbench theme override before rechecking.
- Clicking the button opened the real managed `/~oauth/initiate?provider=google` handoff with the invitation return encoded. No page errors occurred.
- No Google credentials were entered and no account was created, accepted, or signed in during testing.

## F — QC
**PASS** for button visibility/branding, safe redirect construction, managed OAuth initiation, existing auth rules, TypeScript, and preview build.  
**NOT VERIFIED:** completing Google account selection/authentication, returning with a real Google session, or accepting Curtis's invitation through a real Google account.

## G — Known issues and blockers
- The new button is preview-only until Curtis approves publication.
- Curtis's `clacy@tothpros.com` platform role remains PENDING until the valid invitation is accepted after verified sign-in; Google alone does not assign the role.
- The invitation-email sender domain still needs DNS repair if the email-link alternative is used.

## H — Breaking risks
- Google authentication can establish a basic login, but company/platform access still requires the existing invitation or approval workflow.
- OAuth must continue returning to public `/auth`; changing it to a protected dashboard or invitation URL can break session hydration.

## I — Release readiness
- Tested preview is ready for owner review. Nothing was published or deployed, and no emails, charges, orders, or external accounts were created.

## J — Next action
- Publish only with Curtis's approval, then test one authorized Google account through sign-in and invitation acceptance on `newlook.stormbuddy.co`.

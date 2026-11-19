# Arturo email setup investigation — November 19, 2026

Read-only investigation of Arturo Magaña's personal mailbox connection. No mailbox content was read, no credential/token value was displayed, no identity/role/membership/grant changed, no mailbox disconnected or deleted, no email sent, no consent completed, nothing published.

## Evidence

**Connector clients (verified now, not assumed).**
- Gmail: workspace client `auc_01m7jfhfbwf1r9a6annayahchg`, linked to this project, offline access on, Google client `372332830839-9i1ej46c25g4gr79pmb1m6dd2a5t05et.apps.googleusercontent.com` (Storm Buddy's own BYOK client, not a Lovable-managed client).
- Outlook: workspace client `auc_01m7rty4a2ezsv7tahchmfqc8a`, linked, offline access on, Entra client `f07ad1a6-09dd-4d2e-9b0b-e20791eac43a`, tenant `common`.
- Both project client keys and the connection-encryption secret are present (names only checked).
- Signed-in preview launch (popup closed before sign-in): Gmail → `accounts.google.com`, that exact client, redirect `https://connector-gateway.lovable.dev/api/v1/app-users/oauth2/callback`, scopes `gmail.readonly gmail.send`, offline. Outlook → `login.microsoftonline.com`, client `f07ad1a6…`, same gateway redirect, `select_account`, scopes openid/profile/email/offline_access/User.Read/Mail.Read/Mail.Send.
- Live Email page code includes the same frame-safe popup launcher and guidance as preview (live bundle inspected); no mail code changed since commit `e38d28a` before this task.

**Arturo-related CRM logins (no changes made).**
| Login | Company / role | Last sign-in |
|---|---|---|
| arturo@stormbuddy.co | Top Of The House Professionals, owner; platform super_admin | 2026-11-03 |
| turomags@gmail.com | Arturo Roofing, owner | 2026-11-18 23:53 |
| turomags@yahoo.com | NBR, owner | 2026-11-19 14:14 |
| arturo@tothshield.com | no company membership | 2026-11-14 |

`arturo@topshield.com` (in saved notes) has no CRM login. Which login is "Arturo's real CRM account" is not decided here.

**Saved mailbox connections.** Only Curtis's login has any (Gmail `mrlacystoyotas@gmail.com`, Outlook profile `curtismlacy@yahoo.com`). No Arturo login has a Gmail or Outlook connection. Connection-service request log shows only Curtis's profile checks on Nov 19 03:01–03:14.

**What Arturo's attempts did (live, last 7 days).** Every live Email-page click from the Safari desktop (1470 px) browser is the first card's button — **Connect Gmail** (DOM path matches the preview Gmail button; Outlook is the second card). Nobody in that browser clicked Connect Outlook. Sessions align with sign-ins of turomags@gmail.com (Nov 18 23:53) and turomags@yahoo.com (Nov 19 14:14). Live server log, Nov 19: `startMailConnect` succeeded at 14:15:22 and 14:15:48 UTC, but **no `/api/oauth/mail/return` request and no `completeMailConnect`** followed. The authorization stopped at Google before Google returned to the app — consistent with Google's own "Access blocked / has not completed verification" page, which does not redirect back. Session-to-person matching is inferred from timing; replays were unavailable and the exact Google account Arturo picked is not visible to the app.

**Why Google names lovable.dev.** Google shows the redirect host when an app's branding is not verified. The redirect is the gateway callback on lovable.dev, but the client is Storm Buddy's own Google project `372332830839`. Adding Arturo as a test user to any Lovable project would not help; the Google account he chooses must be allowed by project `372332830839` (Testing test user, or Production audience). Curtis's account working after he was added there is consistent with this. Google audience/test-user settings are not readable with connector tools and are **not verified** here.

**Mail hosting (public DNS only).**
- `tothshield.com`: Microsoft 365 sold through GoDaddy (tenant record `NETORGFT18291514.onmicrosoft.com`, `autodiscover.outlook.com`, GoDaddy SPF), Proofpoint mail filtering in front, Microsoft realm "Federated" (GoDaddy sign-in page). This is Microsoft-hosted and is eligible for **Connect Outlook**, not Gmail and not one.com. Whether `arturo@tothshield.com` is a licensed mailbox is not verified; GoDaddy tenants may require administrator approval for the app.
- `turomags@yahoo.com`: Yahoo Mail cannot connect through Gmail or Outlook.
- `topshield.com`: Google Workspace MX, but no Arturo login uses it; ownership not assumed.

## App defect fixed (preview only)

The Outlook card said GoDaddy-hosted addresses "can't connect", which would wrongly steer a GoDaddy Microsoft 365 mailbox such as tothshield.com away from the correct button. Copy now says Microsoft 365 bought through GoDaddy works with Connect Outlook, while one.com, cPanel, Yahoo and GoDaddy Workspace Email cannot. The Gmail card points Microsoft 365 business addresses to Connect Outlook. Google help and the "window closed" message explain that "lovable.dev" is only the callback host and that test users belong in Storm Buddy's own Google project. No OAuth client, scope, callback, storage or permission changed.

Files: `src/components/app/PersonalMail.tsx`, `src/lib/mail-format.ts`, this report, `roadmap.md`.

## Checks
- Focused mail tests 20/20 passed; full suite and build results recorded in the commit turn.
- Signed-in preview: both buttons launch the verified clients; popups closed before sign-in.

## Missing evidence
The exact Google or Microsoft account Arturo selects and the exact provider screen he sees. Not reproducible without his account; no consent was attempted.

## One next action
Arturo, signed in to the CRM login he will use day to day, opens **Email → Connect Outlook** (not Gmail) and signs in as `arturo@tothshield.com`. If Microsoft/GoDaddy shows "Need admin approval" or any error, send a screenshot of that page with the address bar visible.

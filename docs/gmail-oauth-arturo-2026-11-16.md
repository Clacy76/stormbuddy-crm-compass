# Arturo Gmail OAuth diagnosis and application repair — November 16, 2026

## A. Result

Arturo's reported **“Access unavailable / developer has not completed Google verification”** wording is characteristic of Google's **External app in Testing / approved-tester restriction** (`access_denied` family). It is not evidence of a StormBuddy password problem or a callback mismatch, and it is not the separate **“Google hasn't verified this app”** warning.

The connector cannot inspect the Google Cloud project's actual Audience/Publishing status. Therefore the current console status is **not directly verified here**, and no claim is made that the app is definitely in Testing solely from connector metadata. The Google Cloud project owner must inspect the console using the exact client below.

## B. Current connector and OAuth client

- App User Connector: `google_mail`, enabled and linked to this project.
- Workspace client label: **Gmail client**.
- Offline access: **enabled**.
- Client updated: **2026-11-16T15:27:56Z**.
- Google OAuth client ID: `372332830839-9i1ej46c25g4gr79pmb1m6dd2a5t05et.apps.googleusercontent.com`.
- Google Cloud project number represented by that client ID: `372332830839`.
- The Google Cloud project ID, owner email/account, User type, Publishing status, approved-test-user list, and verification submission status are **not exposed by the connector**. The exact owner identity therefore cannot be established without the Google Cloud owner opening the console.

The required server-side connector key and encrypted connection-storage secret are both configured. No secret value was read or displayed.

## C. Live authorization parameters verified

A real OAuth start was opened and stopped before Google sign-in/consent. The generated Google URL contained:

- `client_id`: the exact client above.
- `redirect_uri`: `https://connector-gateway.lovable.dev/api/v1/app-users/oauth2/callback`.
- `response_type`: `code`.
- `access_type`: `offline`.
- `prompt`: `select_account consent`.
- Scopes:
  - `https://www.googleapis.com/auth/userinfo.email`
  - `https://www.googleapis.com/auth/userinfo.profile`
  - `https://www.googleapis.com/auth/gmail.readonly`
  - `https://www.googleapis.com/auth/gmail.send`

There is no broad `https://mail.google.com/` full-mailbox scope. No scope was weakened or replaced. The app's own `/api/oauth/mail/return` endpoint is the post-gateway app landing page; it is not and must not replace Google's registered gateway callback.

## D. Application defects repaired

- `src/routes/api/oauth/mail/return.ts`: relays only a bounded provider error code to the opener. Failure responses do not relay authorization codes, state, descriptions, or credentials.
- `src/components/app/PersonalMail.tsx`: preserves the provider error instead of replacing every failure with “not completed”; shows a persistent, useful error plus a toast; separates approved-tester denial, unverified-app verification, invalid scopes, and callback mismatch; provides collapsed Google owner setup instructions and the official Audience link.
- `src/lib/mail-format.ts`: adds safe OAuth error classification and the single canonical Google callback constant. Raw gateway/provider responses are not echoed into the UI.
- `src/lib/mail.functions.ts`: profile verification now declares the required scopes and fails honestly. A failed Gmail/Outlook profile lookup no longer saves the key and reports success.
- `src/lib/mail.functions.ts`: disconnect no longer deletes local state after a failed provider disconnect; it leaves the saved connection unchanged and asks the user to retry.

## E. Exact Google Cloud owner action

1. The person who owns the Google Cloud OAuth client must open **Google Auth Platform → Audience**: https://console.cloud.google.com/auth/audience
2. Select the project containing client `372332830839-9i1ej46c25g4gr79pmb1m6dd2a5t05et.apps.googleusercontent.com`.
3. If **User type: External** and **Publishing status: Testing**, either:
   - keep Testing and add **only Curtis-confirmed `turomags@gmail.com`** under **Test users**; or
   - choose **Publish app** and complete Google's required Gmail API verification for the read/send scopes. Publishing alone is not a verification bypass.
4. If the app is Internal, confirm Arturo's Google account belongs to that same Google Workspace organization; otherwise use the appropriate External/production configuration through the project owner. Do not infer or add an address.
5. Open **Credentials**: https://console.cloud.google.com/apis/credentials and confirm the OAuth client retains exactly `https://connector-gateway.lovable.dev/api/v1/app-users/oauth2/callback` as an authorized redirect URI. Do not register a StormBuddy/custom domain in its place.
6. After the owner saves the Google configuration, Arturo can choose **Connect Gmail** again. No repeated reconnect attempt can override Google's block.

The app now links the Audience page directly under **Google says “Access unavailable” or mentions verification?**.

## F. Validation

- **12 focused tests passed** in `src/lib/mail-format.test.ts`, including approved-tester denial, unverified-app distinction, exact callback mismatch guidance, raw-response suppression, offline access, and profile verification failure.
- Preview harness reported **build OK** at **2026-11-16T20:07:48Z**.
- Signed-in browser fixture drove the real popup/callback/error UI with `access_denied`; it displayed the approved-tester instructions, official Audience link, and “No mailbox was connected.”
- The real authorization URL parameters listed above were read directly. Testing used no Google account consent, Gmail profile lookup, message read, send, or inbox access.

## G. Privacy and identity boundaries

- Curtis subsequently confirmed Arturo's Gmail address is `turomags@gmail.com`; it is used only for this Gmail OAuth diagnosis and is not a replacement CRM identity or role grant.
- The workspace has Google Cloud API/IAM connector capability, but **no Google Cloud connection or authorized Console-owner session is available**. Testing status could not be confirmed and **no test-user change was made or verified**.
- No Google audience, publishing, verification, scope, or OAuth-client configuration was changed by StormBuddy tools.
- No token, authorization code, connection key, client secret, or provider credential was exposed.
- No email was sent and no mailbox was accessed.

## H. What remains outside application access

Only the Google Cloud OAuth client owner can confirm/change Testing versus Production, Test users, Workspace Internal audience, verification status, and registered client settings. Lovable connector metadata does not reveal those Google-owned fields or the owner identity.

## I. Release state

Application changes are **preview-only and not published**. No database migration was needed. Earlier CRM launch work remains intact.

## J. Immediate next step

Curtis/the Google Cloud client owner should open the Audience link, select the exact client above, and apply either the confirmed-single-test-user route or the publish-and-verify route; Arturo should reconnect only afterward.

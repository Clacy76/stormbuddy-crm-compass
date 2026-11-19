# Live Gmail clearance and Storm Buddy delivery review — November 19, 2026

## Scope and release state

Read-only inspection of the live **Dashboard → Email → Connect Gmail** flow, plus targeted preview changes to its denial guidance and the existing proposal-to-customer composer. No Google setting, account, role, mailbox, email, database schema, or production deployment was changed. Unrelated accumulated branch work was not published.

## Exact live OAuth evidence

A signed-in production browser opened **Connect Gmail** on `https://newlook.stormbuddy.co/dashboard/email`. The generated Google authorization URL was inspected and the popup was closed before Google account selection or consent. It contained:

- Client: `372332830839-9i1ej46c25g4gr79pmb1m6dd2a5t05et.apps.googleusercontent.com` (Google project number `372332830839`).
- Redirect: `https://connector-gateway.lovable.dev/api/v1/app-users/oauth2/callback`.
- Response type: `code`; offline access enabled; prompt `select_account consent`.
- Scopes, exactly: `https://www.googleapis.com/auth/gmail.readonly` and `https://www.googleapis.com/auth/gmail.send`.
- No unused identity scopes, broad full-mailbox scope, or `gmail.modify` scope.

The workspace App User Connector lists **Gmail client** with that same client ID, linked to this project, offline access enabled, updated `2026-11-16T15:27:56Z`. The live public `/oauth/gmail` and `/privacy` pages both returned HTTP 200. No old test-client, callback, or runtime-scope mismatch was found in the evidence available.

Google's current Publishing status, Production/Testing audience, approved test users, and the precise client/scopes covered by the reported clearance are not exposed by connector metadata. Therefore this review does not claim those Google-owned fields were independently verified. If clearance covers the exact client and two scopes above, the live app already uses that configuration and no duplicate verification request is indicated. If the 403 persists, the OAuth owner should confirm that this same client is in Production and the Google account fits its audience. If clearance covers a different client, the owner must update the secure workspace Gmail connector to that approved client; no secret should be pasted into chat.

## Changed files

- `src/lib/mail-format.ts` — `access_denied` guidance now checks the cleared client, Production audience and account fit instead of presuming Testing or demanding another verification request.
- `src/lib/mail-format.test.ts` — focused regression coverage for that guidance and existing scope/callback/send safeguards.
- `src/components/app/PersonalMail.tsx` — explains that Gmail is optional for personal-address sending/reply sync and gives exact-client clearance guidance.
- `src/components/app/ProposalEmailComposer.tsx` — the no-mailbox delivery option and send button now explicitly say **Send via Storm Buddy**.
- `roadmap.md` and this report — evidence, verification and external limits.

No database migration was needed.

## Development Report (A–J)

**A. Changes:** The proposal-to-customer composer explicitly presents **Send via Storm Buddy** when no authorized Gmail/Outlook mailbox is available. The existing verified company Reply-To requirement, real From/To/Reply-To review, definitive-failure fallback, duplicate protection and draft retention are reused rather than replaced. Google denial help no longer assumes the reported clearance is absent.

**B. Reused components:** Existing App User Connector OAuth flow, existing `ProposalEmailComposer`, existing transactional `proposal-delivery` template and managed sender, existing `company_proposal_settings` verification RPC, delivery audit/idempotency records, and existing verified-access account request flow.

**C. Database changes:** None. No fixture row was created. The browser's proposal list and delivery options were mocked in memory; its deliberately nonexistent fictional proposal made the send fail before any provider call or delivery reservation.

**D. Integrations:** Live OAuth construction was inspected only through the Google authorization URL; no account consent or Gmail profile/message request occurred. `notify.stormbuddy.co` freshly reports **Active** and delegated to the managed email nameservers. The status tool also notes an earlier setup run stopped before sender readiness; real managed-sender acceptance was not tested in this task.

**E. Tests run:** Typecheck passed. Preview harness reported build OK. Focused mail/proposal-delivery tests passed 23/23. Full suite passed **912/912 across 119 files**. Signed-in production OAuth URL inspection had zero browser page errors. Signed-in preview checks verified clearance help, fictional sender/recipient/Reply-To display, explicit Storm Buddy choice, and complete recipient/subject/body preservation after a rejected submission. A separate signed-out phone-sized check confirmed **Create New Account** still opens verified-access onboarding with approval required.

**F. QC:** PASS for exact live client/callback/scope evidence, no raw secret exposure, no broad scopes, no automatic sender switch, no success on a failed submission, fictional-only composer data, and independent account signup. Screenshots confirmed the updated help and preserved draft. No external communication was initiated.

**G. Known issues/configuration:** Google's actual audience and clearance coverage cannot be read with the available connector tools. A real Google account completion was not attempted, so the reported live 403 was not reproduced through consent. No Gmail/Outlook connection is available for an acceptance test. The managed sender domain is Active, but provider acceptance/delivery remains unverified because no real email was sent. Storm Buddy delivery still requires an owner-verified Reply-To and does not send attachments; connected mail remains required for PDF attachments and reply sync.

**H. Breaking risks:** No OAuth client, scopes, callback, sender, permission, or signup rule was changed. General mailbox reply behavior and existing supplier/account isolation remain untouched. Publishing this branch would also carry unrelated accumulated work, so no publish was attempted.

**I. Release readiness:** Targeted preview changes are ready for review. Live wiring already matches the configured client/callback/scopes; the remaining 403 decision belongs to the exact Google OAuth client/audience configuration or the account attempting consent. Real OAuth completion and delivery are **NOT VERIFIED**.

**J. Next action:** If Google's clearance covers client `372332830839-9i1ej46c25g4gr79pmb1m6dd2a5t05et.apps.googleusercontent.com` with Gmail read/send, retry **Connect Gmail** without another verification submission. If Google still returns `access_denied`, the OAuth owner should check that same client's Production/audience setting. Only if approval belongs to another client should the owner replace the secure connector configuration with the approved client. After an owner verifies Reply-To, an isolated reviewed test can check Storm Buddy provider acceptance; ambiguous outcomes must not be retried blindly.

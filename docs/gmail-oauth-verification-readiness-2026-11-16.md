# StormBuddy Gmail OAuth verification readiness — November 16, 2026

## A. Result and release state

**Application-side readiness work is implemented for owner review. Google verification is not submitted or approved.** The current OAuth client and ownership facts are confirmed, the runtime permission request has been re-checked after minimization, public Google-data disclosures and deletion controls now exist in preview, and a live tenant-isolation migration preserves separate company copies.

Still required outside this implementation: publish the public pages, confirm/verify the domain in the OAuth owner's Search Console, complete Google consent branding and scope registration, owner/legal review of the policy, record a policy-safe demonstration, submit through the Google-owned project, and complete Google's restricted-scope security assessment process when instructed.

No Google legal attestation, verification submission, publishing action, assessment purchase, mailbox read, email send, or Google account consent was performed.

## B. Actual OAuth client, owner, callback, and runtime scopes

- Workspace connector: `google_mail`; client label **Gmail client**; linked to this CRM; offline access enabled.
- Google OAuth client ID: `372332830839-9i1ej46c25g4gr79pmb1m6dd2a5t05et.apps.googleusercontent.com`.
- Google Cloud project number represented by that client ID: `372332830839`.
- The Google Cloud project ID, owner account, current Publishing status, verification status, consent branding, and test-user list are **not exposed by connector metadata and remain unconfirmed**. No Google Cloud owner session is available.
- Required Google authorized redirect URI: `https://connector-gateway.lovable.dev/api/v1/app-users/oauth2/callback`.
- **Callback-domain responsibility:** `connector-gateway.lovable.dev` belongs to Lovable. Curtis/StormBuddy cannot verify `lovable.dev`; Lovable is responsible for that gateway host. Do not register `newlook.stormbuddy.co`, a `*.lovable.app` URL, or another forwarder as the Google callback. StormBuddy is responsible for its own public homepage/privacy domain, `stormbuddy.co`.

A fresh server-generated Google authorization URL was intercepted before sign-in/consent after the changes. It contained exactly:

| Scope | Classification and actual purpose | Why it is minimal |
|---|---|---|
| `https://www.googleapis.com/auth/gmail.readonly` | **Restricted.** Verifies the Gmail address and supports user-requested recent inbox/sent sync of IDs, headers, dates, thread IDs, labels, and snippets. | Required for existing read/sync/reply identification. Current sync does not download bodies or inbox attachments. No modify, settings, permanent-delete, or full-mailbox scope is requested. |
| `https://www.googleapis.com/auth/gmail.send` | **Sensitive.** Sends only a user-composed new message or reply. | Supports the intended customer send/reply feature without draft, modify, or full-mailbox access. There is no background Gmail sending in this integration. |

The earlier request also contained `userinfo.email` and `userinfo.profile`. Those unused identity scopes were removed because Gmail's own profile response already supplies the connected address. **Read/sync and user-initiated send/reply were not reduced.** The new runtime scope order is `gmail.readonly gmail.send`; `access_type=offline` remains enabled for reconnectable access.

Official references: [Gmail scope reference](https://developers.google.com/gmail/api/auth/scopes), [restricted-scope list](https://support.google.com/cloud/answer/13464325?hl=en), [Google verification requirements](https://support.google.com/cloud/answer/13464321?hl=en).

## C. Public homepage, privacy, branding, and domain evidence

### Before this repair

- `https://stormbuddy.co/` was a public marketing homepage describing StormBuddy, but `https://stormbuddy.co/privacy` returned **404**.
- `https://newlook.stormbuddy.co/` redirected to the CRM dashboard; it was not a public integration explainer.
- `https://newlook.stormbuddy.co/privacy` returned **404**.
- `/account-privacy` existed but covered only manual account-deletion requests, not Gmail data use or Limited Use disclosure.
- Actual consent-screen branding could not be inspected without the Google Cloud owner session.

### Implemented in preview

- `/oauth/gmail`: public StormBuddy-branded integration homepage explaining read/sync, explicit send/reply, private-by-default mailboxes, explicit lead sharing, disconnect, deletion, AI non-use, and support. It links directly to the exact privacy URL below.
- `/privacy`: public privacy and Google API data-use policy covering CRM data, each scope, metadata/snippet storage, no body/inbox-attachment sync, explicit sharing, tenant boundaries, AI non-use, service providers, encrypted handles, retention, disconnect/deletion, user choices, Limited Use, and support contact.
- `/account-privacy`: now links to the full privacy policy and Gmail overview.
- `public/oauth-app-logo.png`: 120×120 PNG derived from the existing approved StormBuddy artwork for owner upload to Google consent branding.
- Mailbox settings link to the privacy page.

Recommended OAuth consent URLs **after these pages are published and rechecked live**:

- Application homepage: `https://newlook.stormbuddy.co/oauth/gmail` (best match to the integration and already links the exact privacy page).
- Privacy policy: `https://newlook.stormbuddy.co/privacy`.
- Optional public marketing homepage remains `https://stormbuddy.co/`; its separate missing privacy link was not changed because it is another project. If Google instead uses that marketing URL as the OAuth homepage, its owner must add a visible link to the exact privacy URL.
- App name shown publicly: **StormBuddy CRM**.
- Support contact shown publicly: `support@stormbuddy.co`; the Google project owner must ensure this is a valid selectable support/developer-contact address.
- Consent logo file for upload: `https://newlook.stormbuddy.co/oauth-app-logo.png` after publish, or upload the source PNG directly in Console.
- Authorized domain for StormBuddy pages: `stormbuddy.co`.

### Domain verification evidence

A read-only `GET /webmasters/v3/sites` call to **Curtis's Google Search Console** returned verified properties for other domains but **none covering `stormbuddy.co` or `newlook.stormbuddy.co`**. This is not proof that the domain is unverified for the actual OAuth project owner, who may use another Google account. No property, DNS record, verification token, or site setting was added or changed.

The OAuth/domain owner must confirm a verified Search Console property covering `stormbuddy.co` and ensure the OAuth project can use that verified domain. Search Console: https://search.google.com/search-console

## D. Disconnect, deletion, encryption, isolation, and AI audit

### Connection and token handling

- Per-user `lovack_*` connection handles are stored in `public.app_user_connections`, keyed by authenticated user ID and connector ID.
- The table grants service-role-only data access; browser users cannot read the ciphertext rows.
- Handles are encrypted with AES-256-GCM using the server-provisioned `APP_USER_CONNECTION_KEY_SECRET`; raw provider tokens remain at the connector gateway and are not returned to browser code.
- Disconnect calls the provider/gateway first. On failure, local connection state is retained and the UI now shows the error. On success, the encrypted handle is deleted and the UI says saved mailbox copies remain until separately deleted.

### Saved mailbox data and deletion

- `mail_messages` stores sender/recipient headers, subject, snippet, dates, provider/thread IDs, direction, lead-sharing state, company ID, and user ID. Current Gmail sync does not store message bodies or inbox attachments.
- New **Delete saved mailbox data** control requires an explicit confirmation. It deletes only the signed-in user's saved headers/snippets for the selected connector and current company, including lead-shared copies. It never deletes provider email and does not disconnect the mailbox.
- Broader account deletion remains a recorded manual request; it is not described as immediate. Company retention exceptions are disclosed.

### Tenant/privacy repairs

- Previous uniqueness on `(user_id, connector_id, provider_message_id)` prevented a second company's copy from being saved when one user synced the same mailbox in multiple companies. Live migration `0110_mail_message_company_copies.sql` now keys uniqueness by `(company_id, user_id, connector_id, provider_message_id)` without deleting existing rows.
- Sync conflict handling uses the same company-inclusive key.
- Thread sharing now includes the selected row's `company_id`; sharing/unsharing cannot update same-thread copies in another company.
- Existing RLS remains: owner reads own rows; other users can read only explicitly shared rows in a company where they are a member with lead-view permission. Only the owner changes or deletes their mailbox rows.

### Gmail AI data use

- `mail_messages` is not referenced by Stormy's model/tools, and no Gmail mailbox content is supplied to Stormy or used to train generalized AI models.
- Public pages disclose no advertising use, no sale, no generalized-AI training, and limited human-access circumstances. Other AI features remain separate and process only information submitted to those features.
- The policy includes the Google API Services User Data Policy / Limited Use statement and a link to the official policy: https://developers.google.com/terms/api-services-user-data-policy

This is a code/data-flow audit, not an external security certification or legal opinion. Curtis should have the public policy reviewed before attesting to Google.

## E. Precise Google Console submission checklist

The Google Cloud owner must select the project containing the exact client in section B.

1. **Enable the API:** Google Auth Platform/APIs & Services → enable **Gmail API** for this same project. API library: https://console.cloud.google.com/apis/library/gmail.googleapis.com
2. **Credentials:** confirm the existing web OAuth client retains exactly the gateway callback in section B. Do not add a substitute StormBuddy callback. https://console.cloud.google.com/apis/credentials
3. **Audience:** for immediate limited testing only, if External/Testing, retain only intended approved testers; Arturo's Curtis-confirmed address is `turomags@gmail.com`. For general availability, choose External and publish the app, then complete verification—publishing alone does not remove restricted-scope review. https://console.cloud.google.com/auth/audience
4. **Branding:** set app name **StormBuddy CRM**, valid support email, the 120×120 StormBuddy logo, the recommended homepage/privacy URLs above, and authorized domain `stormbuddy.co`. Confirm the live pages match the app's actual behavior. https://console.cloud.google.com/auth/branding
5. **Data access/scopes:** register exactly `gmail.readonly` and `gmail.send`; remove unused `userinfo.email`/`userinfo.profile` if still listed for this integration. Do not add full Gmail, modify, metadata, compose, settings, or permanent-delete scopes.
6. **Domain:** complete/confirm Search Console ownership evidence described above. Lovable owns the gateway callback domain; StormBuddy owns the public app/privacy domain.
7. **Verification submission:** follow Google's official flow and provide the scope justifications and demo below. https://support.google.com/cloud/answer/13461325?hl=en
8. **Restricted-scope assessment:** because `gmail.readonly` is restricted, plan for the annual CASA security assessment as the final restricted-scope step after other verification items. Google Trust and Safety instructs the app when/how to proceed and determines the applicable assurance path. https://support.google.com/cloud/answer/13465431?hl=en

No assessment tier, approval timeline, assessor price, or exemption is asserted. No assessment account, fee, Letter of Validation, or external penetration test exists in the evidence inspected here. Those remain external blockers unless Google supplies a documented exception.

## F. Scope-justification text for owner review (not submitted)

- **Read-only:** “StormBuddy connects a CRM user's own Gmail/Google Workspace mailbox only after that user authorizes it. Read-only access verifies the connected address and, when the user selects Sync now, retrieves recent inbox and sent-message identifiers, headers, dates, labels, thread IDs, and snippets so the user can review conversations and explicitly link a thread to a CRM lead. Current sync does not download bodies or inbox attachments.”
- **Send:** “StormBuddy sends a new email or reply only when the connected user enters/selects recipients and content and chooses Send or Reply. Optional attachments are selected by that user for that outgoing message. The integration does not autonomously send bulk or background email.”
- **Limited Use/privacy:** “Saved mailbox rows are private to the mailbox owner by default, shared only by explicit thread-to-lead action with authorized same-company lead viewers, encrypted connection handles remain server-side, Gmail data is not used for advertising or generalized-AI training, and users can disconnect and separately delete saved mailbox copies.”

## G. Demo recording checklist for the Google owner

Use a dedicated Google test account and synthetic CRM company/leads/messages with no customer data. Record the complete consent and product flow in one unedited review video, with the app name and URLs visible.

1. Open the public integration homepage and privacy policy; show the requested scopes, purposes, Limited Use disclosure, support, disconnect and deletion instructions.
2. Sign into a synthetic StormBuddy test account and choose Connect Gmail.
3. Show Google's consent screen with **StormBuddy CRM**, the exact two scopes, and the correct test mailbox; complete consent using the test account.
4. Show the connected Gmail address and select Sync now. Display synthetic inbox/sent headers and snippets; explain that bodies/inbox attachments are not downloaded.
5. Open a synthetic lead. Compose and send a test message to another owner-controlled test mailbox only after an explicit click; demonstrate a reply the same way. Do not imply automatic sending.
6. Demonstrate private-by-default access with a second synthetic company user: no private mailbox rows before sharing.
7. Explicitly share a thread to a lead, show only authorized same-company lead viewers gaining access, then unshare it. If practical, show that another company cannot see it.
8. Show reconnect-required guidance if a grant expires; do not show secrets, gateway keys, provider tokens, or database ciphertext.
9. Select Delete saved mailbox data, show the confirmation, and verify saved copies disappear while provider email remains. Separately demonstrate Disconnect and explain that saved copies remain until deleted.
10. Narrate that Gmail data is not supplied to Stormy, used for advertising, sold, or used for generalized-AI training.

This checklist was prepared only; no demonstration email, mailbox sync, consent, or recording was performed in this task.

## H. Validation evidence

- **14 focused tests passed** in `src/lib/mail-format.test.ts`, including exact runtime scope minimization, no unused identity/full/modify scopes, OAuth error handling, recipient/attachment safety, RFC formatting, and owner-only sharing rules.
- TypeScript check completed successfully with `oj typecheck -b --noEmit`.
- Live migration `0110_mail_message_company_copies.sql` applied successfully; existing rows and RLS/grants were preserved.
- A rollback-only database fixture proved two companies can hold the same provider message, same-company duplicates remain rejected, and deleting one company's own copy leaves the other company's copy intact. All fixture rows rolled back. Sharing-write membership behavior was not part of that final fixture.
- Signed-in browser checks opened the deletion confirmation and cancelled it; no saved data was deleted through the UI.
- Signed-out browser checks rendered `/oauth/gmail` and `/privacy`, including the Limited Use and deletion disclosures.
- A fresh runtime OAuth start confirmed the exact two scopes, offline access, existing client ID, and unchanged gateway callback. Google navigation was intercepted before sign-in/consent.
- Browser run reported no page errors and no same-origin HTTP failures.
- Preview harness reported **build OK** at **2026-11-16T20:18:33Z**.
- A final database count confirmed **zero** verification fixture rows remained.
- Public screenshots were inspected for the integration page, privacy page, and deletion dialog.

## I. Remaining blockers and honest limits

- Preview changes are **not published**. The new public URLs will not satisfy Google until deployed and rechecked at `newlook.stormbuddy.co`.
- Google Console owner identity, consent configuration, Audience status, domain ownership in the owner's account, and verification state remain unavailable.
- Search Console evidence in Curtis's accessible account does not cover `stormbuddy.co`.
- The separate marketing site's `/privacy` remains 404; use the CRM integration homepage or repair that site separately.
- Policy/legal attestation, demo recording, submission, CASA assessment, assessor cost, annual recertification, and Google's decision remain outside this implementation.
- Real Gmail consent, profile verification, sync, send/reply, disconnect against Google, and deletion after an actual Gmail connection were not exercised. No inbox was accessed and no email was sent.

## J. Immediate next actions

1. Curtis/Google owner reviews the public policy and scope justifications.
2. Publish through the normal approval flow when Curtis is ready; then verify the two public URLs and logo live.
3. In the exact Google project, complete branding/domain/scope registration and record the synthetic demo.
4. Submit through Google only with owner authorization, then follow Google's restricted-scope/CASA instructions. For Arturo's immediate Testing-route access, use only the already confirmed test-user procedure in `docs/gmail-oauth-arturo-2026-11-16.md`.

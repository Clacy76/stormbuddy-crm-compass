# Gmail send-only — November 24, 2026

## A. Requested outcome and scope

Curtis authorized simplifying **personal Gmail/Google Workspace to sending business documents and PDFs only**. Replies stay in Gmail. Outlook reply syncing, Teams, Zoom, supplier, visual/design and other workflows are unchanged. No provider consent, real recipient send, Google app publication/verification submission, credential rotation, revocation, or CRM app publication occurred.

## B. Current configuration evidence

- Inspected the current `google_mail` App User Connector, existing linked custom OAuth client and current runtime, not historical November 19 assumptions. It is enabled, linked, and allows offline access. Existing encrypted per-user Gmail and Outlook connections remain.
- Current authenticated authorization-start response was inspected without navigating to Google, selecting an account or consenting. The returned authorization URL targets `accounts.google.com`, uses the existing linked client (equality verified without exposing credentials), and contains exactly:
  - `https://www.googleapis.com/auth/gmail.send`
  - `https://www.googleapis.com/auth/userinfo.email`
- `userinfo.email` is needed to obtain the verified account address for From/Reply-To. No `openid`, name/avatar `profile`, `gmail.readonly`, `gmail.modify`, `gmail.compose`, `gmail.metadata`, or full-mail scope is requested.
- Exact provider callback remains **https://connector-gateway.lovable.dev/api/v1/app-users/oauth2/callback**. Do not substitute the CRM domain. The ordinary same-origin popup completion route remains `/api/oauth/mail/return`; it receives a one-time code, not a token.
- Google branding, audience, publishing and approval status are **not exposed by connector metadata and remain owner-unverified**. A linked client and valid authorization-start response are not proof of Google production approval.

## C. Implemented sender and connection behavior

- New/reconnect consent requests send-only plus basic verified-email identity. Verification uses **`/oauth2/v2/userinfo`**, not Gmail `users.getProfile`.
- Connection is saved encrypted only after verified Google email succeeds. `gmail_send_only_at` records that app-requested consent/verification event; it is explicitly **not** proof old Google grants were revoked.
- Old connections stay stored and receive one-time reconnect guidance; they cannot be used by the new Gmail sender until newly verified send-only consent succeeds. No automatic disconnect/revoke/delete is performed.
- Gmail API allowlist rejects reads, search, inbox sync, history, threads, drafts, labels, modify, trash, delete and Gmail mailbox-profile calls even if an old token still has broader Google grants.
- `syncMail` rejects Gmail before provider access; Gmail's read/list code is removed. There are no scheduled Gmail sync jobs in the current schedule inventory; existing schedules concern hail. Outlook's independent inbox/sent sync, reply and delegated permissions remain.
- Gmail replies/thread IDs are rejected. Caller-provided From/Reply-To are replaced by the verified connected address. Gmail thread-sharing controls/actions are unavailable; historical rows and their existing private/shared permissions are preserved.
- Gateway-managed refresh is reused. Credential failures show reconnect; other provider errors retain their status classification. No provider-token refresh logic or tokens are added to the browser.

## D. Document pathways and exact locations

| Entry | Result |
|---|---|
| `/dashboard/email` → Gmail | Connect/reconnect, connected address, signature, send-only/replies-in-Gmail guidance; no Gmail inbox sync |
| Lead Email section | New-message/PDF attachment sending through the explicitly chosen connected Gmail; Outlook remains separate |
| Saved proposal composer | **Attach saved proposal PDF**, editable review and explicit sender/Send confirmation; existing delivery audit retained |
| `/dashboard/estimates?open=<id>` | **Email PDF via Gmail** from saved estimate; drafts explicitly labeled DRAFT ESTIMATE |
| `/dashboard/accounting` → Accounting → View invoice | **Email PDF via Gmail** with saved billed/payments/refunds/credits/balance |
| `/dashboard/agreements` → saved document | **Email PDF via Gmail**; signed copy includes stored signature; unsigned copy does not request/create a signature |

New document PDF review obtains records through the caller's existing company and record permissions. No admin client is used to retrieve business content. PDF generation does not send anything. Existing designed/printed documents remain untouched; the new email attachment is a separate readable text PDF from saved content, not a pixel-identical copy of every print design. Original signing-link delivery remains the separate app-email workflow.

## E. Authorization and duplicate safety

- Membership, relevant edit permission and record access are verified before Gmail sends. Invoices use accounting permission; estimates/contracts/proposals use proposal permission; lead messages validate linked lead access. Sandbox outbound sends remain denied.
- Applied additive migration `0138_gmail_send_only_outbox`: no records deleted, no broad grants revoked. New `gmail_send_attempts` has explicit grants and RLS: sender-only SELECT within membership, service-role-only writes. Existing connection table only gains the consent timestamp.
- A durable reservation precedes the single Gmail API POST. Per-user confirmation-key uniqueness and company/user/content uniqueness block double-clicks, concurrent sends, changed-company confirmation reuse and fresh-key retries of identical accepted/in-progress/ambiguous content.
- Timeout, missing receipt and 5xx are unconfirmed, not success; no automatic retry or sender fallback. Failure to save outcome retains the blocking reservation. Definitive provider rejections are recorded separately.
- Canonical message fields exclude UI confirmation keys/document metadata from the hash. Generated saved PDFs have deterministic bytes so reopening cannot evade duplicate protection with random PDF metadata.
- Gmail provider message ID means **Gmail accepted**, never confirmed recipient delivery. Existing proposal audit and explicit alternate Storm Buddy sender remain; missing personal Gmail never silently switches sender.

## F. Actual tests and verification

- Focused: **59 tests passed** across mail format, send-only rules, Gmail outbox, business document authorization/PDF and proposal delivery settlement.
- Full suite: **147 test files / 1,114 tests passed**.
- Automatic TypeScript/build: latest entry **build OK**. Initial missing-module/result-type/test-type errors were corrected; no unresolved compile error remains.
- Signed-in current requester: Gmail settings guidance visible; returned authorization scopes/callback/client equality verified without consent.
- Existing saved Gmail grant returned a gateway credential-reconnect response before successful basic identity verification. The normal handler recorded the internal `reconnect_required` flag; the encrypted connection/key was not replaced or deleted. No mailbox contents were read. This is not proof userinfo forwarding works with a newly consented grant.
- Signed-in **Audit Test Roofing — not a customer** owner: created clearly fictional temporary lead/proposal/draft estimate/contract/invoice through caller permissions; all four saved PDF functions returned `%PDF-` / `application/pdf`.
- Actual estimate, contract and invoice UI opened PDF review, displayed the attachment, kept Confirm and send disabled for unavailable send-only Gmail, and retained simple replies-in-Gmail guidance.
- Direct authenticated Gmail sync, cross-company PDF and sandbox send were all denied. Provider-mock tests verified one-send MIME PDF requests, spoofed sender rejection, concurrency, fresh-key duplicates, network/500/missing-receipt ambiguity, failure-safe settlement and sender/company isolation. These are mock provider tests, **not real Gmail delivery tests**.
- 390×844 mobile review had no horizontal document overflow; screenshots visually inspected. Final browser run had zero page errors.
- Temporary fictional rows were removed in `finally`; existing ledger entries were preserved. No real recipient, provider mail, consent, account mutation, signing request, external meeting, order, charge or deletion of customer data occurred.
- Separate sales-login browser acceptance and live fresh-consent/refresh/send/recipient-delivery tests were **not performed**. Unit permission denials and authenticated cross-company/sandbox denials are the evidence, not a claimed full role/provider rollout.

## G. Remaining Google and gateway blockers — exact owner action

1. **Confirm basic identity forwarding before rollout.** Current gateway documentation explicitly establishes Gmail proxy calls but does not establish that `google_mail` forwards `/oauth2/v2/userinfo` to Google account identity. The old stored grant is insufficient for this probe; it returned reconnect. New consent completion fails closed if identity cannot be verified; it does not fall back to Gmail read permissions or a typed email. A secure owner-run fresh connect/no-email test must return a verified address using these two scopes. Do not represent this as already proven. If the connector actually rejects the identity route or forces reads, complete the explicitly authorized custom server-only send-only alternative with secure owner credentials; no parallel custom client was invented now without evidence that the existing one forces reads.
2. In **Google Cloud / Google Auth Platform**, the owner must inspect the exact linked Storm Buddy OAuth web client in the project's Credentials page and confirm ownership; enable Gmail API and retain the gateway callback above. Never paste client secrets or tokens in chat.
3. Confirm branding: **StormBuddy**, owned homepage **https://stormbuddy.co/**, app explanation **https://newlook.stormbuddy.co/oauth/gmail**, privacy **https://newlook.stormbuddy.co/privacy**, and **support@stormbuddy.co**. The new explanation/privacy copy is preview-only until an approved scoped release makes those URLs accurate.
4. Data Access justification: `gmail.send` sends explicitly reviewed roofing business documents/PDFs; `userinfo.email` verifies the From/Reply-To account address only. Remove read/compose/modify/full-mail requests from this sender's client configuration/verification submission if present, without automatically revoking user grants. The code's smaller request alone is not evidence the provider setup was changed.
5. Audience: confirm intended external users or Internal-only workspace policy. If External/Testing, confirm allowed test users; Google may expire testing offline grants after seven days. **Do not publish Google app or submit verification automatically.** Owner must securely complete the appropriate Google branding/production/verification process for these exact permissions and client; old approval is not assumed applicable.
6. After provider setup and identity forwarding are confirmed, each existing Gmail user reconnects once. Users wanting to remove Google's older broad authorization must separately review/remove old Storm Buddy access in Google Account → Security → third-party connections, then reconnect; the app does not do that for them.
7. Real test sends require separate explicit owner authorization and recipient approval. Until then only no-email smoke tests and mock provider contracts are claimed.

Reference: [Google Gmail users.getProfile scopes](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users/getProfile) require a read-like Gmail scope; `gmail.send` alone is insufficient. [Google OAuth scopes](https://developers.google.com/identity/protocols/oauth2/scopes) distinguishes Gmail sending from basic email identity.

## H. Owner controls and preserved systems

Curtis's existing platform-owner/Super Admin grants are **ASSIGNED and preserved**; no ownership or tenant/company role was changed by this request. Admin recovery/MFA controls were not modified or newly audited. No cross-project account mapping, supplier authentication, visual redesign, Teams, Zoom or Outlook consent change was made.

## I. Release status and links

**Preview-only app code; not a finished public rollout.** Database migration is additive and applied to the shared backend used by preview and production. Production app code was not published or altered by this turn; its public Gmail explanation still contains the older “Read and sync” text, verified by read-only fetch. Therefore old production Gmail code may still expose old read/sync controls until an explicitly approved scoped app release; this preview change is not a claim to have revoked old live provider access.

- [Preview Email](https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app/dashboard/email)
- [Preview Gmail explanation](https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app/oauth/gmail)
- [Preview privacy](https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app/privacy)
- Existing live domain: [https://newlook.stormbuddy.co](https://newlook.stormbuddy.co)

Do not publish the current cumulative branch merely to release Gmail: it contains previously queued approved-but-preview-only work outside this request. Review/stage the Gmail-scoped commit and its migration dependencies for an authorized release after the blockers above are resolved.

## J. Completion boundary

Unblocked send-only UI/backend/PDF/idempotency/privacy/help work is implemented and regression-tested. **Pending:** fresh Google consent/basic-identity forwarding validation, secure owner Google branding/audience/permission approval, separate authorized real-send acceptance, and approved scoped public deployment. No Gmail public rollout or recipient delivery is claimed.
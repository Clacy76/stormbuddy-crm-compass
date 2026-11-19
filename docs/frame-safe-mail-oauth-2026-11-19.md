# Frame-safe Gmail and Outlook OAuth launch — November 19, 2026

## Scope and release state

Repaired the shared mailbox OAuth launcher used by **Connect Gmail**, **Connect Outlook**, and reconnect actions. The previous `window.open("", "mail-connect", ...)` named-window handoff could be reused inside an embedded preview, allowing Google authorization to land in a frame and fail with `ERR_BLOCKED_BY_RESPONSE`.

The launcher now opens `about:blank` synchronously during the user's click with target `_blank` and popup dimensions, then navigates that new top-level window to the server-returned authorization URL. It does not navigate the app iframe, weaken CSP/provider protections, or suppress browser security. `noopener`/`noreferrer` are deliberately not used on the OAuth popup because the existing same-origin return page must post its one-time code back to the opener for server-side exchange. The separate new-tab fallback link uses `noopener noreferrer` because it opens only the CRM page.

A synchronous ref guard and shared busy state prevent overlapping/double-click attempts. If the browser returns no popup, no authorization request is started; the UI shows a persistent **Open Email settings in a new tab** action instead of misleading provider-verification guidance.

No OAuth consent, account selection, mailbox read, email send, access change, migration, or production publication occurred. The Microsoft Outlook project-link dependency from `docs/outlook-connector-linkage-2026-11-19.md` remains separate and pending.

## Changed files

- `src/lib/mail-oauth-window.ts` — shared top-level popup launcher with opener-preserving return behavior.
- `src/lib/mail-oauth-window.test.ts` — focused target/features, opener, and blocked-popup regression tests.
- `src/components/app/PersonalMail.tsx` — uses the shared launcher for Gmail and Outlook, prevents concurrent attempts, and adds the explicit blocked-popup new-tab fallback.
- `roadmap.md` and this report — implementation and verification evidence.

No server function, OAuth scope, callback route, database schema, or CSP configuration was changed.

## Development Report (A–J)

**A. Changes:** Gmail and Outlook now launch provider authorization in a new top-level popup rather than a named window that may resolve to an embedded frame. The existing state/return binding and one-time-code exchange remain intact. Duplicate attempts are blocked and popup denial has an actionable new-tab path.

**B. Reused components:** Existing `startMailConnect`, `waitForPopup`, `/api/oauth/mail/return`, `completeMailConnect`, encrypted per-user connection storage, connector state validation, and provider scopes were reused without modification.

**C. Database changes:** None. No records or fixtures were created.

**D. Integrations:** A test iframe loaded the real signed-in CRM Email page. Connect Gmail opened a new top-level Google window and reached `accounts.google.com`; it was closed before account selection or consent. The URL retained state, `response_type=code`, and the exact `https://connector-gateway.lovable.dev/api/v1/app-users/oauth2/callback` redirect. Microsoft authorization was not started because its existing client is not yet linked to this CRM; the same launcher is used by both providers.

**E. Tests run:** Focused popup/mail tests passed **20/20**. Full suite passed **933/933 across 121 files**. Preview harness reported **build OK** after the final edit. Browser instrumentation from inside a real iframe recorded exactly one call for a double-click: `about:blank`, `_blank`, `popup,width=600,height=720`. It confirmed a top-level Google popup, preserved state/callback, a visible blocked-popup new-tab link with safe link attributes, and zero browser page errors.

**F. QC:** PASS for frame avoidance, popup timing during the user gesture, state/return preservation, duplicate prevention, blocked-popup recovery, unchanged provider security, and regression checks. No authorization completion or provider acceptance is claimed.

**G. Known issues/configuration:** Actual Google consent and the return-code exchange were not exercised. Outlook remains disabled until the owner links its existing App User Connector client to this CRM. Users on an unpublished embedded preview should use **Open Email settings in a new tab** if their browser still blocks popups.

**H. Breaking risks:** Low and limited to the mailbox launch UI. The popup retains an opener by design for the existing same-origin callback; the message handler still requires matching origin, popup source, connector, and message type. No tokens or connection keys are passed through popup URLs or browser storage.

**I. Release readiness:** Targeted preview implementation is ready. **Production remains unpublished** to avoid bundling unrelated accumulated work. No migration is required.

**J. Next action:** Until a separately authorized scoped publish, open the preview in a new tab and retry Connect Gmail. After the Outlook client is linked, its Connect Outlook button will use this same frame-safe launcher. A future authorized acceptance test may complete consent and verify the one-time-code return, but no such consent was attempted here.

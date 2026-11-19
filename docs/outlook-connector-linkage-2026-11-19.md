# Outlook App User Connector linkage and visibility — November 19, 2026

## Exact cause and release state

The Microsoft Entra app and workspace App User Connector client exist, but the client is **not linked to this CRM project**. Connector inspection reported one existing `microsoft_outlook` client with `tenant_id: common`, `allow_offline_access: true`, and `linked_to_current_project: no`. No secret values were read or displayed.

The project secret inventory contains `GOOGLE_MAIL_APP_USER_CONNECTOR_CLIENT_API_KEY` but does **not** contain `MICROSOFT_OUTLOOK_APP_USER_CONNECTOR_CLIENT_API_KEY`. Consequently `getMailStatus` returns Outlook `configured: false`; the existing UI withheld the enabled Connect Outlook button. Signed-in checks confirmed the same initial state on preview and `https://newlook.stormbuddy.co/dashboard/email`: Gmail offered Connect Gmail, while Outlook said it was not set up.

The Outlook server and per-user OAuth implementation already existed. It uses the connector-gateway callback, exact scopes `openid`, `profile`, `email`, `offline_access`, `User.Read`, `Mail.Read`, and `Mail.Send`, account selection for work/school/personal accounts, profile-only verification after consent, and encrypted per-user connection storage. No duplicate client, personal/tool-level connector, OAuth consent, mailbox read, email send, access change, migration, or publication occurred.

## Changed files

- `src/components/app/PersonalMail.tsx` — Connect Outlook is now visible beside Connect Gmail while unconfigured, but disabled with an explicit **Setup required** state and owner-link guidance. Existing connected, reconnect, check, disconnect, and signature behavior remains intact. Added Microsoft setup help and removed Google-specific failure wording from Outlook errors.
- `src/lib/mail-format.ts` — added safe Outlook-specific profile, callback, denied-account, scope, and single-tenant guidance; raw provider details remain server-side.
- `src/lib/mail-format.test.ts` — added focused Outlook regression coverage.
- `roadmap.md` and this report — current evidence, verification, and the remaining owner dependency.

No server OAuth wiring or database migration was needed.

## Development Report (A–J)

**A. Changes:** Preview now exposes a disabled Connect Outlook button instead of making the option disappear when project linkage is missing. The status says **Setup required**, explains that the owner must link the existing Microsoft Outlook connector to this CRM, and preserves the existing secure connected/reconnect states. Outlook errors no longer give Gmail instructions.

**B. Reused components:** Existing `getMailStatus`, `startMailConnect`, `completeMailConnect`, `checkMailConnection`, secure popup callback, encrypted `app_user_connections` storage, per-user gateway calls, and the already configured workspace Microsoft Outlook client were reused. No alternate authentication path was introduced.

**C. Database changes:** None. No fixture or mailbox row was created, and no production data was written.

**D. Integrations:** Workspace metadata confirms the existing Outlook client allows offline access and uses `common` for multi-tenant/personal account support. The client is not project-linked and the project client key is absent. Microsoft consent and Graph profile/mail calls were not attempted. No credentials were copied into chat or source.

**E. Tests run:** Focused mail tests passed **17/17**. Full suite passed **930/930 across 120 files**. The preview harness reported **build OK** after the edits. Signed-in desktop and phone-sized browser checks confirmed Connect Outlook is present and disabled, Connect Gmail remains enabled, Microsoft setup help opens, no horizontal mobile overflow exists, and no browser page errors occurred. Initial live and preview UI states were compared directly.

**F. QC:** PASS for identifying the actual missing project link, preserving Gmail, keeping Outlook disabled while not configured, exact scope/callback wiring, provider-specific safe guidance, responsive rendering, and regression checks. No real OAuth or mailbox acceptance is claimed.

**G. Known issues/configuration:** **OWNER ACTION PENDING:** link the existing Microsoft Outlook App User Connector client to this Storm Buddy CRM Compass project in Lovable's workspace **App User Connectors** settings. Do not create a duplicate client and do not paste its secret into Project Settings or chat. Until then the CRM cannot enable Outlook. Connected/reconnect behavior and actual Microsoft consent remain unverified because no consent was attempted. The existing floating assistant/help controls can overlap the right edge of actions at some phone scroll positions; that unrelated presentation behavior was not changed.

**H. Breaking risks:** Low. The patch changes presentation and safe error guidance only; it does not alter OAuth scopes, callbacks, tokens, tenant permissions, mailbox storage, sending, or syncing. Publishing the whole branch could carry unrelated accumulated work, so no publish was attempted.

**I. Release readiness:** The targeted preview patch is ready. **Production remains unpublished.** A publish is not required for the underlying Outlook connection: production already has the conditional Outlook flow and should show its existing enabled Connect Outlook button once the client link supplies the server key. Publishing would only be needed to carry the new disabled-state/setup-help presentation, and should remain a separately authorized scoped release decision.

**J. Next action:** In Lovable workspace **App User Connectors → Microsoft Outlook**, select the existing Microsoft Outlook client and link it to this CRM project. Then reload Dashboard → Email. The follow-up check must confirm `MICROSOFT_OUTLOOK_APP_USER_CONNECTOR_CLIENT_API_KEY` is present without revealing it and that Connect Outlook is enabled in preview and production. Only after that may a user optionally complete Microsoft consent; mailbox reads and sends remain separate explicit actions.

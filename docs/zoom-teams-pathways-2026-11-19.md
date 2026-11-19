# Zoom and Microsoft Teams connection pathways — November 19, 2026

## A. Changes

- Implemented Zoom as a real per-host, per-company provider rather than a manual-link substitute: official General OAuth authorization, server-side code exchange, verified `/v2/users/me` profile, AES-GCM-encrypted access/refresh-token bundle, rotating refresh-token persistence, revocation, scheduled meeting creation and Meet now creation.
- Added the official user-level granular scopes `user:read:user` and `meeting:write:meeting`; admin/account-level scopes and Server-to-Server credentials are not used.
- Added Zoom callback/error handling, single-use ten-minute state bound to authenticated user + company + provider, exact redirect reuse, provider authorization-URL allowlisting, HTTPS Zoom join-link verification and honest reconnect/error states.
- Reused the existing host cards, scheduler, daily-team-plan publishing and Briefing join model. Manual HTTPS links remain available and separately labeled. Dashboard Meet now now offers Teams or Zoom and never creates until the explicit button is pressed.
- Fixed a confirmed Teams launcher defect: the popup was created but never navigated to the authorization URL. Teams and Zoom now both navigate the frame-safe popup to the validated provider URL.

## B. Reused components and safeguards

Reused `sales-meeting.functions.ts`, `company_meeting_connections`, `company_meeting_oauth_states`, `create_provider_sales_meeting`, role/team host authorization, encrypted connection storage, the mail OAuth popup launcher, Plan scheduler, dashboard Meet now, Daily Briefing recipient filtering and explicit Publish behavior. No shared Curtis account, cross-company credential, browser token, fake connected state or invented provider endpoint was introduced.

## C. Database changes

Applied `0133_allow_zoom_meeting_oauth_states`: the existing service-role-only OAuth-state provider check now allows `microsoft_teams` and `zoom`. Verified the live constraint definition after applying. No table, grant, RLS policy, role, membership, existing connection or meeting record changed. The connections and meetings tables already allowed Zoom.

## D. Integration configuration and boundaries

### Microsoft Teams

- Native Microsoft Teams App User Connector is enabled, but `connector_app_user--list_clients` returned **no configured clients in this workspace**. `MICROSOFT_TEAMS_APP_USER_CONNECTOR_CLIENT_API_KEY` is absent.
- Required Microsoft delegated permissions remain `openid`, `profile`, `email`, `offline_access`, `User.Read`, `OnlineMeetings.ReadWrite`; Outlook mail access is not Teams meeting access.
- Entra redirect: `https://connector-gateway.lovable.dev/api/v1/app-users/oauth2/callback`.
- Workspace setup: [Lovable Connectors](https://lovable.dev/connectors?workspace=e62d6a48115008351407) → App User Connectors → Microsoft Teams. The existing Entra Storm Buddy Email app may be reused only after the owner adds the Teams permission and registers that client separately for Teams.

### Zoom

- Rechecked both connector catalogs: no native Zoom App Connector or App User Connector is available. The owner explicitly authorized this secure custom provider implementation.
- `ZOOM_CLIENT_ID` and `ZOOM_CLIENT_SECRET` are **absent**; `APP_USER_CONNECTION_KEY_SECRET` is present. Secret values were not read or printed.
- Production OAuth redirect and allow-list entry: `https://newlook.stormbuddy.co/api/oauth/meetings/return`.
- Official sources: [Zoom OAuth 2.0](https://developers.zoom.us/docs/integrations/oauth/), [granular scopes](https://developers.zoom.us/docs/integrations/oauth-scopes-granular/), [Users API](https://developers.zoom.us/docs/api/users/), [create-meeting workflow](https://developers.zoom.us/docs/isv/workflows/create-meeting/). Zoom documents one-hour access tokens, rotating refresh tokens, Basic confidential-client token requests, `/oauth/revoke`, `/v2/users/me` and `/v2/users/me/meetings`.
- Preview uses its own current-origin callback for safe local framing. A real preview OAuth attempt would also require that exact preview callback in Zoom's allow list; only the canonical production callback is prescribed for the live app.

## E. Verification actually run

- **47/47 focused tests passed**, then **23/23 focused tests passed again** after strict type corrections. Coverage includes exact authorization/token/refresh/revoke/profile/meeting HTTP contracts with mocked fetch, required granular scopes, latest-refresh-token storage, encryption/decryption, callback state, provider URL allowlisting, errors, schedule/timezone/duration and recipient visibility.
- **970/970 full tests passed across 128 files**.
- Latest preview build entry at 14:58:37 UTC: **build OK**. Strict property-access and provider-type errors reported by the preceding typecheck were corrected; focused tests were rerun afterward.
- Signed-in preview browser checks passed on Plan and dashboard Meet now in Modern and Workbench at 1280×1800 and 390×844: Zoom/Teams setup cards, exact owner instructions, enabled Zoom provider selection, disabled unconfigured Connect/Create actions, preserved Manual link, setup link and no horizontal overflow. Eight layout/state combinations, zero browser errors and zero Zoom/Microsoft provider requests.
- Synthetic same-origin callback returned the completion page; no code was exchanged. Mocked HTTP tests made no external calls.
- Signed-in production read-only check at `https://newlook.stormbuddy.co/dashboard/plan`: Zoom has **zero Connect Zoom buttons** and its scheduler option is disabled (old manual-link-only release); Teams Connect is disabled with the missing-client message. Zero provider requests and zero page errors.

## F. QC

- **PASS:** official endpoint/scope contract, tenant/host checks, state binding, encrypted storage, refresh/revoke/create implementation, mocked external-write contracts, full regressions, preview build, Modern/Workbench/mobile controls and production-versus-preview comparison.
- **BLOCKED:** real Zoom authorization and Microsoft Teams authorization because their owner-controlled client registrations are absent.
- **NOT VERIFIED:** actual Zoom/Microsoft consent, token exchange against a real account, provider refresh/revoke acceptance, real meeting creation or host/join behavior. No such external action was attempted.

## G. Known issues and limitations

- Zoom cannot connect until the owner configures the General OAuth app and saves both credentials. Teams cannot connect until a Teams App User Connector client is registered and linked. The UI reports these as setup requirements, not working connections.
- Actual provider acceptance cannot be inferred from URL generation, mocked responses or a clean build. No provider account is claimed functional.
- Training/sandbox behavior, QXO/ABC/SRS work, weather, supplier secrets and Workbench artwork were preserved. No email, invitation, calendar event, external meeting, consent, credential rotation, access grant or publication occurred.

## H. Breaking risks

- Refresh always replaces the stored bundle with Zoom's latest refresh token. Reconnect-required responses fail closed instead of substituting a URL.
- Zoom revocation failures keep the saved connection and show an error; already-invalid/unreadable credentials can be removed locally without claiming provider revocation.
- Meeting creation has no automatic retry. A provider success followed by a database failure tells the host to check Zoom before retrying, reducing duplicate-meeting risk.
- Existing Teams records and manual links are unchanged. The new OAuth-state constraint broadens only the two allowed provider labels and grants no client access.

## I. Release readiness

- **Preview implementation: ready for owner setup/review; not connected to a real provider.**
- **Production: not published.** The live site remains the previous Zoom manual-link-only/Teams-missing-client release. Publishing would include the accumulated unrelated Workbench, SRS, QXO, email and dashboard changes, so no task-scoped production release was made.
- The shared database now accepts Zoom OAuth states, but the old production code does not create or consume them.

## J. Exact next user steps

- **Zoom:** Open [Zoom App Marketplace → Create](https://marketplace.zoom.us/develop/create), create one General OAuth app with `user:read:user` + `meeting:write:meeting`, register `https://newlook.stormbuddy.co/api/oauth/meetings/return` in both OAuth redirect/allow-list fields, then save its credentials as `ZOOM_CLIENT_ID` and `ZOOM_CLIENT_SECRET` in Project Settings → Secrets.
- **Microsoft Teams:** Open [Lovable Connectors](https://lovable.dev/connectors?workspace=e62d6a48115008351407) → App User Connectors → Microsoft Teams and register/link the Entra client with offline access, `User.Read` and `OnlineMeetings.ReadWrite`, using `https://connector-gateway.lovable.dev/api/v1/app-users/oauth2/callback` in Entra. Do not treat the existing Outlook mail connection as completion.

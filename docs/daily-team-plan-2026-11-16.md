# A–J Development Report — Daily team Plan and Today's Briefing

Date: 2026-11-16
Preview: https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app/dashboard
Production publishing: **not performed**

## Integrated day/week Plan and scorecard increment

### A. Scope delivered
Added **Create plan for the day / Create plan for the week** to the existing Plan workflow. Weekly creation produces linked, ordered daily assignments in one Monday–Sunday series with a shared timezone, schedule, instructions, audience, territory and goals. Existing green unread leadership, blue pending-task, read and **Got it** behavior remains intact.

### B. Data and authorization
Migrations `0104_daily_plan_weekly_scorecards`, `0105_fix_daily_plan_week_start_argument` and `0106_daily_plan_series_integrity_guard` are live. They add series/week metadata, source-dated territory/goals, own-only `daily_activity_logs`, atomic `save_daily_plan_series`, and database guards for week bounds, target values and suggested-source provenance. Owner/admin have company scope; recorded sales/production managers retain managed-team scope; ordinary staff can log only their own activity. Cross-tenant access remains denied.

### C. Guided planning
The guided checklist covers territory, follow-ups, meeting/schedule, instructions, tools/materials, goals, workers and draft review/publish. Saved knock-list areas and optional NOAA MRMS zone suggestions retain their source/date and are explicitly planning aids—not damage, coverage, eligibility or outcome proof. Address suggestions remain the only coordinate source; typed areas are not geocoded.

### D. Targets and scorecards
Targets can use authorized stored-activity averages over a trailing 30-day window, or remain explicitly labeled editable assumptions rather than conversion facts. Personal and team scorecards separate **Assigned / Read / Acknowledged** from actual activity. CRM lead `created_at` and task `doneAt` values are attributed to the plan's local day; doors and visited neighborhoods come only from self-reported manual logs. Empty states say **No new leads recorded today** and **How many doors did you knock?** only from actual local-day records. No location tracking, automatic knocking detection or proof-of-work claim is made.

### E. Integration
The personal scorecard is collapsible inside the existing Briefing, with no duplicate Plan card. `/dashboard/plan` contains the guided editor and owner/manager team-progress panel. Follow-up assignments reuse the existing shared task list and save only after a successful Plan save; task persistence is not transactionally bundled with the Plan RPC and reports its own errors.

### F. Verification
- **49 focused tests passed**: 21 Daily Plan, 5 scorecard, 16 team-invite and 7 finance/task tests.
- `oj typecheck -b --noEmit`: **passed** after final edits.
- Fresh isolated production `vite build`: **passed**; existing deprecation warnings remain.
- Rolled-back live database assertions passed for two-day draft-to-publish series updates without duplicate rows, consistent goals/provenance, recipient assignment, salesperson own-only reads/writes, cross-user write denial and recorded-manager team visibility. A variable typo and an over-broad test read were found and corrected during validation.
- Signed-in browser checks passed for the weekly editor, five weekday selections, editable assumptions/stored-average option, owner review, four authorized team scorecards, Modern and Workbench presentation, and the expanded personal scorecard inside Briefing. No page errors occurred in the completed run.

### G. External actions and retained state
No real plan, notification, manual activity log, invitation, email, supplier order, purchase or production publish was performed. Final database readback found **0 retained Plan rows, 0 activity rows and 0 test fixtures**. No external storm-zone, address or supplier call was made in the browser checks.

### H. Remaining limits
No real staff account completed acknowledgement or manual logging in the browser; those permissions were tested with rolled-back database claims. No real published week was observed in the notification bell. MRMS zone suggestion retrieval, address-provider lookup and manager browser impersonation were not exercised. Scorecards can only include CRM/task records visible to the caller; they do not reconstruct missing historical events, infer appointments as completed work, or provide route optimization/location verification.

### I. Access and owner state
Curtis's signed-in owner session remained **ASSIGNED and verified**. No platform/company roles, invitation grants, paid seats or tenant memberships changed. All 16 invitation rule tests still pass.

### J. Review next
Review **Plan → Create plan for the week** and the Briefing scorecard in preview. A real authorized day/week publication and staff acknowledgement remain the final user-acceptance step before Curtis decides whether to publish.

---

## Company-owned virtual sales meetings increment

### A. Scope delivered
Added company-owned Microsoft Teams hosting and honest Zoom setup-required presentation to `/dashboard/plan`, a compact **Meet now** action to `/dashboard`, and **Join sales meeting** links inside the existing Today's Briefing. Authorized hosts can schedule a draft, create a real Teams meeting only after their own connection and explicit action, then separately publish it to the whole company, a managed team, or selected members. Instant meetings explicitly create and start through the host's Teams account. Manual pasted HTTPS links are supported separately and are never relabeled as provider-created meetings.

### B. Provider discovery and external blockers
- Microsoft Teams App User Connector support exists, but `connector_app_user--list_clients` returned **no configured workspace client**. Teams therefore remains **Not connected / Setup required**; OAuth cannot start yet. A workspace admin must register the Teams App User Connector client and Entra application, including the gateway callback `https://connector-gateway.lovable.dev/api/v1/app-users/oauth2/callback`. The server requests delegated `openid profile email offline_access User.Read OnlineMeetings.ReadWrite` and verifies the signed-in host through Microsoft Graph before saving the encrypted key. Personal Microsoft accounts are rejected; online-meeting delegation requires a work/school account.
- Zoom is **not available as an App User Connector in this workspace**, and no Zoom application registration or credentials exist. Zoom remains setup-only. Completing it requires Curtis to explicitly choose a custom per-user OAuth route and register a Zoom user-OAuth app with the required host/meeting scopes, including `meeting:write:meeting`; no shared app-wide host or invented Zoom connector was substituted.
- No provider secret was requested in chat and no connector client, account or app registration was created.

Official API constraints checked:
- Microsoft `POST /me/onlineMeetings` uses delegated `OnlineMeetings.ReadWrite`, creates a standalone online meeting, does not create a calendar event, and does not send invitations: https://learn.microsoft.com/en-us/graph/api/application-post-onlinemeetings?tabs=http&view=graph-rest-1.0 and https://learn.microsoft.com/en-us/graph/cloud-communications-online-meetings
- Zoom meeting creation requires host-user context and user-granted meeting-write scope: https://developers.zoom.us/docs/isv/workflows/create-meeting/ and https://developers.zoom.us/docs/integrations/oauth-scopes-granular/

### C. Persistence and credential security
Migration `0107_company_sales_meetings` is live. It adds service-role-only encrypted `company_meeting_connections`, expiring single-use OAuth states, `sales_meetings`, recipient rows, scoped read/manage functions, provider/manual meeting creation RPCs and audited publish behavior. Each gateway identity is deterministically scoped to authenticated user + company + provider, so one person's consent for one tenant cannot overwrite another tenant's host connection. Existing `APP_USER_CONNECTION_KEY_SECRET` encryption is reused; OAuth is blocked before code exchange when secure storage is unavailable.

Provider access tokens, `lovack_*` keys, OAuth codes and host `start_url` values are never returned to the browser or stored in meeting rows. Only the provider-returned meeting ID and `join_url` are retained. Reconnect replaces that company/host/provider key; disconnect calls the gateway before deleting the encrypted row. OAuth callback returns only a one-time code to the same-origin opener. No arbitrary redirect target is accepted.

### D. Roles, tenant privacy and Briefing
Company owner/admin can host company-wide, managed-team or selected-member meetings. Existing recorded `sales_manager` and `pm` team managers can host only for teams whose `manager_id` is their own user ID. Ordinary sales, crew and role-preview users cannot host, connect, publish or access provider-creation RPCs. Saved record-permission overrides do not grant meeting-host rights.

Staff see only published meetings for which a recipient row exists; drafts and unassigned/other-company meetings are hidden. Publishing resolves current same-company members and creates the existing in-app bell notification and audit records. Briefing join cards appear from 24 hours before start until one hour after end. There is no email or calendar dependency and no automatic calendar invitation. Assigned Briefing presentation was covered by pure visibility tests; no real staff browser round-trip was performed.

### E. Scheduling and provider behavior
The scheduler validates title, audience, HTTPS manual link, IANA timezone, valid start/end wall-clock ordering and nonexistent DST times before any provider call. Teams Graph receives UTC start/end and creates the standalone meeting. **Save provider draft** creates the provider meeting but does not notify staff; **Publish** is the separate action that exposes it to recipients. Meet now creates a one-hour provider meeting only after explicit **Create & start now**.

Provider errors return their status/body server-side and never substitute a manual URL or fake success. If Microsoft creates a meeting but the CRM save fails, the UI reports that a provider meeting may already exist and tells the host to check their calendar before retrying. There is no transactional rollback of a provider meeting or provider delete compensation; this remains a retry/duplicate-risk limitation. Calendar-event creation, external attendee invitations and recurrence are not implemented.

### F. UI integration
The collapsible **Virtual sales meetings** panel sits below team scorecards on Plan. It exposes host status, Connect/Reconnect/Disconnect, scheduler, draft/publish state and Open meeting controls. The dashboard **Meet now** button follows the existing Modern/Workbench action styling and disappears for unauthorized role previews. Briefing join links appear alongside the existing Plan/scorecard without a duplicate standalone Plan card. Loading, provider error, setup-required and empty states are explicit.

### G. Verification performed
- **54 focused tests passed**: 5 new meeting tests plus the existing 21 Daily Plan, 5 scorecard, 16 invitation and 7 finance/task tests. Meeting tests cover timezone/DST conversion, HTTPS manual-link validation, fail-closed Zoom behavior, required fields and assigned-only Briefing visibility.
- `oj typecheck -b --noEmit`: **passed** after final edits.
- Fresh isolated production `vite build`: **passed**; existing unrelated deprecation warnings remain.
- Rolled-back live database assertions passed for owner draft/publish, assigned salesperson read, draft hiding, salesperson host denial, service-role-only provider writes, manager-owned-team publish, unmanaged-team denial, cross-tenant denial and authenticated credential-table write denial. An empty managed team correctly refused publication; the fixture was corrected with a rolled-back team member and rerun.
- Signed-in browser checks passed in Modern and Workbench for both setup-required cards, disabled Teams Connect, manual-link labeling, enabled manual draft action without saving, disabled Teams Meet now creation, Sales Rep action hiding, and no page errors or OAuth popups. No create/publish mutation was invoked in the browser.

### H. External actions and retained state
No real OAuth connection, Teams/Zoom meeting, calendar event, calendar invitation, in-app notification, email, purchase, order or production publish was performed. All database fixtures, recipients and notifications were rolled back. The only persistent change is the live schema/security migration `0107`; application UI/server code remains preview-only.

### I. Remaining verification limits
No live Microsoft consent, token renewal, Graph meeting creation, reconnect/disconnect, recipient Briefing join, real published notification or Zoom flow was observed. These require the external registrations and an authorized real-user acceptance test. Provider tenant policies can still reject meeting creation after OAuth; those errors remain visible rather than being converted to success. A manual link proves only what the host pasted, not meeting existence or ownership.

### J. Owner state and next step
Curtis's existing signed-in company-owner access remained **ASSIGNED and verified**. No role, company membership, paid seat, supplier or billing grant changed. Next, a workspace admin must register the Teams App User Connector client; Zoom needs a separately approved custom OAuth registration. After those external steps and an authorized live-provider acceptance test, Curtis can decide whether to publish.

---

## Earlier Daily Plan foundation report

### A. Request and scope
Implemented Curtis's authorized **Plan** workflow for daily team marching orders and folded it into the existing **Today's Briefing** rather than adding a duplicate dashboard card. Owners/admins can manage company plans; existing sales/production managers can manage only plans for teams they actually manage. Assigned staff receive green unread leadership signals, blue pending-task signals, persisted read state, and a separate **Got it** acknowledgement.

No real marching orders were populated and no real Plan notifications, messages or emails were sent during testing. Prior teammate-invitation restrictions, tenant isolation, Modern/Workbench presentation and partner-sandbox boundaries were retained.

## B. Persisted data and server rules
Live database migrations:
- `0099_daily_team_plans.sql`: company-scoped plans, recipients and acknowledgements; grants, RLS, recipient resolution, audited `save_daily_plan` RPC and in-app notification creation.
- `0100_daily_plan_policy_recursion_fix.sql`: removed recursive plan/recipient policy evaluation without widening access.
- `0101_daily_plan_audit_status.sql`: distinct draft-created, draft-updated, published and published-update audit events.
- `0102_daily_plan_reads_and_manager_policies.sql`: per-user read state and role-scoped plan/recipient/read policies.
- `0103_daily_plan_team_manager_publishing.sql`: sales-manager/production-manager publishing restricted to their recorded teams and their own authored plans.

Plan fields include local date, start/end time, IANA timezone, meeting location, target knocking area/address, optional provider-picked coordinates, instructions, checklist, materials and company/team/selected-member audience. Publishing resolves current same-company recipients. Direct authenticated plan/recipient writes remain revoked.

Opening an assigned published plan upserts only the current user's read row. A later update makes it unread again. **Got it** writes a separate acknowledgement; an acknowledgement older than the current `updated_at` no longer counts as current, while its historical row remains available.

## C. User experience
- `/dashboard`: the existing collapsible **Today's Briefing** now contains leadership-plan rows. There is no standalone duplicate Plan summary card.
- Unread leadership instructions produce a green panel treatment, text/icon badge and **Unread · open to read** label. Assigned open tasks produce a separate blue badge and subtle panel pulse.
- Green takes precedence when both states exist, while the blue pending-task badge remains visible. Reduced-motion mode removes the pulse and leaves a steady blue outline and textual badge.
- Opening Plan marks the current version read; **Got it** remains a separate action. Updated plans require a fresh acknowledgement and identify earlier responses as not current.
- Pending-task matching accepts either the signed-in display name or email and returns nobody's tasks when identity is unavailable.
- `/dashboard/plan`: explicit **Save draft**, **Publish Plan**, and **Update published Plan** actions; staff receive assigned-plan cards and **Got it**.
- `/dashboard`: compact **Plan** action for authorized roles; Modern uses the compact button and Workbench uses the textured inline-SVG clipboard/calendar action. Sales and crew cannot publish.
- Briefing hide/show retains unread counts. Plan editor and instruction/checklist sections remain collapsible.

## D. Mapping, timezone and notifications
The target field reuses `AddressAutocomplete`. Picking a suggestion stores its returned coordinates and enables the existing Storm map link. Typing an area name stores text only and clears old coordinates; no fabricated geocoding is used. No external address lookup was made in browser tests.

“Today” is calculated independently in each plan's saved timezone, including UTC/local date-boundary cases. Impossible dates, reversed times, invalid timezones and invalid/nonfinite coordinates are rejected.

Publishing/updating creates company-scoped rows in the existing `app_notifications` bell with `/dashboard/plan` links. Drafts create no notifications. Email is not used.

## E. Authorization and tenant isolation
Owner/admin have company-wide Plan management. Sales managers and production managers can publish only to teams where `teams.manager_id` is their own user ID, cannot publish company-wide or selected-member audiences, and cannot edit another publisher's plan. Ordinary sales and crew cannot publish.

Staff can read only published plans with a current recipient row and can read/acknowledge only their own assigned plan. Cross-company plans, recipients, teams and reads are rejected or hidden. Saved record-permission overrides do not enter this authorization path.

Owner access: Curtis's existing company-owner session was **ASSIGNED and verified** in the signed-in browser. No owner, partner, company-role or platform-role grants were changed.

## F. Verification performed
- **42 focused tests passed**: 19 Daily Plan rules, 16 team-invite rules and 7 finance/task rules. Coverage includes green-over-blue precedence, updated-plan unread state, current-version acknowledgement, display-name/email task assignment, manager scope, sales/crew denial and timezone/date validation.
- `oj typecheck -b --noEmit`: **passed** after the final changes.
- Fresh isolated production `vite build`: **passed** with existing unrelated deprecation warnings.
- Latest preview compiler entry: `build OK` at `2026-11-16T18:40:28Z`.
- Rolled-back live database assertions passed for owner/admin publishing, manager-owned-team publishing, manager whole-company/other-team/other-author denial, sales denial, staff read without acknowledgement, recipient visibility, acknowledgements, notifications and cross-company isolation.
- Browser-only `TEST ONLY` response fixtures verified green-plus-blue presentation in Modern, Workbench and 390px mobile, no duplicate Plan card, no horizontal overflow, and `animation-name: none` under reduced motion. No Plan or notification mutation request occurred in those visual runs.
- Briefing hide/show preserved the unread label. A separate browser network trace observed the Plan-opening read request and no acknowledgement request; the additional intercepted read assertion was unreliable and is **not counted as a separate passing check**.

## G. External actions and production state
No real plan, read, acknowledgement, in-app notification, chat message, invitation, email, supplier order, purchase, payment, DNS change or production publish was intentionally performed. Database fixtures and their notifications were rolled back. Browser visual records were intercepted test data only.

Database migrations 0099–0103 are live. UI/server code remains preview-only until Curtis approves publishing.

## H. Verification limits and remaining product gaps
- No real staff account completed a browser acknowledgement. Staff authorization and read/acknowledgement separation were tested with rolled-back database claims; staff presentation used non-persisted browser fixtures.
- No real plan was saved or published, so a real owner/staff round-trip and actual bell receipt remain unobserved with production users.
- Address-suggestion lookup and map-coordinate selection were not externally called.
- Notifications are in-app only; email, SMS and native push are not part of this workflow.
- No recurring plans, automatic schedule generation, route optimization or automatic crew assignment was added.
- Internal chat remains unchanged: customer/project rooms and lead-linked internal-only rooms exist, but private employee direct messages and selected-staff group chats are not implemented.

## I. Invitation regression status
Migration `0098_owner_admin_only_company_access` remains intact. All 16 invitation rule tests passed again. Sales/crew remain unable to invite or grant company roles, including through saved overrides. No invitation or delivery retry was sent.

## J. Next step
Open the preview dashboard and review the integrated briefing. When Curtis is ready, an authorized manager can draft a plan, choose an authorized audience and explicitly publish it; assigned staff can open Plan and separately choose **Got it**. Production release still requires Curtis's publish approval.

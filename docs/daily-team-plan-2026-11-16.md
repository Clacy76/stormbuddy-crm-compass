# A–J Development Report — Daily team Plan and Today's Briefing

Date: 2026-11-16
Preview: https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app/dashboard
Production publishing: **not performed**

## A. Request and scope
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

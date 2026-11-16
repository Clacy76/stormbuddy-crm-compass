# A–J Development Report — Daily team Plan

Date: 2026-11-16
Preview: https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app/dashboard/plan
Production publishing: **not performed**

## A. Request and scope
Implemented Curtis's authorized owner/admin **Plan** workflow for daily team marching orders. This includes draft/publish, staff assignments, acknowledgement tracking and in-app notifications. No real marching orders were populated and no real notifications, messages or emails were sent during testing. The prior teammate-invitation restrictions were retained and rechecked.

## B. Persisted data and server rules
Live database migrations:
- `0099_daily_team_plans.sql`: company-scoped `daily_plans`, `daily_plan_recipients`, and `daily_plan_acknowledgements`; grants, RLS, recipient resolution, audited `save_daily_plan` RPC, and in-app notification creation.
- `0100_daily_plan_policy_recursion_fix.sql`: removed recursive plan/recipient policy evaluation without widening access.
- `0101_daily_plan_audit_status.sql`: distinct draft-created, draft-updated, published and published-update audit events.

Plan fields include local plan date, start/end time, IANA timezone, meeting location, target knocking area/address, optional provider-picked coordinates, instructions, checklist, materials, and company/team/selected-member audience. Drafts are owner/admin-only. Publishing resolves recipients from current company/team membership. Selected recipients must belong to the same company.

## C. User experience
- `/dashboard`: compact **Plan** action for actual owner/admin; Modern uses the standard compact button and Workbench uses a textured inline-SVG clipboard/calendar action. Sales and crew previews hide it.
- `/dashboard`: collapsible **Today's Plan / My plan** summary with today's count, schedule, owner acknowledgement totals, empty/loading/error states, and Open link.
- `/dashboard/plan`: owner/admin editor with explicit **Save draft**, **Publish Plan**, and **Update published Plan** actions; staff get assigned-plan cards and **Acknowledge Plan**.
- Plan editor sections fold without discarding entered values. Plan instructions and checklist/material sections are collapsible.
- Owner acknowledgement details list each current recipient and response. Acknowledgements from removed recipients remain historical rows but are excluded from current totals.
- Selected teammates remain selected when a plan is reopened for editing.

## D. Mapping, timezone and notifications
The target field reuses `AddressAutocomplete`. Picking a suggestion stores its returned coordinates and enables the existing Storm map link. Typing an area name stores text only and clears old coordinates; there is no fabricated or automatic geocoding. No address/provider request was made in browser tests.

“Today” is calculated independently in each plan's saved timezone, including UTC/local date-boundary cases. Start/end are local times on the saved plan date. Impossible dates, reversed times, invalid timezones and invalid/nonfinite coordinates are rejected.

Publishing or updating creates company-scoped rows in the existing `app_notifications` bell with `/dashboard/plan` links. Drafts create no notifications. Email is not used.

## E. Authorization and tenant isolation
Only actual company `owner` or `admin` roles can save, publish or update through the audited RPC. Direct authenticated plan/recipient writes are revoked. Staff can read only published plans with a current recipient row and can acknowledge only their own assigned published plan. Company account-operational checks apply. Cross-company plans, cross-company recipients and cross-company teams are rejected or hidden. Saved record-permission overrides do not enter this authorization path.

Owner access: Curtis's existing company-owner session was **ASSIGNED and verified** in the signed-in browser. No owner, partner, company-role or platform-role grants were changed.

## F. Verification performed
- **39 focused tests passed**: 13 Daily Plan rules plus 16 team-invite rules and 10 Phase 2 regressions.
- TypeScript: `oj typecheck -b --noEmit` passed after the final changes.
- Preview compiler: latest `/tmp/observability/build-errors.log` entry is `build OK` at `2026-11-16T18:26:42Z`.
- Rolled-back live database assertions passed for owner draft/publish, admin draft, salesperson denial, whole-company and team recipients, selected-recipient updates, staff draft hiding, assigned acknowledgement, acknowledgement preservation, removed-recipient access loss, per-recipient publish/update notifications, crew access and cross-company invisibility.
- Post-test read-back: zero temporary companies, zero temporary plans and zero persisted test notifications.
- Signed-in browser: Modern dashboard/editor, Workbench dashboard/editor and 390px Workbench mobile checked; validation errors shown; dashboard summary hide/show worked; no horizontal overflow, console errors or save requests.
- Sales rep preview: zero Plan controls and zero Add teammate controls; owner preview retained one Plan control; no page errors.

## G. External actions and production state
No real plan, acknowledgement, in-app notification, chat message, invitation, email, supplier order, purchase, payment, DNS change or production publish was performed. All database fixtures and notifications were rolled back. Database migrations 0099–0101 are live; the UI/server code is preview-only until Curtis approves publishing.

## H. Verification limits and remaining product gaps
- No real staff account was used for a browser acknowledgement; staff authorization was tested with database role claims in a rolled-back fixture, while the owner UI was browser-tested.
- No real plan was saved or published, so persisted owner/staff round-trip and actual bell receipt remain unobserved with production users.
- Address-suggestion lookup and map-coordinate selection were not externally called during this test.
- Notifications are in-app only; email, SMS and native push are not part of this workflow.
- No recurring plans, automatic schedule generation, route optimization or automatic crew assignment was added.
- Internal chat remains unchanged: customer/project rooms and lead-linked internal-only rooms exist, but private employee direct messages and selected-staff group chats are not implemented. Customer notes are not staff DM/group chat.

## I. Invitation regression status
Migration `0098_owner_admin_only_company_access` remains intact. The 16 invitation rule tests passed again, and sales preview still hides both Modern and Workbench invitation entry points. No invitation or delivery retry was sent and email deliverability was not retested.

## J. Next step
Open the preview **Plan** button, draft a plan, choose its audience, and explicitly publish when ready. Assigned staff can then open **My plan** and acknowledge it; the owner can review responses. Production release still requires Curtis's publish approval.

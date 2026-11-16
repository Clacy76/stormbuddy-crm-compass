# Teammate access repair and internal-chat inspection — November 16, 2026

## Result

Company invitations and member-role administration now require the signed-in user's actual company role to be `owner` or `admin`. Sales reps, sales managers, project managers, office managers, and crew cannot inherit those capabilities from a saved `role_permissions` override. The Sales Rep dashboard layout and an owner's Sales Rep preview do not render either the Modern **Add teammate** button or the Workbench hard-hat action.

The database migration `0098_owner_admin_only_company_access` is applied to the shared Lovable Cloud database. UI and server-function changes are preview-only and have not been published.

## A. Changes

- `src/lib/team-invites.ts`: added the fixed owner/company-admin capability check and the actual-role + displayed-role control-visibility check.
- `src/routes/_authenticated/dashboard.index.tsx`: gates both invitation controls by the actual role and the displayed dashboard role. Sales/crew previews therefore do not leak the controls.
- `src/components/app/TeamInvites.tsx`: independently checks the actual company role before rendering invitation creation, resend, revoke, copy-link, and invitation-history controls.
- `src/routes/_authenticated/dashboard.members.tsx`: uses the fixed role check for member-role changes, removals, invitations, and company-team administration. The permissions editor explains that overrides cannot grant invitation/member administration. Team-roster wording now says **Add existing member** to distinguish it from account invitations.
- `src/routes/_authenticated/dashboard.team.tsx`: uses the fixed role check for company-wide team administration and clarifies that owners/company administrators manage invitations. Designated team managers retain their existing ability to assign already-joined company members to their own teams; that does not create an account, send an invitation, or grant a company role.
- `src/lib/team.functions.ts`: overview, create, resend, and revoke now check the caller's actual membership role. Permission overrides are not consulted for company-member administration.
- `src/lib/team-invites.test.ts`: added concrete owner/admin, sales/crew, override, and role-preview regression tests.
- `drizzle/migrations/0098_owner_admin_only_company_access.sql`: fixed the database RPC and row-level-security gates.

All `TeamInvites` entry points were traced: Command Center, Team & Access, and Settings. The separate My Team screen assigns existing members to teams; it is not an invitation path.

## B. Reused components and safeguards

The existing `TeamInvites` dialog, hard-hat/Modern controls, company membership loader, authenticated server functions, invitation RPCs, email-bound single-use tokens, expiry, seats, sandbox behavior, and audit records were retained. No invitation acceptance, email, sender-domain, billing, supplier, or tenant-boundary code was replaced. `role_permissions` still governs ordinary application/record access; it no longer confers company-member administration.

## C. Database changes

Applied migration `0098_owner_admin_only_company_access`:

- `create_company_invite`, `resend_company_invite`, and `revoke_company_invite` require `has_company_role(company, ['owner','admin'])`.
- Invitation SELECT policy uses the same fixed role check.
- Member UPDATE/DELETE policies use the fixed role check; self-leave, owner protection, and existing owner-only owner-role grants remain.
- Authenticated execution grants remain; public/anonymous execution stays revoked.

Current role values checked before the change: `owner`, `admin`, `sales_manager`, `sales`, `pm`, `office`, and `crew`. They are text values validated by the invitation RPC, not a Postgres enum. No existing non-owner/non-admin `admin/manage` overrides were present when inspected, but the override path was open and is now closed.

## D. Integrations

No new integration, provider, credential, paid service, or external call. No invitation email or chat message was sent.

## E. Tests run

- Focused Vitest: **26 passed** across `team-invites.test.ts` and `permissions.test.ts`.
- Rolled-back live-database authorization check with one temporary company and existing identities:
  - owner invitation creation passed;
  - administrator resend and revoke passed;
  - salesperson creation failed with the owner/admin-only error even though the temporary salesperson had an effective `admin/manage=company` override;
  - crew revoke failed with the same error;
  - salesperson invitation SELECT returned zero rows;
  - salesperson attempt to change crew to admin updated zero rows;
  - administrator invitation read and member-role update passed.
- The complete temporary company, memberships, override, invitation, and audit work was rolled back. No invitation was persisted or emailed.
- Authenticated owner browser check: Modern button and Workbench hard hat were visible for Owner, both were absent in Sales Rep preview, and the owner Team & Access invitation form remained available. No page errors. Screenshots were inspected but are not included here because they contain company/user details.
- Fresh final validation in an isolated copy: `oj typecheck -b --noEmit` passed, followed by `npm run build` (Vite production build) with exit code 0. Existing deprecation warnings did not fail the build.

## F. QC

**PASS for the implemented owner/admin versus sales/crew rules and owner role-preview behavior.** A separate real salesperson browser login was not used; salesperson and crew denial was exercised directly against the live database rules instead. Administrator browser rendering was not separately logged in; administrator success was exercised at the database boundary and shares the same UI predicate as owner.

## G. Internal chat inspection — what exists and what is missing

Relevant files:

- `src/routes/_authenticated/dashboard.chat.tsx`
- `src/components/app/ProjectRooms.tsx`
- `src/components/app/RoomChat.tsx`
- `src/lib/communications.ts`
- `drizzle/migrations/0018_project_rooms_messaging.sql`
- `drizzle/migrations/0096_room_read_state.sql`

### Customer/project conversations

`/dashboard/chat` is explicitly **Customer & project chat**. It lists `project_rooms`, shows unread counts, and opens `RoomChat`. The **Internal client notes** tab saves CRM notes against a client; it is not staff direct messaging and must not be described as internal staff chat.

On a lead page, `ProjectRooms` supports a homeowner direct chat, group project rooms with invited outside participants, and a room named **Internal-only room**. The owner path is: open a lead, expand **Chat with customer & project rooms**, enter a room name, and choose **Internal-only room**. `RoomChat` implements text plus photo/PDF attachments and live inserts. No message/attachment send was performed in this inspection.

The database contained 34 `direct` customer rooms and no saved `group` or `internal` rooms when inspected.

### Staff direct messages and staff-only teams

- **Owner to one individual roofer/salesperson:** not implemented as a private staff-direct conversation. `ensure_direct_room` creates a homeowner/customer direct room, not an employee direct room.
- **Selective staff-only team group:** not implemented with staff membership selection. An internal-only room can be created from a lead, but `room_staff(room_id)` grants staff access based on company lead-view permission rather than a chosen employee participant list. It is therefore not a private owner-selected team group.
- **Independent staff-chat inbox:** not present. `/dashboard/chat` is customer/project rooms plus internal client notes.

So the current internal-room option is a lead-linked staff-visible project room, not full internal staff chat. No chat authorization or schema was changed because this request authorized inspection only.

## H. Known issues and breaking risks

- A true employee direct-message and selected-staff-group workflow remains missing, as detailed above. Implementing it requires a separate owner-approved chat change with participant-scoped authorization.
- Existing saved permission overrides may still open other admin/integration screens according to their intended record/page scope, but they no longer permit invitations, member-role grants, member removal, or invitation-history reads.
- Actual inbox delivery and real message sending were not tested and were deliberately not triggered.

## I. Release readiness

The database guard is live in the shared backend. The repaired interface and server-function checks are ready in preview after the final checks, but the published app still requires owner-approved publication. No production deployment or publish was performed.

Preview: https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app/dashboard

## J. Next action

Curtis can review Sales Rep preview and the owner Team & Access screen in preview, then approve publication when ready. A separate implementation decision is needed for private employee direct messages and selected-staff group chat.

# Sandbox Team & Seats invitation repair — November 13, 2026

## A. Changes
- Repaired sandbox entry → Settings/Admin → Team & Seats → Invite teammate → acceptance → the inviter's existing sandbox workspace.
- Authorized sandbox owners and company administrators can invite any syntactically valid email address; no QXO/ABC/SRS domain restriction is applied to team invitations.
- Invitations remain 256-bit, 64-hex-character, 14-day, single-use tokens bound to the normalized invited email and selected company role.
- Acceptance adds a new or existing confirmed user to the same company ID. It does not create another sandbox company.
- Existing production memberships and platform roles are retained unchanged. A user may belong to real companies and one sandbox; acceptance into a second sandbox is rejected.
- The acceptance page explicitly selects the invited company in the existing company preference and confirms sandbox access without claiming a paid seat or supplier account.
- Team & Seats shows real members, roles, invitation status and delivery status. Sandbox copy states that any email domain is accepted and no paid CRM seats are used. No disconnected demo invitation placeholder remains in this path.
- Email delivery remains honest: saved, sender-accepted, suppressed, failed and not-attempted are distinct states. The sandbox email template identifies an isolated training workspace.

## B. Reused components
- Reused `TeamInvites`, the authenticated team server functions, `company_invites`, `accept_invite`, company memberships and role permissions, access audit, the existing `/team-invite/$token` page and configured transactional email template registry.
- Initial `sandbox_invites` and `accept_sandbox_invite` still create isolated workspaces. They were not replaced with team invitations.
- Preserved Modern/Workbench markup and appearance controls; no new visual system or paid service was introduced.

## C. Database changes
- `0089_sandbox_same_workspace_team_invites.sql`: exempts only the audited company team-invitation workflow from the sandbox insertion block; keeps direct authenticated writes revoked; permits sandbox team invitations without live seat limits; accepts into the same company with email/role/audit checks.
- `0090_allow_existing_users_one_sandbox_team.sql`: allows an existing production/platform user to accept one sandbox team invitation without changing existing roles; prevents a second sandbox membership and keeps sandbox-only members attached to their registered company.
- Generated `src/integrations/supabase/types.ts` and Drizzle migration metadata were refreshed by the migration tool.
- No existing customer, Arturo account, production role, entitlement, supplier connection or material order was edited.

## D. Integrations and workspace safety
- QXO self-service still requires its approved domain. The new any-domain behavior applies only to an authorized sandbox admin's explicit team invitation.
- Paid, outbound and provider guards now evaluate the target company rather than treating every action by a dual-membership user as a sandbox action. This prevents sandbox membership from disabling production actions and prevents a production order from becoming a sandbox simulation.
- QXO submission, supplier connection, measurement, Stormy, voice, marketing, QBO, signing, Macy, monitoring and related guards were audited for target-company scoping.
- No invitation email, supplier request, real order, paid-seat operation, outbound communication or publication was performed.

## E. Tests actually run
- 42 focused tests passed across invitations, sandbox rules/handoff, supplier/QXO rules and permissions.
- TypeScript check passed with `bunx tsgo -b --noEmit`.
- Latest preview build log: `build OK` at 2026-11-13T01:54:12Z.
- Full suite: 86 files passed and one unrelated existing voice-billing file failed; 627 tests passed and two pre-existing voice-overage tests failed (`cycleOverageMinutes` and `cycleOverageCents`). No failure was in this invitation work.
- Thirteen authenticated temporary-fixture/browser checks passed:
  1. Two independent workspaces created through the supported SRS entry-code path. QXO shared codes remain disabled; no QXO self-service email was sent.
  2. Existing production company fixture remained separate.
  3. Wrong-email acceptance was rejected without consuming the invitation.
  4. New external-email user accepted into the same workspace as company administrator.
  5. Accepted token could not be used twice.
  6. Existing production owner joined as sales while retaining production owner membership.
  7. Existing platform super-admin role remained unchanged and did not alter the invited company role (Arturo's account shape).
  8. Sandbox sales member could not create invitations.
  9. Second-sandbox acceptance and cross-workspace member reads were rejected for an unauthorized user.
  10. Browser sign-in/acceptance selected the inviter's exact company ID.
  11. Team & Seats rendered on desktop and 390px mobile with the real invite form, no page errors and no horizontal overflow.
  12. Browser-accepted user persisted with the selected administrator role.
  13. No supplier connection or material order was created by the invitation flow.
- Cleanup verification returned zero temporary QA users, companies and entry codes.

## F. QC
- Requested sandbox invitation flow: **PASS** in preview and against the shared database.
- Whole-repository test suite: **NEEDS CORRECTION** only for the two unrelated pre-existing voice-billing assertions described above.
- Real email sender acceptance, inbox delivery and Arturo's own sign-in were **NOT VERIFIED** because testing with real recipients was prohibited. Arturo's account was inspected read-only, not used or modified.

## G. Known issues / blockers
- The app interface and server-function changes are preview-only until an owner-authorized publication. Migrations 0089–0090 are already applied to the shared/live database, but the unpublished production UI still has the older sandbox-blocking server workflow.
- A real recipient must confirm sender/inbox behavior after publication; no real invitation was sent during this task.
- Each login can join only one sandbox. A second sandbox requires a separate login or removal of the existing sandbox membership through an authorized future workflow.
- The two unrelated voice-billing tests remain red.

## H. Breaking risks
- Existing production and platform roles are preserved, but dual-membership users depend on target-company guards. All identified `denySandbox` and simulation call sites were updated and type-checked; the focused supplier/QXO/permission tests passed.
- Production seat limits still apply to production companies. Sandbox companies intentionally ignore live CRM seat limits and do not create entitlements.
- No destructive schema change, role grant, bulk account action or production-data migration occurred.

## I. Release readiness
- Preview is ready for Curtis/Arturo to review the invitation flow.
- Production end-to-end use requires an owner-authorized publish, then a controlled real-recipient delivery/acceptance check. Nothing was published in this task.

## J. Next action
- Curtis may review the preview and authorize publication when ready. After publication, invite Arturo through the real flow and verify his inbox/acceptance without creating a supplier order.

## Files changed
### Invitation path and UI
- `src/lib/team-invites.ts`
- `src/lib/team-invites.test.ts`
- `src/lib/team.functions.ts`
- `src/components/app/TeamInvites.tsx`
- `src/routes/_authenticated/dashboard.admin.tsx`
- `src/routes/team-invite.$token.tsx`
- `src/lib/email-templates/team-invite.tsx`

### Database and generated types
- `drizzle/migrations/0089_sandbox_same_workspace_team_invites.sql`
- `drizzle/migrations/0090_allow_existing_users_one_sandbox_team.sql`
- `drizzle/migrations/meta/_journal.json` and generated snapshots
- `src/integrations/supabase/types.ts`

### Workspace-specific sandbox guards
- `src/lib/sandbox.server.ts`
- `src/lib/supplier.functions.ts`
- `src/lib/qxo.functions.ts`
- `src/lib/measure.functions.ts`
- `src/lib/buddy.server.ts`
- `src/lib/crew.functions.ts`
- `src/lib/jackie.functions.ts`
- `src/lib/harborshield-sync.functions.ts`
- `src/lib/voice.functions.ts`
- `src/lib/documents.functions.ts`
- `src/lib/finance-ai.functions.ts`
- `src/lib/lead-generation.functions.ts`
- `src/lib/templates.functions.ts`
- `src/lib/payments.functions.ts`
- `src/lib/marketing.functions.ts`
- `src/lib/qbo.functions.ts`
- `src/lib/macy.functions.ts`
- `src/lib/tax1099.functions.ts`
- `src/lib/monitoring.functions.ts`
- `src/lib/storm-response.functions.ts`
- `src/lib/stormy-marketing.server.ts`

### Project notes and report
- `src/lib/AGENTS.md`
- `src/components/app/AGENTS.md`
- `roadmap.md`
- `docs/sandbox-team-invites-2026-11-13.md`

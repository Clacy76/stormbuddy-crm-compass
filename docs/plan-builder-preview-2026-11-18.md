# Plan Builder editor/preview — A–J Development Report

**Date:** November 18, 2026  
**Preview:** https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app/dashboard/plan-builder  
**Release state:** committed editor/preview work only; not published. The separately committed proposal-email upgrade remains unpublished too.

## A — Request and scope

Built an authenticated Plan Builder for room-addition and garage-extension concept drawings. Added a quick action immediately beside Create Estimate on the main dashboard, Open Plan Builder on a selected lead and beside the guided-estimate entry, recent saved plans, blank plans without a lead and later lead association.

## B — Implemented

- Connected wall drawing on a feet-based grid with endpoint snapping, 1/3/6/12-inch grid choices, orthogonal snapping, exact feet/inches wall editing, shared-endpoint dragging, existing/proposed styles, undo and an explicit Fit plan action.
- Doors, windows and garage openings attached to walls with editable width and offset. Closed planar added-area totals and dimension labels; a drawn 12 × 20 ft rectangle reports exactly 240 sq ft.
- Immutable revision history and all-or-nothing saves. Stale base revisions are rejected, and title/lead changes roll back if revision creation fails.
- Optional private PNG/JPEG/WebP/PDF underlay, first-PDF-page preview, opacity, two-point manual scale calibration, and US Letter landscape PDF at selectable page scales with dimensions, openings, areas, revision and concept-drawing disclaimer. PDF bounds include the underlay.
- Explicit review of saved-plan quantities before starting a separate estimate draft. Transferred area, wall lengths, opening counts and immutable revision provenance; prices stay zero and the guided checklist/human review still applies. Existing estimates never change automatically.
- Desktop/mobile quick actions in Modern and Workbench themes, including dark mode.

## C — Authorization and data isolation

Authenticated server functions and tenant RLS cover plans, revisions and file metadata. `concept_plan_allowed` requires proposal permission plus permission on the exact linked lead. Uploads use the private `field-photos` bucket only after server-side company/plan/lead edit authorization; signed URLs require read-authorized file rows. File signatures and sizes are checked. The atomic `commit_concept_plan` RPC rechecks old and newly linked lead access. No anonymous table or function grants were added.

## D — Verification performed

- Full typecheck passed; latest preview build log: **build OK**.
- **900/900 tests passed across 117 files**, including eight Plan Builder geometry/PDF tests, plan-estimate provenance, navigation and permissions.
- Signed-in isolated sandbox browser flow passed with no page errors: dashboard quick action → blank plan with no lead → later fictional lead association → connected 12 × 20 ft drawing → **240.00 sq ft** → garage opening → save revision 1 → PDF download (`%PDF-`) → reload/reopen with area/opening intact → review quantities → exact 240 quantity in a separate saved draft estimate.
- Selected-lead preselection, guided-estimate entry, recent-plans listing, Modern, Workbench dark and mobile quick-action checks passed. Mobile quick-action element was visually inspected; no horizontal page overflow.
- Synthetic grid underlay passed upload, two-point calibration, save/reopen as revision 2 and scaled PDF export with the underlay.
- Rollback-only database checks passed against a company where the tester was not a member and against a stale base revision. The first attempted cross-tenant check accidentally selected another company the tester genuinely owns; its test assertion correctly failed and rolled back, then the corrected non-member check passed.

## E — Fixture cleanup

Only the fictional `Audit Test Roofing — not a customer` sandbox was used. All QA plans/revisions/file metadata, draft estimates, the fictional lead and three private synthetic underlay objects were deleted. Final counts for QA plans, estimates, lead and uploads are all zero. No real customer records were used or altered.

## F — Files changed

- Database/types: `drizzle/migrations/0127_concept_plan_builder.sql`, `0128_atomic_concept_plan_saves.sql`, generated snapshots/journal and `src/integrations/supabase/types.ts`.
- Geometry/export/estimate: `src/lib/concept-plan.ts`, `concept-plan-pdf.ts`, `concept-plan.test.ts`, `plan-estimate.ts`, `plan-estimate.test.ts`, `estimate-builder.ts`.
- Server/permissions/navigation: `src/lib/concept-plan.functions.ts`, `dashboard-navigation.ts`, `permissions.ts`, `navigation.test.ts`.
- UI/routes: `src/components/app/ConceptPlanEditor.tsx`, `PlanInspectors.tsx`, `EstimateBuilder.tsx`, `src/components/app/AGENTS.md`, `src/routes/_authenticated/dashboard.plan-builder.tsx`, `dashboard.index.tsx`, `dashboard.leads_.$leadId.tsx`, `dashboard.estimates.tsx`, generated `src/routeTree.gen.ts`.

## G — Limitations and blockers

This is a concept editor, not a CAD, structural-engineering, code-compliance, permit or warranty tool. Closed-area math uses user-entered planar geometry and does not verify field dimensions or constructability. Manual underlay calibration is an attestation requiring field verification. PDF underlay preview uses page 1 only. No production browser verification was performed because publication was expressly excluded.

## H — External actions

No real measurements, emails, messages, orders, purchases, charges, role grants, customer communication, production deployment or public-site changes. No new paid provider was introduced.

## I — Production migration readiness

Migrations 0127 and 0128 applied successfully to the project's Lovable Database and generated types are current. The production UI still needs a later authorized publication of the application branch; database readiness alone does not make the feature publicly available. Publish review must include the separate already-committed proposal-email upgrade because it shares this branch.

## J — Next decision

Review the preview editor. A later release decision should explicitly cover both Plan Builder and the unpublished proposal-email upgrade, followed by signed-in production smoke checks.

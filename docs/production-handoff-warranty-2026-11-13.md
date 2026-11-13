# Production handoff and manufacturer warranty verification — November 13, 2026

## A — Requested outcome
Add a salesperson **Ready for Production** handoff to the existing CRM lead/job workspace, with customer-agreed scheduling evidence, manager review, notifications and actionable production links. Add visible manufacturer warranty verification to material ordering and the job Warranty area. Do not publish or automatically order materials.

## B — Implemented
- Lead/job header action captures install date, start time/window, IANA timezone, explicit customer agreement, notes, linked documents and readiness-checklist context.
- The shared backend stores one open handoff per company/job. A request UUID makes retries idempotent; a second submission for the same job is rejected.
- Owners and project managers receive recipient-scoped in-app notifications containing job, customer, address, salesperson, date, time/window and timezone.
- Production Schedule contains pending/approved cards with **Review**, **Open Material Order**, **Schedule**, and **Build / assign crew** links.
- Owners/authorized production managers can approve the agreed schedule or change it. Changed date/time/timezone requires customer reconfirmation. Approval does not change crew assignment, create a calendar event, or contact a supplier.
- Submission, review and notification state are persisted and audited. Sales can submit accessible jobs but cannot approve them.
- Material Order step 2 and the lead/job **Warranty** tab contain **Warranty Check**. Users select manufacturer, shingle product and intended tier, classify each actual cart line, and record compatibility and job-condition evidence.
- Missing, incompatible and unknown lines remain **Needs verification**. The best internal outcome is **Ready for manufacturer review — not an eligibility pass**. Registration remains pending until an authorized manager records an actual manufacturer confirmation/certificate reference.
- Saved checks retain the cart, classifications, conditions, findings, source URL, source version and source-verified date. Cross-company/order references are rejected by the database.

## C — Warranty audit and exact UI paths
Before this change there was no residential cart/job warranty evaluator:
- `/dashboard/commercial/$propertyId` had per-section warranty notes explicitly marked as notes only, not manufacturer registration.
- `/dashboard/leads/$leadId` → Documents supported a Warranty file category, and `/dashboard/templates` supported a warranty document type; neither evaluated warranty requirements.
- `/dashboard/materials` had no warranty-requirement check.

Now:
- `/dashboard/leads/$leadId` → header → **Ready for Production**.
- `/dashboard/production` → **Production handoff queue** → Review and action links.
- `/dashboard/materials` → choose job/order details → **Next · add materials** → **Warranty Check** below the actual cart.
- `/dashboard/leads/$leadId` → **Warranty** tab → **Warranty center** → select a saved job order where available.

## D — Manufacturer evidence
Rules are intentionally narrow and versioned. Unknown product mappings are not guessed.

- [GAF Roofing System Limited Warranty, RESWT163L 03/2023](https://documents.gaf.com/warranties/gaf-roofing-system-limited-warranty-reswt163-(3-23).pdf): three qualifying accessory categories for the implemented tier.
- [GAF System Plus Limited Warranty, RESWT162L 03/2024 legal sample](https://documents.gaf.com/warranties/gaf-system-plus-limited-warranty-reswt162-legal-sample.pdf): four qualifying accessory categories and contractor-certification verification for the implemented tier.
- [Owens Corning roofing warranty comparison](https://www.owenscorning.com/en-us/roofing/warranty): three Owens Corning component products for the implemented extended tiers; contractor/registration duties remain explicit verification conditions.
- [Owens Corning warranty registration guidance](https://warranty.owenscorning.com/pages/secure/help/HomeOwner/!SSL!/WebHelp/Claims/Register_for_Warranty.htm): property, contractor, product and proof context; preferred-tier contractor registration duties.
- [TAMKO Edge warranty chart](https://www.tamko.com/docs/default-source/the-tamko-edge/the-tamko-edge-warranty-chart.pdf?sfvrsn=aa4726a0_12): sourced accessory counts, eligible shingle families and contractor-tier distinctions.

Sources were checked November 13, 2026. They are reference snapshots in application code, not a live manufacturer rules feed.

## E — Test evidence
- Standalone typecheck: passed.
- Preview build: latest entry `build OK`.
- Focused Vitest: 26 passed across production-handoff, warranty, permission and supplier tests.
- Authenticated API checks using temporary fictional companies/jobs: **15 passed**.
  - persistence; idempotent retry; one-row verification; second-handoff denial; cross-tenant denial; owner notification content; reschedule reconfirmation; owner approval; no automatic crew assignment; unverified-confirmation denial; review-ready save; actual-reference confirmation; sales approval denial; sales submission allowed on an accessible job.
- Signed-in browser: Modern handoff dialog, job Warranty tab, Production queue, Material Order warranty evaluation and unknown-component blocking passed. No browser page errors.
- Workbench handoff dialog passed. Phone-width checks had no horizontal overflow.
- UI testing did not save a customer change, material draft or supplier order. API fixtures and their notifications/audits were removed; residual QA company/handoff/assessment counts are 0/0/0.

## F — Changed files
New:
- `src/lib/production-handoff.ts`
- `src/lib/production-handoff.test.ts`
- `src/lib/production.functions.ts`
- `src/lib/warranty.ts`
- `src/lib/warranty.test.ts`
- `src/lib/warranty.functions.ts`
- `src/components/app/ProductionHandoffDialog.tsx`
- `src/components/app/ProductionQueue.tsx`
- `src/components/app/NotificationBell.tsx`
- `src/components/app/WarrantyCheck.tsx`
- `src/components/app/JobWarrantyCenter.tsx`
- `drizzle/migrations/0085_production_handoffs_and_warranty_checks.sql`
- `drizzle/migrations/0086_warranty_tenant_and_confirmation_guards.sql`
- `drizzle/migrations/0087_allow_company_cascade_preserve_last_owner.sql`
- `drizzle/migrations/0088_production_notification_visible_job.sql`

Updated:
- `src/lib/job-workspace.ts`
- `src/routes/_authenticated/dashboard.leads_.$leadId.tsx`
- `src/routes/_authenticated/dashboard.production.tsx`
- `src/routes/_authenticated/dashboard.materials.tsx`
- `src/routes/_authenticated/dashboard.tsx`
- `src/integrations/supabase/types.ts` (generated)
- `roadmap.md`

## G — Security and data behavior
- New rows carry company identity. Job accessibility is checked with existing CRM owner/assignee permission rules.
- Review requires schedule-edit or job-approval authority; sales submission alone does not grant approval.
- Notifications are readable only by their recipient; direct notification creation/deletion is not granted to ordinary users.
- Handoffs and assessments use audited security-definer RPCs; ordinary authenticated users have read-only table access.
- Warranty registration cannot be marked manufacturer-confirmed for a needs-verification assessment or without a reference.
- Migration 0087 preserves last-owner protection while allowing a parent company deletion to cascade. Ordinary last-owner demotion/deletion remains blocked.

## H — Remaining live blockers and limits
- No manufacturer API or normalized supplier-SKU/product mapping is connected. Users must verify exact cart products and contractor conditions against current manufacturer evidence; unknowns cannot pass.
- No warranty is registered by StormBuddy. Recording a reference is a manual attestation after confirmation received outside the app; no certificate is fetched or validated with the manufacturer.
- In-app notification was tested. Email/push notification was not added or tested.
- The handoff does not automatically create a calendar/crew assignment. Those existing workflows remain separate, deliberate actions.
- Supplier credentials, account setup and submission blockers are unchanged; no supplier order was submitted.

## I — Deployment state
Database migrations 0085–0088 are applied to the shared backend. UI is preview-only and **not published**. Owner approval is pending for any release.

## J — Owner review
Implementation is assigned for Curtis's preview review. No owner/role grants were changed. Publish remains pending; no charges, emails, outbound communications or supplier orders occurred.

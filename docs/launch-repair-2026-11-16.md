# StormBuddy CRM launch repair — November 16, 2026

## Release state

**Preview/UI changes are not published.** The support database migration is live in the shared Lovable Cloud backend. No production deployment, external order, customer invitation, Daily Team Plan publication, phone call, purchase, charge, email, supplier connection, or real support request was made.

Existing customer records, prices, formulas, supplier separation, Modern/Workbench styling, role overrides, weather provenance, measurement provenance, and isolated partner sandboxes were preserved. No records were deleted. Five exact legacy fictional commission rows remain unchanged in storage but are hidden from live-company screens pending owner review.

## A. Request and acceptance criteria

Audit the actual CRM first, preserve working features, repair concrete launch defects, inventory the requested product areas, enforce tenant/role boundaries, distinguish real from sandbox/provider-dependent behavior, and report evidence without claiming deployment, delivery, accuracy, or external success.

## B. Concrete repairs completed

### Access, invitations, and partner administration

- Kept company invitation creation, resend, revoke, invitation reads, and company-role administration restricted to actual company owners/admins. Saved permission overrides do not turn sales/crew users into company access administrators.
- Kept platform-owner/super-admin authorization separate from company roles; no blanket admin bypass or new role grant was added.
- Fixed partner-admin copied invitation links to use the canonical `https://newlook.stormbuddy.co` origin instead of the browser/preview host: `src/lib/platform-admin.ts`, `src/routes/_authenticated/super-admin_.admins.tsx`.
- Existing evidence: migration `0098_owner_admin_only_company_access`, `src/lib/team.functions.ts`, `src/components/app/TeamInvites.tsx`, and 16 focused invite tests.

### Daily Team Plan, Where to Knock, and report cards

- Corrected the visible owner title, empty state, and page metadata to singular **Daily Team Plan** in `src/components/app/DailyPlan.tsx` and `src/routes/_authenticated/dashboard.plan.tsx`.
- Verified the existing editor embeds the actual **Where to Knock** selector and carries area/source context; it is not a second standalone territory tool.
- Rechecked the existing own-only manual doors/calls/areas, CRM-derived leads/follow-ups, company-local date handling, target-versus-actual calculations, unknown-versus-zero distinction, manager scope, and owner Daily Report drill-downs in `src/lib/daily-plan.functions.ts`, `src/lib/plan-scorecard.functions.ts`, `src/components/app/PlanScorecards.tsx`, and `src/components/app/DailyBriefing.tsx`.
- No plan, recipient notification, acknowledgement, or activity entry was saved.

### Production handoff and materials

- Added a direct **Open Material Order** action for an existing persisted handoff, linked to its job: `src/components/app/ProductionHandoffDialog.tsx`.
- Removed the legacy client-only “Handed off to production” success path. Production completion now requires an approved persisted handoff.
- Signature and measurement checklist completion now use actual signed-document/measurement evidence rather than job existence or client-only success: `src/components/app/SalesWorkflow.tsx`, `src/routes/_authenticated/dashboard.leads.tsx`.
- Legacy job creation now waits for durable job storage, reports a partial lead-status failure honestly, and directs the user to **Ready for Production** for the agreed install date: `src/routes/_authenticated/dashboard.leads_.$leadId.tsx`.
- Existing handoff behavior remains: customer-agreed install date/window/timezone, consent/notes/documents, tenant and role checks, owner/production-manager review, audit/deduplication, pending confirmation, rescheduling reconfirmation, and no automatic order or crew assignment.
- The tested live company had no handoffs, so the job-specific material link was source/route-verified but not clicked from a real handoff.

### Stormy and CRM persistence

- Added `saveRecord` to `src/components/app/CrmContext.tsx` so an action can confirm durable storage before announcing success.
- Stormy appointment create/reschedule now waits for that save, returns an honest failure when storage fails, and only then updates UI/success state: `src/components/app/Stormy.tsx`.
- Removed the “demo” label from the real lead CSV filename.

### Weather, hail, and location

- Confined simulated hail controls and simulation callbacks to sandbox companies; switching companies clears simulation: `src/components/app/StormWatch.tsx`, `src/routes/_authenticated/dashboard.storm.tsx`.
- Replaced the hardcoded sample-office forecast location with the selected company’s actual saved home coordinates: `src/routes/_authenticated/dashboard.index.tsx`.
- Preserved the distinction between RainViewer precipitation, SPC observed reports, NWS warning polygons, and NOAA MRMS modeled hail estimates. No hail path, damage, accuracy, or measurement equivalence was invented.
- The signed-in real-company screen showed zero simulation buttons and zero “Sample office” labels. External weather freshness/accuracy was not independently measured in this repair.

### Accounting and fictional records

- Rewired the 1099 center from fixture expenses/payables/people to the selected company’s actual ledger: `src/lib/tax1099.ts`, `src/components/app/TaxCenter1099.tsx`, `src/lib/tax1099.functions.ts`, `src/routes/_authenticated/dashboard.accounting.tsx`.
- Linked payable/expense records avoid double counting. Unknown payment methods remain unclassified and are excluded from both 1099-NEC and 1099-K rather than guessed as ACH/check/card.
- Every tax-center server operation now requires and verifies an explicit company ID.
- Browser inspection then exposed five legacy fictional commission rows in a real company. Added exact fingerprint detection in `src/lib/phase2.ts`; live companies hide only exact matches while preserving the rows unchanged. Sandbox training rows remain available.
- The owner now sees an explicit warning that five exact legacy sample commissions are hidden for owner review, and “No real commission records” when appropriate. No approval/assignment action is offered for the hidden samples.

### Support, help, and manuals

- Replaced the real-company support dead end with persistent tenant-scoped requests, replies, status, private staff notes, requester/company-owner-admin/platform-super-admin visibility, and a Super Admin queue.
- Added migration `0109_live_company_support_tickets.sql` and `src/lib/support.ts`, `src/lib/support.functions.ts`, `src/components/app/SupportInbox.tsx`, `src/routes/_authenticated/super-admin_.support.tsx`.
- Real-company **Ask StormBuddy** escalation now creates a saved support request; sandbox support remains explicitly fictional training: `src/components/app/SupportWidget.tsx`, `src/routes/_authenticated/dashboard.support.tsx`.
- Staff replies use in-app notification records, not email. The UI says no email is sent.
- Added the Super Admin support navigation link. All seven bundled guide PDFs under `public/docs/` were present; no missing manual asset was found.

## C. Full capability inventory

| Area | Status | Implementation evidence | Remaining limit/blocker |
|---|---|---|---|
| Core CRM | Implemented with repairs | `CrmContext.tsx`; company-scoped `crm_records`; lead/job routes | Real customer workflow was not mutated during validation |
| Stormy action assistant | Partial | `Stormy.tsx`, `buddy.server.ts`, `stormy-skills.ts`; durable appointment repair | Not every tool/provider/voice path was exercised end to end |
| Jackie phone workflows | Partial | `phone-admin.functions.ts`, Twilio webhook/server modules, `outbound.functions.ts` | Live dialing/campaign provider enablement and legal gates; no calls made |
| BuddyScope/measurement | Partial/provider-dependent | `roof-measure.functions.ts`, `RoofMeasure.tsx`, saved trace/report modules | Provider rights/browser-key limitations; no accuracy or matching-scope claim |
| Macy supplements | Partial | `macy.functions.ts`, `macy-rules.ts`, supplements tables | Paid writer/provider approval and adjuster email-push remain unavailable |
| Weather/storm swaths | Implemented, data-dependent | `StormMap.tsx`, `StormWatch.tsx`, `hail.functions.ts`, MRMS ingest | External feed availability/freshness varies; no accuracy certification |
| Canvassing | Implemented/consolidated | `/dashboard/canvassing` redirect, Storm Center `KnockFinder` | No automatic door/knock or location claim |
| Daily Team Plan | Implemented in preview | `DailyPlan.tsx`, `DailyBriefing.tsx`, `daily-plan.functions.ts`, migrations 0099–0106 | Real staff publish/read/acknowledgement not performed in this repair |
| Rep report cards/owner Daily Report | Implemented in preview | `PlanScorecards.tsx`, `plan-scorecard.functions.ts` | Manual activity remains self-reported; no GPS/call-completion inference |
| Proposals/e-sign | Implemented | `ProposalBuilder.tsx`, `documents.functions.ts`, `/sign/$token` | No real customer signature/invite sent in this repair |
| Production/install handoff | Partial but functional | `ProductionHandoffDialog.tsx`, `ProductionQueue.tsx`, `production.functions.ts` | No real handoff submitted; material action not clicked from an existing row |
| Crews | Implemented | `dashboard.crews.tsx`, crew-token portal/server functions | No external crew invitation or portal acceptance tested |
| QXO/ABC/SRS materials | Partial/provider-dependent | `dashboard.materials.tsx`, `supplier.functions.ts`, supplier adapters | Genuine credentials/catalog/connection required; SRS remains configuration-blocked |
| Warranty guidance | Partial | production/warranty guidance and reference-capture modules | Manufacturer confirmation/API/certificate validation unavailable |
| Financial tools/1099 | Partial with repairs | `stormy-finance.ts`, `TaxCenter1099.tsx`, `tax1099.functions.ts`, QBO modules | Payment-method capture incomplete; electronic filing intentionally unconnected |
| HarborShield | Partial/fail-closed | HarborShield contract/adapter, consent/property/outbox modules | Outbound sync remains held without verified deployment configuration |
| University | Partial/external | `dashboard.academy.tsx` embedded academy route | External runtime availability/progress synchronization not established |
| Marketing | Partial/provider-dependent | Marketing Center, `marketing-mail.server.ts`, signed-credit entitlement path | No live campaign send/provider acceptance tested |
| Support | Implemented in preview; backend live | `SupportInbox.tsx`, `support.functions.ts`, migration 0109 | No email notification; platform reply notification not browser-tested |
| Team/partner access | Implemented with provider/delivery limits | team/platform invite functions, owner approval routes, migrations 0069/0098 | Inbox delivery is not proven by provider acceptance; no invite sent |

## D. Validation evidence

### Automated tests

`bunx vitest run` completed **11 files, 92 tests passed, 0 failed** covering:

- support validation/private-note rules;
- tax ledger linkage, deduplication, and unknown payment methods;
- exact fictional commission fingerprints;
- canonical platform/team invitation origins and role rules;
- Daily Team Plan and scorecards;
- production handoff;
- supplier status/catalog rules;
- weather/storm activity and sandbox simulation;
- existing phase-2 money/scheduling rules.

The final preview harness entry at **2026-11-16T20:01:21Z** reported **build OK**. Earlier support null/optional-type errors were corrected and are absent from the final entry.

### Signed-in browser checks

Used the available authorized owner session at `http://localhost:8080`; no form that creates or publishes data was submitted.

- Daily Team Plan heading and editor loaded; **2. Where to Knock, storm source & goals** rendered once.
- Real-company Support new-request dialog opened and cancelled; platform support queue loaded empty with no sample tickets.
- 1099 Center loaded the real empty ledger; five exact legacy samples were hidden; Dana Whitfield sample rows visible: **0**.
- Real-company hail simulation buttons: **0**; sample-office labels: **0**.
- Production handoff queue and Administrator Access screen loaded.
- Browser page errors: **0**; same-origin HTTP failures: **0** on tested screens.

### Rolled-back database authorization check

A transaction used an existing real company owner to create a temporary support request, add private/public replies, read them back, and verify another company was rejected. The transaction was rolled back. Final readback: **0 retained validation tickets and 0 retained validation messages**. No real support notification/email was sent.

## E. Security and tenant isolation

- New support reads use authenticated server functions and database RLS. Requesters, their company owners/admins, and platform Super Admins have defined access; direct authenticated table writes are revoked.
- Support creation/reply operations are security-definer functions with explicit membership/requester/staff checks, sandbox denial, validation, and private-note/status restrictions.
- Platform support aggregates load only after `is_super_admin`; company ownership alone is not platform administration.
- No cross-project credentials, blanket service-key access, impersonation, supplier sandbox bridging, role changes, or destructive record deletion was introduced.

## F. Integration and delivery state

- QXO/ABC/SRS: no provider call or order. Real-company states fail closed when genuine connection/catalog configuration is absent; samples remain sandbox-only.
- Gmail/Outlook, Zoom/Teams, Twilio, QuickBooks, marketing, HarborShield, manufacturer, and academy states were inventoried but not newly connected or live-tested.
- Team email acceptance/delivery was not retested and no email was sent. Provider acceptance must not be represented as inbox delivery.
- Support is in-app only and explicitly says no email is sent.

## G. External blockers and owner decisions

1. Supplier production catalog/auth/order use needs each company’s genuine authorized connection; SRS also needs its missing implementation/configuration.
2. BuddyScope browser rendering/rights and any matching-scope accuracy claim need provider setup and evidence.
3. Jackie live dialing needs the existing provider/legal enablement gates; outbound campaign dialing remains disabled.
4. Teams needs the workspace per-user connector client/Entra delegated meeting registration; Zoom needs an explicit custom-OAuth decision/app registration.
5. HarborShield outbound sync needs verified target configuration before held items can send.
6. Electronic 1099 filing needs Curtis’s approved paid provider; none is connected.
7. Five preserved legacy sample commission rows need an owner decision if permanent deletion is ever desired; no deletion was performed.
8. Arturo’s intended exact login still requires Curtis’s confirmation where the two previously documented addresses differ; no account merge or grant was made.
9. UI/server changes require Curtis’s approval before publishing to `https://newlook.stormbuddy.co`.

## H. Not verified in this repair

- Real invitation delivery/inbox acceptance, customer e-sign, staff Plan acknowledgement, production submission, material order, phone call, supplier OAuth/catalog response, paid Macy generation, marketing send, QuickBooks sync, HarborShield delivery, academy runtime, or manufacturer registration.
- Every Stormy tool and every role’s full browser journey.
- Real handoff-row **Open Material Order** click, because the inspected company had no handoff.
- Weather/measurement accuracy, deliverability, external uptime, or production deployment.

## I. Release recommendation

Use the preview for owner acceptance of the repaired screens. Preserve the live support migration and existing access guards. Do not publish until Curtis approves; after approval, recheck the canonical domain, owner/admin versus sales/crew access, a controlled support request/reply, and provider-specific setup separately.

## J. Immediate user-facing result

The preview now has durable Stormy appointment saves, evidence-based sales/production progression, real-company support requests, sandbox-only hail simulation, company-specific forecast location, canonical partner invite links, real-ledger 1099 totals, and no visible exact legacy sample commissions. Nothing was published or sent.

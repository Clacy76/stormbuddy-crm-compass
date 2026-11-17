# Guided estimate checklist — A–J Development Report

## A. Owner request
Curtis required Create Estimate to be a guided required checklist, not a blank builder or proposal redirect. Drafts save anytime and resume exact progress; applicable completion checks and explicit human review are server-enforced before proposal conversion. Standing production authorization applies. Billing work remains preserved.

## B. Root cause
The first estimate implementation provided a separate draft table and editor, but all fields appeared together and proposals required only the existing money-transfer check. It had no contextual checklist, evidence confirmation, final reviewed state or server completion gate. Stormy could open the estimate page but not the selected lead's checklist.

## C. Implemented workflow
1. **Customer & scope:** authorized lead/job display, title, trade, retail/insurance/other context. Insurance reference or unavailable explanation is required only for insurance-related work.
2. **Measurements:** saved authorized source/date references, in-CRM measurement link, manual verified source/date entry, or explained N/A. The user must explicitly confirm reviewed quantities.
3. **Work & photos:** known damage/planned work and internal notes. Photos are optional by default; attached photos must belong to the lead, and unavailable applicable photos require an explanation.
4. **Materials:** editable descriptions/specifications, confirmed quantities, units, material/labor prices and material waste. Material N/A requires an explanation.
5. **Labor & costs:** labor prices or explained N/A; tear-off, disposal, access, permits and other costs each require Included or N/A. Included decisions name the line/arrangement; N/A creates no charge.
6. **Pricing & tax:** markup, discount, applicable tax or explained N/A. A zero total requires a legitimate explanation.
7. **Final review:** assumptions/exclusions, exact missing-item guidance, totals and an explicit human-review checkbox.

Back/Next and direct step navigation do not discard work. Save draft & progress works with incomplete steps and restores the exact step and fields. Mobile uses a horizontally scrollable step list and one visible step panel rather than one long form.

## D. Server controls
- Migration `0121_guided_estimate_completion.sql` adds `reviewed_by`, `reviewed_at`, `review_note`, and `draft`/`completed` states.
- `estimate_completeness` mirrors contextual mandatory checks and money totals.
- Authenticated direct updates cannot set completed status; the audited `complete_estimate` RPC rechecks permission, lead scope, checklist, saved measurement/photo ownership and explicit review.
- Editing a completed estimate returns it to draft and clears review; completed details cannot be silently changed.
- `proposal_estimate_guard` accepts only a complete reviewed estimate for the same lead/company with a complete checklist.
- Existing proposal-scoped RLS and lead/job authorization remain intact. No platform role or membership changed.

## E. Stormy
`findLead` + `openEstimate` opens the selected authorized lead's shared checklist. The prompt requires asking only for missing facts and prohibits invented measurements, damage, prices, tax, coverage or warranty. Stormy has no estimate-completion or estimate-to-proposal tool and cannot send, sign, invoice or charge.

## F. Actual checks
- Typecheck passed; preview builds reported `build OK`.
- Full suite: **850/850 tests across 111 files** passed.
- Nine estimate tests cover math, no invented quantities/prices, exact transfer/rounding, initial incompleteness, exact step state, contextual N/A/manual measurements, optional photos, insurance/photo explanations and zero-total explanation.
- Rolled-back database fixture verified direct completion rejection, incomplete RPC rejection, successful reviewed completion, one linked proposal, completed-edit rejection, forced redraft and draft proposal rejection.
- Isolated preview browser verified incomplete draft save and disabled proposal, exact Materials-step resume, all seven completed checks, explicit review, server completion, mobile layout and exact **$2,002** proposal transfer. Zero page errors.

## G. Data and external actions
Only clearly named isolated QA lead/job/estimate/proposal fixtures were used. Preview estimate/proposal fixtures were removed. No real customer communication, email, signature request, invoice, payment, provider measurement, access change or production customer record was created. Signed sandbox billing activation was not altered.

## H. Limitations
- Manual measurements and N/A explanations are user attestations; the server validates presence and context, not physical accuracy.
- Saved measurement/photo ownership and lead scope are verified, but the CRM does not judge damage, coverage, tax exemption, permit law or warranty eligibility.
- Materials/company catalogs are not auto-priced; no price is invented. Stormy opens/guides rather than silently filling or finalizing.
- Proposal creation remains a separate explicit action; sending/signing stays in the existing proposal/document workflow.

## I. Production status — LIVE and verified
Published under Curtis's standing authorization. The first two production checks reached the prior editor while deployment propagated; the next full check passed at `https://newlook.stormbuddy.co/dashboard/estimates`.

Live evidence: incomplete draft saved with proposal disabled; exact Materials-step progress resumed; all seven steps completed; explicit human review and server completion passed; mobile checklist rendered; proposal 34 preserved the exact **$2,002** total; zero page errors occurred. Final cleanup confirmed **0 QA CRM records, 0 QA estimates and 0 QA proposals**. The existing isolated billing company retained exactly one owner membership and one sandbox entitlement. No real customer data or external action was created.

## J. Owner action
No owner setup is required for the checklist itself. Use **Create Estimate**, select a lead, save/resume freely, complete applicable items and explicitly review. Only then does **Create Proposal from Completed Estimate** become available.

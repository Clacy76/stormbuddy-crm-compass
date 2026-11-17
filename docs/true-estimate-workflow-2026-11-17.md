# A–J Development Report — True estimate workflow

**Owner request:** Curtis Lacy, November 17, 2026  
**Release commit:** `7907961`  
**Production target:** https://newlook.stormbuddy.co/dashboard/estimates

## A. Root cause

“Create Estimate” was a navigation label pointing to `/dashboard/proposals`. The proposal page offered only a proposal list or a link back to leads. The sole builder inserted directly into `proposals` and rendered signature lines. Estimate and proposal were therefore being treated as the same saved document. There was no estimate schema, draft reopen/edit state, selector continuation into an estimate builder, or estimate-to-proposal handoff.

## B. Implemented user workflow

1. Choose **Create Estimate** from the dashboard, Create menu, Estimates navigation, or lead workflow.
2. Pick an existing lead; a lead-scoped link skips the picker.
3. The builder opens immediately with the selected customer/property and matching same-address job when present.
4. Start roof replacement, roof repair, siding replacement, or a custom exterior estimate.
5. Use saved roof/siding quantities when present, review saved exterior/roof-line provenance, or open the existing CRM measurement tools. No standalone BuddyScope checkout is introduced.
6. Edit descriptions, quantities, units, material price, labor price, waste, markup, discount, and tax.
7. Save a draft to the same lead/job; reopen and edit it from Estimates or the lead workspace.
8. Optionally choose **Create Proposal from Estimate**. Customer review, email, and signing remain separate person-driven steps.

## C. Draft-only data model

Migrations `0119_create_draft_estimates` and `0120_enforce_estimate_lead_scope` add:

- a separate `estimates` table with `status='draft'` enforced by a check constraint;
- company, lead, optional job, creator, details, and timestamps;
- existing proposal permission scopes through `row_allowed`;
- same-company lead/job validation using `crm_records.rec_id`;
- own/assigned/team/company lead-scope enforcement;
- immutable company, creator, and lead on edit;
- optional `proposals.source_estimate_id`, checked for the same company and lead.

The new table grants no anonymous access. Company administrators do not gain proposal access merely from their admin role. No platform role or membership changed.

## D. Estimate math and honesty

`src/lib/estimate-builder.ts` keeps money math pure and tested:

- line total = quantity × (material unit price + labor unit price);
- waste applies to material only;
- markup applies to line items plus waste;
- discount precedes tax and is capped at subtotal;
- proposal transfer preserves scope lines, subtotal, tax, and total exactly;
- material waste and markup appear as explicit proposal allowances;
- internal estimate notes do not transfer into customer-facing proposal copy.

Missing roof/siding measurements leave replacement quantities at zero. Prices default to zero. No measurement, price, accuracy, or paid entitlement is invented.

## E. Entry-point and progress repairs

- Added `/dashboard/estimates` with unique metadata and proposal-based page permission.
- Added Estimates to canonical navigation and permission tests.
- Dashboard and Create-menu shortcuts open the selector directly.
- Lead Sales Workflow tracks Draft estimate and Proposal separately.
- Lead roadmap adds a real estimate milestone before Proposal.
- Lead workspace lists and reopens saved estimates separately from proposals.
- Stormy estimate/quote/bid intent opens Estimates and never calls `createProposal`; proposal intent remains separate.

## F. Automated evidence

- Focused final run: 35 tests passed across estimate math, workflow, AI routing, and navigation.
- Full release suite: **846/846 tests passed across 111 files**.
- Typecheck passed.
- Latest preview builds report `build OK`.
- Basic security checks completed with no issues found; this was not deep code analysis.
- `git diff --check` passed.

## G. Rolled-back database verification

Temporary records verified all of the following, then rolled back:

- draft save and edit;
- proposal source linkage;
- signed estimate status rejected;
- cross-tenant lead rejected;
- own-scope salesperson prevented from estimating another owner's lead;
- temporary QA event/company records removed.

## H. Isolated preview browser verification

Using only the labeled sandbox company `Audit Test Roofing — not a customer` and a temporary QA lead/job:

- lead search and Start estimate opened the builder;
- no-measurement behavior kept quantities/prices honest;
- selected job `QA-ESTIMATE-JOB-20261117` persisted;
- material $1,000 + labor $500 + waste $100 + markup $320 produced subtotal $1,920;
- discount $120 and 10% tax produced $1,980;
- saved draft reopened with the same values;
- edited discount $100 produced $2,002 after reload;
- mobile editor rendered without page errors;
- explicit transfer created proposal 29 with the exact $2,002 total and source estimate link;
- estimate remained `draft`; zero signing documents were created;
- zero page errors and zero same-origin HTTP errors occurred.

The temporary draft/proposal were then removed so the same flow could be repeated on production. No email, charge, measurement provider call, or real customer record was used.

## I. Production status — LIVE and verified

Publish was requested under Curtis's existing authorization. The first live check returned the prior release's app-level 404; after deployment completed, the same production browser flow passed at `https://newlook.stormbuddy.co/dashboard/estimates`.

Production evidence:

- selector opened the new builder for the isolated sandbox lead;
- saved draft `47825d8a-3b14-4d7c-bb7d-9c888d8f1d70` reopened and edited correctly;
- desktop and mobile editor checks passed;
- explicit transfer created proposal 30 with source estimate link and exact $2,002 total;
- estimate stayed `draft`, linked to the QA job, with zero signing documents;
- zero page errors and zero same-origin HTTP errors occurred;
- final cleanup left 0 QA proposals, 0 QA estimates and 0 QA lead/job records;
- the previously verified billing company still has exactly 1 owner membership and 1 sandbox entitlement.

No production customer data, email, charge, access grant, or real measurement was created.

## J. Current limitations

- The editor supports roof, siding, wall, and roof-line references already saved in the CRM; it does not invent quantities for unsupported exterior systems.
- Saved-measurement prefill uses the latest completed roof measurement and latest siding rows per structure. Manual review remains necessary.
- Proposal transfer combines each line's material and labor into one customer unit price and shows waste/markup as separate allowances.
- Creating a proposal does not send email, create a signing request, invoice, payment, or signed contract.
- Stormy opens the estimate tool but does not enter estimate prices or perform the proposal transfer itself.

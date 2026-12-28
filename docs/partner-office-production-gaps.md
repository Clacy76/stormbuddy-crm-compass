# Partner Office: what a live version still needs

Status December 28, 2026: `/partner-office` is a sample-data walkthrough that only a server-verified platform super admin can open, on every address. Data, roles and permissions are simulated in the browser and reset on reload. None of the items below exist yet; each needs Curtis's approval before work starts.

| Area | Demo today | Needed before real use |
| --- | --- | --- |
| Partner accounts | "View as" picker | Provider organizations and staff roles enforced by the database, verified invitations, revocation, audit history |
| Job sharing | In-memory consent flag | Per-job grants made by the contractor, enforced by database rules, with expiry and withdrawal tests across companies |
| Logo and profile | Local picture and text | Private storage with server-side type, size and signature checks; saved provider profile |
| Service invoices | One sample per job, simulated paid flag | Saved invoices with unique numbering, server-checked approved quote and totals, contractor view, void/credit/revision history, sales-tax review |
| Payment | None | Decision on provider-direct payment. StormBuddy must not hold this money |
| Correspondence | Unsent drafts | Provider-owned verified sender, recipient checks, one-send protection, delivery records, contractor-visible copy |
| Insurer contact | Unverified demo entries | Legal review by state, stored signed policyholder authorization, license verification and expiry, automatic lock on withdrawal. No claim negotiation or submission by StormBuddy |
| Documents | File names only | Shared-file access per job, expiring links, access log |
| Referrals | 20% / 25% illustration | Signed agreement, billing source of truth, payout and tax handling |

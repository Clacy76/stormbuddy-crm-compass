# Storm Buddy accounting audit for DealerIQ DMS reuse (read-only)

No code, data, settings or deployment were changed. Evidence comes from this project's code and the live table list. I did not search other projects for a dedicated accounting system.

## Bottom line
Storm Buddy is **not a general ledger**. Its operating books are one JSON document per company (`company_records`, kind `books`, via `useCompanyRecord` in `src/routes/_authenticated/dashboard.accounting.tsx`). Integrity rules run in the browser, and QuickBooks Online is the system of record for real accounting. DealerIQ can reuse the patterns, but not a ledger engine, because none exists.

## Capability matrix
| Area | Status | Evidence |
|---|---|---|
| Chart of accounts / GL | Missing | No account or journal tables. QBO accounts can only be mapped as references (`qbo_mappings`, `SUPPORTED_SYNC` in `src/lib/qbo.ts`) |
| Balanced double-entry enforcement | Missing | No debit/credit model and no database balance constraint |
| Journal posting / reversals | Missing | `UNSUPPORTED_SYNC` explicitly excludes journal entries |
| AR invoices / payments | Partial | Invoice and payment arrays live inside the `books` JSON. "Record payment" (line 146) is a client-side state edit gated by `canApprove(role)` in the UI, with no payment table |
| AP / bills | Partial (UI) | `payables` array in the same JSON. Its "Review payments" button only shows a message. QBO bill export is listed as unsupported because the "expense ledger is sample data" |
| Expenses | Partial | Duplicate-cost check (`findDuplicateExpense`, `src/lib/finance-data.ts`) runs in the browser only |
| Bank reconciliation | Missing | Nothing in the code or schema |
| Period locks / month-end close | Missing | Nothing in the code or schema |
| Audit trail | Partial | `ledger.audit` is a JSON array the client writes itself, so it can be edited. The real database audit tables cover other areas: `commission_audit`, `access_audit`, `qbo_sync_events` |
| Commissions | Working backend | `commissions` table with RLS (owner/office or the linked rep), `log_commission` trigger, `commission_audit`, `flag_commission`. Math in `src/lib/phase2.ts` with tests |
| Payroll | Partial | `people` and compensation types are in the JSON, with a `canSeePayroll` gate. No pay runs, withholding or tax deposits |
| 1099 | Partial / working | `contractor_tax` table, `src/lib/tax1099.ts` and tests, `TaxCenter1099.tsx` (sums real ledger rows). External filing is not connected |
| Job costing / job P&L | Partial | `dashboard.job-profit.tsx` reads `company_records` `job_costs`, which falls back to a seed (`jobCostSeed`). Profit math is in `phase2.ts` and tested |
| P&L / balance sheet / cash flow | P&L and cash forecast only | KPI totals and a 30-day net-cash estimate (lines 186–280). No balance sheet or statement of cash flows |
| QuickBooks Online | Working backend, live use unverified | `src/lib/qbo.ts`, `qbo.functions.ts`, `qbo.server.ts`, `api/public/qbo/webhook.ts`. Tables `qbo_connections` (tokens encrypted with pgcrypto via `qbo_encrypt_token`/`qbo_decrypt_token`), `qbo_oauth_states`, `qbo_mappings`, `qbo_sync_queue` (idempotent `dedupeKey`, retry backoff), `qbo_sync_events`, `qbo_conflicts`. Scope: export invoices and customers, import payment status. `qbo.test.ts` covers payload math, dedupe, conflicts and retries. Desktop is not supported |
| AI finance helpers | Read-only | `stormy-finance.ts` (tested), `finance-ai.functions.ts` |

Tests that exist (none were run in this audit): `finance.test.ts`, `qbo.test.ts`, `tax1099.test.ts`, `stormy-finance.test.ts` and the phase2 commission tests. They test pure functions only. None tests ledger balancing, locks or the database rules for the books, because those controls don't exist.

## Reusable for DealerIQ
- QBO integration: OAuth with encrypted tokens, mapping, durable idempotent queue, conflict table and webhook.
- Commission engine, its table, RLS and audit trigger (adaptable to F&I and sales-desk pay).
- 1099 logic, permission scopes (`has_perm`, `default_scope`), company isolation through RLS, and CSV export.
- Collections and forecast UI patterns.

## Missing for a dealership DMS
- A real GL: account table, journal header and lines, a database check that debits equal credits, posting with reversal instead of edit, period close locks, and an append-only audit.
- Vehicle inventory costing: acquisition cost, recon and pack, specific identification by VIN, and holdback.
- Floorplan: lender lines, curtailments, interest accrual and payoff when a unit sells.
- Trade-ins: ACV versus allowance, lien payoff payable, over- and under-allowance entries.
- Lender funding: contracts-in-transit receivable, reserve and F&I product income, chargebacks.
- Deal unwind: reversing every deal posting, the trade, funding and commissions together.
- Bank reconciliation, AP bill workflow, sales and title tax, and DMS-standard statements.

## Recommended next step (only if you approve)
Build the ledger as new database tables (account, journal entry, journal line, period) with database-enforced balancing and locks, inside the DealerIQ project. Reuse Storm Buddy's QBO and commission modules there by copying them. Storm Buddy's JSON `books` should not become the DMS ledger.

# Read-only cost audit: findings (no changes proposed)

Approving this plan does not build, change, pause or deploy anything.

## Where the numbers come from
- Workspace ledger, every project: billing period Oct 18 to Nov 18, 2026. Full by-item and by-project totals.
- 30-day workspace ledger: Oct 7 to Nov 5 02:12 UTC. Only the top 59 groups came back, so this is not a full total.
- Plan status, auto top-up settings and credit-grant history.

## Billing period Oct 18 to Nov 5 (full totals, recorded usage)
| Category | Credits |
|---|---|
| Build (build mode 3509.48, video 85.83, monitoring 55.70, images 14.70, plan mode 2.00) | 3667.72 |
| AI Gateway (all models) | 213.63 |
| Cloud: database compute (pico) 26.86, Worker Days 16.64, egress 0.17 | 43.67 |
| Connectors (Parallel) | 0.25 |
| Total | 3926.27 |

- Run usage (AI + Cloud + Connectors) = 257.55. That is about 6.6% of the total.
- 30-day window (top groups only): build 3667.42, gateway 186.79, database 18.96, functions 4.60. It is missing rows, so these are not complete totals.
- Ledger amount actually charged vs amount used, top groups: 3873.69 charged of 3877.77 used. The small gap is covered by allowances.

## Top projects, billing period (credits)
- Stormbuddy Crm Compass 588.92 (build 570.08, database 5.86, AI 5.02 output)
- TablesynQ 542.57
- Dealer Iq Drive Academy 467.71 (AI cache-write 116.61 is the single biggest Run item)
- DealerIQ 390.46
- Stormbuddy 2.0 379.47
- The other 23 projects are listed in the full by-project result.

## Database
- Only the pico size appears in the ledger. Recorded hours: Crm Compass 75.66, Dealeriq Marketplace 67.6, TablesynQ 44.52, Drive Academy 30.07, DealerIQ 27.1.
- Current pico rate: 0.0774 credits per hour, or 55.74 if one database runs all 30 days.
- Live on/off status per project was not checked.

## Plan, grants and top-ups
- Plan: Pro, active since Oct 18, 2026.
- Credits granted this period: 3910.
  - Monthly: 400, all used (granted Oct 18 at 18:02 and 23:58, Oct 19 at 23:52).
  - Bonus: 5.
  - Top-ups: 3500, with 90.40 left (expires Nov 5, 2027).
  - Daily: 5, used today.
- Top-ups: 55 grants from Oct 20 to Nov 5 01:57 UTC. All are listed in the chat history.
- Auto top-up: never set up. Auto top-up spend: 0.

## Not available from these tools
- Cash paid, invoices, prices paid per top-up, and the monthly plan price and credit tier.
- Live on/off status of the other 22 databases. Disk size and storage usage were not itemized.
- Complete 30-day totals. Use the billing-period figures above instead.

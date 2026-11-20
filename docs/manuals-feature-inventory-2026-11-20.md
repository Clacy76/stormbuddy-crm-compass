# StormBuddy manuals, screenshots and complete feature inventory — November 20, 2026

## A. Changes

Rebuilt all seven downloadable guides in `public/docs/` and replaced their November 6 instructions and captures with the current preview:

| Document | Pages | Final bytes |
|---|---:|---:|
| Owner Manual | 24 | 4,226,428 |
| Sales Rep Manual | 14 | 2,803,297 |
| Manual, Complete Feature List & Diagnostic | 17 | 79,411 |
| Complete Screen Guide & Glossary | 52 | 9,613,293 |
| Commercial Roofing Guide | 6 | 417,447 |
| Super Admin Manual | 7 | 329,348 |
| Customization & Color Themes | 22 | 4,335,578 |

Added a searchable/filterable **Current feature inventory** to `/dashboard/guides`. It contains **97 implemented or visible capabilities**, grouped into workspace/daily work, leads/sales, Plan Builder, weather/field, jobs/operations, communications/customers, money/business, AI/phone, and training/administration. Every entry has access, availability, live/preview and limitation notes. The list explicitly distinguishes **Built in**, **Review / handoff**, **Connection required**, and **Simulation / limited** rather than calling every visible path finished or connected.

## B. Reused components and one source of truth

- Reused the existing Guides & Downloads route, PDF download/open behavior, navigation, badges, cards, inputs and design tokens.
- Kept all seven established filenames so existing Stormy/manual links continue to work.
- Added `src/lib/feature-catalog.ts` as the shared inventory for the app and PDF generator; `src/lib/feature-catalog.test.ts` verifies unique entries and coverage of every canonical CRM navigation destination.
- Added `scripts/generate_guides.py` to rebuild the PDFs from the shared catalog and fresh captures.
- Preserved existing features and copy outside the requested manuals/guides scope. No feature removal or redesign occurred.

## C. Database and authorization changes

None. No schema, RLS, role, grant, company-membership or customer-record changes were made. The screenshot browser opened existing fictional sandbox records and a new unsaved Plan Builder editor only. It did not save a plan, import a file, reset the demo or alter an address.

**Owner ASSIGNED vs PENDING:** no owner/admin grant was requested or changed. Curtis Lacy's existing verified platform-owner access remains assigned and preserved; there is no new pending owner assignment from this work. Company-owner and platform-super-admin diagnostic scopes remain unchanged.

## D. Integrations and external actions

No new integration, paid service or provider credential was added. No orders (including UAT), charges, emails, texts, calls, invitations, meeting creation, social publishing, consent, mailbox inspection, webhook changes, production deployment or destructive action occurred. Ordinary read-only page data loads were allowed during capture; no provider write or external acceptance is claimed.

## E. Screenshot evidence

Created **67 fresh preview images** in the isolated **Audit Test Roofing — not a customer** fictional partner sandbox:

- 48 CRM screens/workflows, including the populated fictional lead workspace, bulk CSV/Excel drag-and-drop dialog, saved Stormy/trade-coordination Plan Builder, owner diagnostics, homeowner empty state and updated Guides page.
- 15 current palette captures, three dark-mode captures and one Workbench capture.
- The first 44 main route/dialog captures passed content checks with zero console/page errors; the separate homeowner capture showed the correct no-project empty state.
- Populated lead-detail and saved-plan captures completed with zero browser page errors.
- Every PDF screenshot is labeled as current preview fictional sandbox data. No real Century 21 buyer list was used in the manuals.

## F. Visual QC

**PASS.** Rendered and inspected all **142 PDF pages** through 13 contact sheets. Checked covers, text-only pages, screenshot pages, ordering, fonts, images, blank pages, clipping, overflow and final Guides screenshots. No blank or clipped pages were found. Rebuilt the Sales and Screen Guide PDFs after the Guides metadata capture was refreshed, then inspected Sales page 14 and Screen Guide page 50 again at higher resolution.

## G. Automated and browser verification

- Focused: **27/27 tests passed** (`feature-catalog.test.ts` and `stormy-links.test.ts`).
- Full regression: **136 test files / 1,033 tests passed**.
- `oj typecheck -b --noEmit`: passed.
- Latest `/tmp/observability/build-errors.log`: **build OK**.
- Signed-in final preview: search for “French” returned exactly **1 of 97** and the correct front-window entry; clearing restored the inventory.
- All seven actual `/docs/*.pdf` responses returned **HTTP 200**, `application/pdf`, `%PDF-`, and the exact final byte counts above.
- Desktop and 390px mobile Guides checks passed with **zero console/page errors** and no document-level horizontal overflow.
- Source-only `git diff --check` excludes binary PDF contents; no source whitespace errors are accepted.

## H. Known issues and limitations

- The documents are a reviewed static snapshot dated November 20, 2026. Current account/provider state belongs to **System Status & Connections**, not a PDF.
- Features marked **Preview code** (including recent imports, expanded Stormy Plan Builder work and this documentation refresh) are not on the live site until a separately authorized publish.
- External provider configuration and end-to-end acceptance were not retested. The manuals do not claim that Teams, Zoom, suppliers, QuickBooks, Twilio, HarborShield, marketing publishing or lead delivery are connected.
- The 52-page illustrated guide is 9.6 MB after visually checked image optimization; the download page discloses its size.
- Some new/empty workflows intentionally remain empty rather than being filled with invented records. The homeowner screenshot specifically represents no valid project invitation.
- Plan Builder remains conceptual/coordination-only; its engineering, field-dimension, sizing, load and code limitations remain explicit.

## I. Breaking risks and release readiness

Low functional risk: application changes are limited to the Guides presentation/inventory and static documents. Existing download filenames and routes are preserved. The main operational risk is a user treating a static manual or a Built in label as provider acceptance; the page and PDFs repeatedly direct users to live System Status evidence and keep setup/limited labels beside those entries.

**Preview ready; not published.** No production verification is claimed because no publish was authorized or performed.

Preview: https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app/dashboard/guides

## J. Next action

Review **Guides & Downloads** in the preview, search the 97-feature inventory, and open the Owner Manual or Complete Feature List. If the preview is approved, authorize a specific publish of this documentation revision; no unrelated queued work should be silently bundled.

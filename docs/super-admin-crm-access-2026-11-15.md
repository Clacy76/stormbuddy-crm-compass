# Super Admin CRM access and corrected owner invitation — Development Report

Date: 2026-11-15  
Release state: shared database changes are live; UI changes are preview-only and not published.

## A — Changes
- Corrected Curtis's invitation to `clacy@tothpros.com`; the misspelled `clacy@toppros.com` invitation was revoked at 16:20:19 UTC. The replacement is an audited, seven-day, exact-email, single-use `super_admin` invitation expiring 2026-11-22 16:20:19 UTC. Curtis remains **PENDING**, not assigned, until verified acceptance.
- Will's verified `whoward@tothpros.com` retains `super_admin` and is now also **ASSIGNED** as `owner` of the real, non-sandbox **Sundial Roofing** CRM company (`9d417b58-8297-4f1a-beb9-ba6c53d820af`). Curtis's approval used the existing company-request workflow at 16:23:58 UTC; the earlier withdrawn request remains preserved.
- Added a prominent **Open CRM dashboard** button to Super Admin. It opens the caller's existing non-sandbox company, preferring owner membership, or creates a separate blank owner workspace when the caller has none. It never opens or impersonates a customer tenant.
- The real owner browser check opened Curtis's existing **Top Of The House Professionals** company; no replacement or duplicate company was created.

## B — Reused components and safeguards
- Reused the Super Admin header, semantic button/icon styling, dashboard and CompanyProvider, existing verified platform roles, company memberships, company approval RPC, audit records, and existing CRM authorization/RLS.
- Platform and company roles remain separate. Only `super_admin` can use the new workspace action; `partner`, ordinary company roles, anonymous users, and other tenants receive no new privilege.

## C — Database changes
- Applied `drizzle/migrations/0094_super_admin_crm_workspace.sql` to the shared live database; generated Supabase types regenerated automatically.
- Added `open_platform_crm()` with authenticated Super Admin enforcement, an advisory per-user lock, existing-company reuse, owner membership creation only when no non-sandbox company exists, and creation audit.
- Added and approved a fresh `crm_access_requests` row for Will's requested Sundial Roofing workspace. Existing requests and platform roles were not rewritten.
- No tables, customer CRM records, RLS policies, supplier connections, billing entitlements, or credentials were changed.

## D — Integrations
- No external integration, email, supplier, payment, or deployment action was added or invoked.

## E — Tests and checks actually run
- `bunx vitest run src/lib/platform-admin.test.ts src/lib/auth-entry.test.ts`: **17/17 passed**, including Super Admin-only CRM access and partner/ordinary-role denial.
- `oj typecheck -b --noEmit`: passed after schema type regeneration.
- Preview observability: latest build entry **build OK**.
- Real signed-in owner preview: **Open CRM dashboard** opened `/dashboard`, showed Top Of The House Professionals with owner navigation, reopened after reload, and reused the same company on a second click; zero browser page errors.
- Anonymous RPC call returned **401**.
- A rolled-back database check verified partner rejection, first-time owner workspace creation, repeat-call dedupe, and owner membership; read-back confirmed zero temporary roles, companies, or memberships remained.
- Corrected invitation production entry displayed password sign-in and first-time invitation setup; no Auth request or email was submitted. A different signed-in email was rejected with HTTP 400, and database read-back confirmed the invitation remains pending and the misspelled invitation revoked.
- Will's company/platform membership and approval audit were read back directly.

## F — QC
**PASS** for the preview button, owner dashboard path, tenant-safe workspace selection, authorization checks, persistence, and database assignment.  
**NOT VERIFIED:** Will's own browser login after the company grant, Curtis's real inbox/account acceptance, and production behavior of the new button after a future authorized release.

## G — Known issues and blockers
- Curtis must accept the corrected exact-email invitation before `clacy@tothpros.com` becomes assigned.
- Actual invitation-email inbox delivery was not tested; no email was sent.
- The button is not on production until an owner-approved publish.

## H — Breaking risks
- A Super Admin with no company receives a new blank **StormBuddy Owner Workspace** on first use. This is intentional and does not expose existing customer data.
- Existing company selection prefers an owner membership and otherwise uses the oldest non-sandbox membership. Sandbox-only memberships are not selected.

## I — Release readiness
- Migration 0094, Will's company ownership, and the corrected invitation are live in the shared database.
- The UI change is tested in preview only. No publish, production deployment, email, order, payment, or provider action occurred.

## J — Next action
- Curtis should accept the corrected invitation supplied in chat. Will can sign in with `whoward@tothpros.com` and open Sundial Roofing; his real login was not observed in this task.
- Publish only with Curtis's explicit release approval, then repeat the Super Admin-to-dashboard check on `newlook.stormbuddy.co`.

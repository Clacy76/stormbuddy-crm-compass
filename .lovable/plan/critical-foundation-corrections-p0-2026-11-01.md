# Critical Foundation Corrections (P0)

## What gets built
1. **Sign in / sign up** — email + password (with password reset), Google, and Sign in with Lovable. All `/dashboard` pages require sign-in. Header shows the signed-in user and Sign out.
2. **Companies** — on first sign-in, a user creates a company (becomes Owner) or joins one by invite code. A user can belong to more than one company and switch between them.
3. **Roles** — Owner, Sales Rep, Project Manager, Office Manager, stored per company in a protected table. The "Viewing as" picker becomes a preview tool that only Owners see; it can never grant access.
4. **Team invites** — Owner creates invite codes with a role; Owner can change or remove members.
5. **Data isolation** — every private record (CRM state, Stormy chats, proposals, commissions, schedule, campaigns, customer settings, job costs, purchasing) belongs to one company. Database rules only let members of that company read/write it.
6. **Server-enforced permissions** —
   - Owner: everything.
   - Office Manager: books, payroll, approvals of commissions/disputes.
   - Project Manager: jobs, schedule, team, purchasing; no payroll or other reps' pay.
   - Sales Rep: their own leads/commissions only; no company-wide financials.
   Stormy and exports go through the same checks.
7. **Phase 2 storage** — commission reviews, schedule, campaigns, customer settings move from the browser into the database, per company.

## Existing records
- Current shared records (1 CRM record, Stormy chats, proposals) are **not** auto-assigned. They stay locked away (no public access) as "unclaimed."
- After the first Owner signs in, a one-time "Claim existing demo records" button lets that Owner adopt them. Nothing is deleted.
- Public read/write access on all existing tables is removed.
- Backups: Lovable Cloud takes daily backups; I'll state what I could and couldn't verify.

## Security testing (run before reporting)
Two test companies (A and B), each with Owner + Sales Rep:
- A cannot read/modify B's records (through the app and direct database requests).
- Sales Rep cannot load owner financials or other reps' pay.
- Signed-out visitor gets nothing.
- Changing role in the browser does not change access.
- Records survive sign-out / sign-in / fresh browser.
- Exports contain only allowed rows.
Followed by the security scan and the A–J completion report.

## Not changing
No pages removed, no hosting changes, no records deleted.

## Technical details
- Tables: `companies`, `company_members (company_id, user_id, role)`, `company_invites`; security-definer helpers `is_member(company)`, `has_company_role(company, roles[])`.
- Add `company_id` to `crm_state`, `buddy_messages`, `buddy_conversation`, `proposals`; new `company_records (company_id, kind, data jsonb, owner_user_id)` for Phase 2 stores, with rep-scoped policy for commissions (`owner_user_id = auth.uid()` or manager role).
- Finance data split so Sales Rep reads only rows where they are the rep; finance/payroll kinds readable only by owner/office.
- `/api/chat` verifies the bearer token and company membership before answering.
- `useStored` → company-scoped DB hook; CrmContext keyed by active company.
- Profiles table for display name.

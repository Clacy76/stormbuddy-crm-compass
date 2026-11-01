# Role-Based Workspaces & Permissions

## Audit of what exists now
- Sign-in, companies, invites, per-company roles: owner, sales rep, project manager, office manager.
- Database rules already isolate companies and protect pay, books and job costs.
- Gap: leads, jobs, clients, calendar and messages are one bundle per company, so record-level limits ("only my leads", "only my assigned jobs") are impossible.
- Gap: no Sales Manager, Crew/Subcontractor or Company Administrator roles; no adjustable permissions.
- Inspection reporting: Buddy Scope measurements and Stormy proposals exist; there is no Property Health Report yet.

## What gets built
1. **New roles:** Sales Manager, Crew/Subcontractor, Company Administrator (added to the existing four).
2. **Permission templates:** each role gets safe defaults for View / Create / Edit / Delete / Approve / Export / Manage, with scope Own / Assigned / Team / Company. Owners can adjust a role's permissions on the Team & access page within platform limits (for example, an Administrator can never be granted payroll unless the owner explicitly turns it on).
3. **Real records instead of one bundle:** leads, customers, jobs, appointments and messages become individual records with an assigned person (and team). Database rules then enforce:
   - Sales Rep: only their own leads, customers, appointments and messages; only jobs they sold, with limited fields.
   - Sales Manager: their team's records.
   - Project Manager: jobs assigned to them.
   - Crew: only jobs assigned to their crew, no financials.
   - Owner/Office: company-wide per permissions.
   Existing saved leads/jobs/clients are copied into the new records with nothing deleted.
4. **Workspaces and navigation:** the menu is built from the user's permissions, so hidden sections reflect what the database allows. Crew gets a simple field view (my jobs, schedule, checklist, photos).
5. **Sales workflow:** on a lead, a step bar runs Lead, then Appointment, Property Health Report, Measurements (Buddy Scope), Estimate, Proposal, Signature, Production handoff, and Commission. The customer and address carry through every step. Pricing exceptions need manager approval.
6. **Property Health Report:** customer and property, date, inspector, photos, roof condition, damage, notes, measurements, recommended work, with a customer-ready PDF. It is labeled "visual inspection, not an engineering assessment" and linked to the lead/job.
7. **Pay privacy and audit:** the existing commission rules are kept. Sales Managers see only their team's pay when granted. Every pay change is written to an audit history, and exports go through the same rules.
8. **Testing:** two fictional companies with every role, covering each test in section 9 of your document, run directly against the database, plus checks in the preview. Then the 9-part completion report.

## Not changing
No pages removed, no hosting changes, no data deleted.

## Order of work
1. Roles + permission model + Team & access editor
2. Split CRM bundle into records with assignment; migrate existing data
3. Permission-driven menu + crew workspace
4. Property Health Report + PDF
5. Sales workflow step bar + approvals
6. Pay audit history + manager scope
7. Security tests + report

## Technical details
- `role_permissions (company_id, role, permission, scope)` seeded from templates; `has_perm(company, permission, scope)` security-definer helper used by policies.
- Tables `leads`, `customers`, `jobs`, `appointments`, `messages`, `health_reports`, `commission_audit`, each with company_id, owner/assignee user ids, team id; `teams` and `team_members`.
- CrmContext keeps its current interface but reads/writes these tables, so screens don't change; the crm_state bundle is kept as a backup.
- Job field limiting for reps via a restricted view.

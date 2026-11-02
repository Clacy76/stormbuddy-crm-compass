<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- The app is a standalone, in-memory CRM demo under /dashboard (/ redirects there); demo state lives in React context, no backend — keep it self-contained.
- CRM records (leads, jobs, clients, calendar, vendors, messages) persist as one JSON row in crm_state, loaded on open and debounced-saved; why: keeps screens unchanged while making data durable.
- Phase 2 business rules (commissions, briefing, job profit, scheduling conflicts, campaigns, customer view, purchasing) live as pure functions in src/lib/phase2.ts with tests; why: keeps money math testable and pages thin. Phase 2 page edits persist in browser storage via useStored, not crm_state.
- Accounts: /dashboard lives under src/routes/_authenticated (client-only gate → /auth). Each user belongs to companies via company_members (role per company); CompanyProvider loads them and the "Preview as" picker is owner-only and display-only. Why: access must come from the database, never the browser.
- Permissions: roles get default scopes from SQL default_scope() (mirrored in src/lib/permissions.ts) plus owner overrides in role_permissions; RLS uses row_allowed()/has_perm(). CRM leads/jobs/customers/appointments/vendors/messages/health_reports are individual crm_records rows with owner_id + assignees (crm_state bundle kept only as backup). Why: per-record own/assigned/team access must be enforced by the database.
- Data isolation: every private table carries company_id and RLS via is_member/has_company_role/can_record; Phase 2 shared records use useCompanyRecord (company_records by kind), commissions are rows readable only by owner/office or the linked rep. Why: tenant isolation and pay privacy are enforced server-side.
- Stormy (/api/chat) requires a bearer token plus X-Company-Id and checks membership; it reads/writes as the user so RLS applies. Why: the AI endpoint must not bypass company isolation.
- Document signing: documents/document_events tables (company RLS via has_perm proposals); public /sign/$token uses server functions with the admin client, validated by an unguessable expiring token only; why: customers sign without accounts. Invites send via the signing-invite app email.
- Buddy Scope app sends photos/measurements to /api/public/buddyscope/intake, authenticated by a per-company hashed connection key (integration_keys); stored in field_uploads + private field-photos bucket and matched to leads by street address. Why: a separate app can't share user sessions.
- Crew portal: external crews (crews/crew_assignments/crew_access) open /crew/$token via public server functions using the admin client, gated by a hashed, expiring, revocable token plus the invited email; crews never get accounts or dashboard access, and material orders shown to crews never include prices. Why: subcontractors have no seats but must only see their own jobs.
- Vendors: the crews table is the single company vendor directory (My Vendors + Crew & Vendor Portal); Trade Connect (embedded frame) adds vendors via window.postMessage (stormbuddy:add-vendor / check-vendors) checked against TRADE_CONNECT_ORIGINS and saved with the user's own session, deduped by (company, source, source_id); marketplace fields live in crews.marketplace, private fields (notes, preferred, credentials_verified) are never overwritten. Why: one vendor identity, no cross-app keys.
- Hail data: NOAA MRMS MESH grids are decoded server-side (src/lib/mrms.ts) by the scheduled /api/public/jobs/hail-ingest route into hail_live (rolling 24h) and hail_tiles (daily, 1° tiles of byte triples); app reads them via authenticated server functions in src/lib/hail.functions.ts. Why: free radar hail swaths give per-roof sizes and live alerts without a paid provider.
- Per-address hail history sizes come from src/lib/hail-calibrate.ts (Gaussian-smoothed, scaled MESH read per distance band), so daily tiles store small-hail cells too; changing the stored minimum means bumping DAY_STATUS in mrms-ingest.server.ts to re-read days. Why: raw MESH cells are noisy and run large versus hail-map services.
- HarborShield 360 is the homeowner side of this same app (/home, /join/$token): homeowners/guests have no company_members row and get access only via homeowner_links (is_homeowner), shared_items, and room_members (in_room); messages live once in room_messages. Why: one database, no sync, privacy enforced by RLS. Test with scripts/harborshield-test.ts.
- Roof measurement math lives in src/lib/roof-math.ts as pure functions copied from Buddy Scope, with tests; why: both products must return identical numbers for the same roof.

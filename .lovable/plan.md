# Storm Buddy — Platform Optimization Plan

Based on your uploaded optimization document. Phase 0 audit first, then the implementation plan.

## Phase 0 — Audit of what exists today

**Exists and works**
- 6-group expandable sidebar (Dashboard, Sales & Leads, Jobs & Operations, Communications, Business Management, More Tools)
- Dashboard with Simple/Advanced modes, role-based layouts (owner, sales rep, PM, office manager), quick actions, next-action area
- Leads, Storm Center (NOAA map, hail monitoring, lead storm alerts, rep colors, company location), Canvassing, Jobs board (drag-and-drop), Calendar, Materials, Vendors
- Proposals page, BuddyScope · Measurements page, Agreements
- Accounting / Business Management with 4 tabs (Overview, Workforce, Job Finances, Accounting) — matches Phase 8.1
- Stormy AI assistant (chat, proposals, hail checks), AI Agents page
- Email, Chat, Support, Analytics, Audit log, Integrations, Admin
- Embedded marketplaces: Lenders, Trade Connect, Academy, HarborShield

**Needs improvement**
- No unified customer record — leads, jobs, and finances are separate lists
- No Job Command Center with tabs (Overview / Communications / Documents / Operations / Financials)
- No lead-to-job automation (data doesn't carry forward)
- No storm campaign workflow (storm → territory → canvassing → leads → revenue tracking)
- No estimate-to-material-order workflow
- No unified activity timeline per customer/job
- No global + Create button, global search, breadcrumbs, or pinned favorites
- Demo data is in-memory only (resets on reload); no real logins or saved records

**Missing**
- Customer records with multiple properties/jobs
- Inspections, appointments, and estimates as their own records
- Crew management and time tracking
- Aging reports, partial payments, collection reminders
- Mobile field experience polish

**Key decision needed:** the app is currently a self-contained demo with no logins and in-memory data. Several phases (unified records, automations, persistence, permissions) only become real with saved accounts and a database.

## Implementation plan (incremental, nothing removed)

### Step 1 — Navigation & global UX (Phase 1)
- Add persistent **+ Create** button (Add Lead, Create Job, Schedule Inspection, Create Estimate, Generate Proposal, Create Invoice, Add Expense, Order Materials, Send Message)
- Add breadcrumbs, global search, recently visited, and pin-to-nav favorites
- Sidebar collapse to icons with saved preference

### Step 2 — Unified customer & job records (Phase 3)
- One customer record linking properties, leads, jobs, proposals, invoices, communications
- Job Command Center with the 5 tabs: Overview, Customer & Communications, Inspections & Documents, Operations, Financials
- Lead → job conversion that carries forward customer, property, photos, measurements, and salesperson

### Step 3 — Storm campaigns & canvassing (Phase 4)
- Create a campaign from a storm event, assign territories to reps, track doors → leads → inspections → contracts → revenue per campaign

### Step 4 — Estimating & material orders (Phases 6–7)
- Estimate builder feeding proposals; draft material order from an approved estimate with supplier selection and delivery tracking

### Step 5 — Business Management depth (Phase 8)
- Job profitability formulas (contract value, projected gross profit/margin, committed vs paid)
- Aging reports, partial payments, collection reminders, payroll approval flow

### Step 6 — AI task routing & activity timeline (Phases 9–10)
- Stormy becomes the single task-first assistant routing to the right workflow
- Chronological timeline on customer and job records

### Step 7 — Mobile field experience (Phase 12)
- Large touch targets, one-tap call/text, fast lead capture, photo upload

Each step is tested before moving to the next. All existing pages, branding, and features stay intact.

## Question before starting
Do you want this to remain a clickable demo (in-memory data, no logins), or should we add real accounts and a database so records actually save? The demo route is faster to show; the database route is required for Phases 3, 13, and 14 to be real.

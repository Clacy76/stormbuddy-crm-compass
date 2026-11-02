# Storm Buddy optimization roadmap

Approved plan: .lovable/plan/storm-buddy-platform-optimization-plan-2026-11-01.md

- [x] Step 1 — Navigation & global UX: + Create menu, breadcrumbs, global search, pinned favorites, recent pages (verified in preview)
- [ ] Step 2 — Unified customer & job records: customer record, Job Command Center (5 tabs), lead→job conversion
- [ ] Step 3 — Storm campaigns & canvassing integration
- [ ] Step 4 — Estimating & estimate-to-material-order workflow
- [ ] Step 5 — Business Management depth: job profitability formulas, aging, partial payments, payroll approval
- [ ] Step 6 — Stormy task routing + unified activity timeline
- [ ] Step 7 — Mobile field experience

- [x] P0 foundation: logins, companies, roles, data isolation, Phase 2 records in database (38/38 security tests)
- [x] Role-based workspaces: 7 roles, permission editor, teams, per-record access, health reports, sales steps, job assignments (80/80 security tests)
- [x] Feature breakdown PDF with screenshots

- [ ] Buddy Scope handoff: open straight in (no second sign-in), carry the address, auto-start measurement on "Yes" — needs changes inside the Buddy Scope app + shared sign-in
- Buddy Scope photo/measurement intake: StormBuddy side done; Buddy Scope app must send to /api/public/buddyscope/intake with a company connection key (blocked: needs Buddy Scope change)
- [done] Lead photos: add, name, folder, rotate, delete
- [done] Job Workspace upgrade on lead page (version history + customer sharing still open)
- [done] Storm Intelligence & Canvassing Center (Storm Center + Canvassing merged)
- [ ] English/Spanish switch on every screen
- [x] External Crew Portal: crews, secure invites, job package, material orders, requests, messaging, progress
- [ ] Master Production Readiness directive (14 phases) — Phase 4 crew portal done; awaiting owner pick of next phase
- [x] Trade Connect + My Vendors (StormBuddy side) — [ ] Trade Connect app must add the 'Add to My Vendors' button (prompt given to owner)
- [x] Hail history calibrated to hail-map sizes (smoothed radar), 731/731 days reloaded
- [x] Lead photo editor: zoom, circles/arrows/shapes, freehand drawing, text, save as edited copy
- [ ] Guided Photo Inspection spec (categories, checklists, templates, inspection PDF) — awaiting owner go-ahead
- [ ] Email domain: owner must add notify NS records at one.com (not found in DNS yet)
- [x] Diagnostic v4 + checklist PDF for Dave
- [x] HarborShield 360 Phase 1 (homeowner portal /home, invites, roadmap, 2-way files) + Phase 2 chat (customer chat, group/internal rooms, guest invites) — 43/43 tests
- [ ] HarborShield Phase 2 rest: signing from /home, email/push notifications (email domain not live) ; Phase 3: property profile, storm alerts, AI Concierge, marketplace links
- [x] Direct lead messaging (Chat with customer on every lead, shared with HarborShield My Messages)
- [ ] Connect StormBuddy to the old HarborShield 360 app (project e525c3b1): read its code, port what's missing, and decide how the two share data
- [x] Homeowner roadmap collapsible on both sides (contractor panel + /home) so pages stay short
- [x] HarborShield connection: use the new HarborShield built here (/home); old harborshield360.com site and old CRM retire — no link to the old app
- [ ] Retire old site: point harborshield360.com at this app once owner approves; move any old customer data in (needs export from old project)
- [ ] Visual color refresh (navy sidebar/toolbar, orange selection, #F0F4F9 canvas, colored KPI cards) — Command Center preview first, owner approval, then sweep other pages
- [x] Dashboard color palettes users can switch (toolbar palette button)
- [ ] Native BuddyScope inside StormBuddy (measure → estimate → proposal on the job, no embed/second login) — audit delivered, waiting on owner approval + usage-limit decision; keep current BuddyScope embed until native passes end-to-end
- [x] Macy Supplements page + job link + built-in Macy analysis + review/approve + package print + $125 order (checkout off)
- [ ] Macy adjuster email via Gmail + Outlook (needs per-company mailbox connection, human approval each send, reply matching)
- [x] $125 checkout for supplements (test mode)
- [ ] Writer directory inside StormBuddy (needs Writer Market data connection)
- [ ] Claim number / carrier / date of loss stored on jobs so supplements fill them automatically
- [ ] Share supplement docs/milestones to HarborShield homeowner
- [ ] Writer directory: link to Writer Market (needs its web address)
- [ ] Adjuster email from one company mailbox (needs Gmail or Outlook choice + connect)
- [ ] Contractor payments platform (Stripe Connect doc) — needs owner decision; built-in payments can't do Connect
- [x] Measure roof button on every lead (200/company/day)
- [x] Full roof measurement report (expand, full screen, PDF/print, history, waste)
- [x] Next-action cards open the lead itself (verified: opens /dashboard/leads/L-1040)
- [x] 1099 Contractor Tax Center (Accounting → 1099 Center tab): W-9 save w/ encrypted tax ID, year totals, recipient-copy print, delivery tracking — all verified. Open: IRS e-filing needs a paid provider (owner approval)
- [x] Stormy skills: books calendar appointments from chat + answers report questions (verified in preview)
- [ ] Tax1099 integration: selected by owner; roofing company pays fees. Blocked on confirmed API rates, per-company billing support, and provider onboarding; no live filings or charges authorized.
- [x] Dashboard: rearrange boxes (drag or arrows, saved per device, Reset)
- [x] Screenshot guide of every screen with explanations + glossary (PDF for Dave)
- [x] Guides & Downloads page (/dashboard/guides) — both PDFs served from /docs/, Download buttons verified to save real files (62,244 and 3,687,614 bytes, %PDF- headers)
- [ ] Native Lead Generation marketplace: compare Roof Lead Matchmaker and StormBuddy, present integration plan, then build shared-catalog provider discovery, saves, quotes, reviews and authorized administration; source-side connection needs confirmation.
- [ ] Paid preferred-vendor space in Lead Generation: prominent administratively ordered sponsored placements; disclose paid visibility, keep actual review ratings independent; payment pricing/checkout not specified.

# QXO Partner Sandbox — Plan

## Finding (blocker for option A)
- A separate demo copy of the app and database can't be made from inside this project: remixing is blocked because payments are on, and I can't create a new project or backend myself.
- So the only option I can build here is a **locked demo company inside this CRM**. It shares the live database, so isolation has to be enforced by the server. A visual separation alone isn't enough.

## Paid / outbound paths found that must be blocked for demo users
- Stripe: Macy $125 checkout, marketing campaign credits, payment webhook
- Email: document signing invites, crew invites, WishBox/company invites, marketing sends
- QXO and QuickBooks connections; HarborShield / First on the Door outbound queue
- Google Solar, Places and Maps calls (billed per measurement or lookup)
- AI calls: Stormy, Macy, templates, translation, finance AI
- Public intake routes (BuddyScope, HarborShield callbacks) must never write into the demo company

## What gets built
1. **Sandbox flag on the company**, which only super admins can set. The server checks it on every function above and refuses with "Demo mode — simulated." Blocks always win; nothing in the browser can turn them back on. This reuses the existing shutoff controls.
2. **Simulated providers in demo mode**:
   - QXO ordering returns fake "DEMO-" order numbers.
   - Measurements use saved sample roofs, with no Google call.
   - Emails and texts are written to a demo outbox and never sent.
   - Stormy runs with a daily cap per rep (default 30 messages), and the cap is checked on the server.
3. **Individual rep logins** through single-use invite codes. Rep accounts can only join the sandbox company. They have no access to other companies, the super-admin area or real customers. The database rules stay unchanged.
4. **Fictional sample data**, clearly labeled "Demo": about 25 roofing leads, jobs, appointments, proposals, a commercial property and saved sample measurements. Storm Center and canvassing use real public NOAA data, which reveals no customer information.
5. **Branded welcome page and guided tour**: a QXO-branded welcome screen plus a 6-step tour covering Command Center, Storm Center, Measure, Proposal, Jobs and Materials order.
6. **Reset demo data**: one admin button that deletes and reloads only rows belonging to the sandbox company.
7. **Admin analytics and feedback**: logins, tour completion and features used per rep, plus a feedback and referral form ("Know a roofer who'd want this?") saved for the admin.

## Tests before anything is shared
- Each blocked path refuses in demo mode: Stripe, email, QXO live, Google, AI over the cap, QuickBooks, HarborShield.
- A demo rep can't read another company's leads, and the database rejects their attempts.
- Reset only touches sandbox rows.
- A signed-in demo rep completes the full walkthrough on a computer screen and a phone.

## Access setup (after you approve)
- I create the "QXO Partner Sandbox" company and issue one code per rep. You send the codes yourself; I won't email anyone.
- Nothing gets published until you have tested it and approved it.

## Remaining risk
- Because the database is shared, a future feature that skips the demo check could leak through. A rule in the project notes will require that check on every new paid or outbound feature.
- A truly separate demo copy needs Lovable to allow a copy of this project with payments removed.

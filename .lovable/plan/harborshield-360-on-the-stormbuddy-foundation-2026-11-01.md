# HarborShield 360 on the StormBuddy foundation

## Approach
The old HarborShield 360 (app.harborshield360.com) is hosted outside Lovable, so I can't change its code. Your new documents say to rebuild it on StormBuddy's foundation without duplicating databases. The safest way to do that is:

**One app and one database, with two separate experiences.**
- StormBuddy (contractors): stays at /dashboard, unchanged.
- HarborShield 360 (homeowners): a new consumer side at /home. It has its own sign-up and look, and homeowners never see contractor screens.
- Later, harborshield360.com can point at the /home side, so homeowners only ever see HarborShield.
- Nothing has to sync. Both sides read the same project, photos, documents and messages, and permissions control who sees what. This removes duplicate records, retry queues and copies that drift apart.
- KoreKlient and DealerIQ are linked to later (Phase 3).

## Phase 1: Connect a homeowner to a job (built first)
- **In StormBuddy:** a "Customer portal" panel on each lead or job page:
  - Invite the homeowner by email. They get a secure, expiring invite and create a HarborShield login.
  - Roadmap editor using your 11 stages: mark each stage done, current or skipped, choose which stages the homeowner sees, and add a short update.
  - "Share with homeowner" switches on photos and documents. Nothing is shared by default.
- **In HarborShield (/home):** consumer dashboard with My Properties, My Projects (live roadmap), shared photos, documents (download plus homeowner uploads), a compact weather widget, and activity.
- **Homeowner uploads** (insurance papers, damage photos) show up on the same StormBuddy job, marked "from homeowner."

## Phase 2: Project rooms and signing
- Multiple rooms per job (General, Insurance, Production, Private contractor). Each room has its own participant list.
- Guest invites for agents and adjusters by secure, email-confirmed link, with remove and revoke. An invite doesn't open every document; files are shared into a room one at a time.
- Live messaging with photo and document attachments, read status, search, and in-app notifications. It's the same conversation whether opened from StormBuddy or HarborShield.
- Homeowners review and sign proposals and agreements through the existing Document Center signing.

## Phase 3: The wider ecosystem
Property profile (insurance info, warranties, maintenance history), storm alerts for homeowner properties, an AI Concierge limited to the homeowner's own data, and marketplace links (Trade Connect, DealerIQ, KoreKlient) with "Return to HarborShield."

## Privacy rules (enforced by the database, not the screen)
- Homeowners and guests never see prices, profit, commissions, pay, supplier pricing, internal notes or other customers.
- Being in a room only gives access to that room's messages and the files shared into it.
- Every invite, removal and file share is logged.

## Testing (each phase)
Fictional contractor, homeowner, a second homeowner, agent, adjuster and outside contractor. I'll run the directive's Tests A–D: roadmap update seen by the homeowner; documents both ways; room invites, messages, and removal enforced; privacy checks. I'll report actual results only.

## Needs from you
- Pointing harborshield360.com at the new side is your decision at go-live. The old site keeps running until then.
- Existing HarborShield customer data would need an export (CSV) from your old programmers if you want it moved over.

## Technical details
- New tables: homeowner_links (company, lead/job id, homeowner user, status), project_roadmaps (stages jsonb, visibility), shared_items (photo/document id, job, shared_by, visibility), project_rooms, room_members (user or guest email, role, token hash, revoked_at), room_messages (realtime), access_audit.
- Homeowner accounts are ordinary sign-ins with no company_members row, so every existing contractor policy already blocks them. New policies grant read access only through homeowner_links and shared_items.
- /home routes live under an authenticated layout that sends contractors to /dashboard and homeowners to /home.

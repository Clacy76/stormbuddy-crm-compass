# Native Lead Generation in StormBuddy

## What the comparison found
- StormBuddy already has **Lead Generation** in its menu, but that page is a labeled campaign demo. Reuse that destination and preserve the existing campaign experience rather than silently removing it.
- Roof Lead Matchmaker already implements provider categories, search, filters, pricing, preferred placement, profiles, saves and reviews. Adapt those capabilities to StormBuddy’s existing appearance and login; omit its separate site header and landing page.
- Both apps use TanStack Start and Lovable Cloud, but their accounts and data are separate. Source `companies` means lead providers; StormBuddy `companies` means roofing businesses. These identities must remain distinct.
- Source quote requests are stored, but the inspected code does not send them to providers or confirm delivery. There is no inspected request-history screen, administrative interface or shared catalog API.
- Source migrations contain fictional seed listings and placeholder websites. Live catalog contents, source security settings and private records cannot be verified through a code snapshot. No source database records have been accessed or copied.

## What to build
1. **Native workspace:** Find Providers, Provider Details, Saved Providers and My Quote Requests, using the existing Lead Generation menu entry. Keep access to the existing labeled campaign demo. Point the marketplace’s lead-generation entry into this workspace.
2. **Provider discovery:** Preserve all four categories, search, lead-type/geography/pricing filters, card/list views, pricing comparison, ratings and preferred placement. Separate provider marketing claims from substantiated verification.
3. **Persistent company activity:** Save/unsave providers, post reviews and record quote requests against the signed-in user and active roofing company. Prefill only available authorized company/contact information; let users confirm missing contact details, area and lead type.
4. **Quote workflow:** Store requests and follow-up history. Show “saved / awaiting delivery” until a connected delivery workflow confirms submission; show failures honestly and make retries idempotent. Never substitute a local save for confirmed provider delivery.
5. **Administration:** Authorized marketplace administrators manage the shared listings, categories, preferred status and review moderation, with an audit trail. Roofing-company owners can monitor only their own requests; owning a roofing company must not automatically grant global catalog control.
6. **Lead handoff:** Add an explicit Add to My Leads action only where an actual acquired lead record is available, with contact deduplication and source identity. The source currently supplies providers, not purchased homeowner lead records, so automated imports are not part of this connection.

## Shared connection and required source-project work
Keep **Roof Lead Matchmaker as the catalog’s source of truth**. StormBuddy reads that catalog through a narrow shared service rather than maintaining another editable directory.

The source project needs a handoff implemented in its own chat:
- Expose a versioned provider/catalog service preserving existing provider IDs and approved review aggregates; do not return private favorites, contacts or quote requests with catalog reads.
- Provide authenticated service operations for quotes, reviews, moderation and catalog edits, with explicit allowed operations, audit records and idempotency keys.
- Establish verified provider delivery, status receipts and follow-up behavior; return confirmation only when delivery actually occurs.
- Keep standalone account access and published URLs working; retain its existing records. Do not trust arbitrary company/user headers as authority.

This chat can inspect the source project but cannot deploy changes into it. Provide a paste-ready source handoff as part of implementation. Until its connection is ready, use a clear unavailable state—not copied demo providers presented as a connected marketplace. Existing private source records require an export from that project if an import is later requested.

## Technical implementation
- Reuse StormBuddy’s authenticated dashboard layout, company context, design controls and permission patterns. Use route files for each native view, with unique page metadata.
- Keep catalog/provider IDs separate from StormBuddy company IDs. Store company-private activity in dedicated company-scoped records with explicit grants and RLS; enforce user/company membership and permissions server-side.
- Use authenticated server functions for app actions and server-only calls to the source service. Configure any shared service credential securely; never reuse source database credentials or send StormBuddy session tokens to another origin.
- Reuse source pricing/category/display logic where appropriate, correcting geography inconsistencies and unsupported verification wording. Add pure validation/deduplication helpers and tests.
- Scope global marketplace administration separately from existing company owner roles. Record architectural rules in AGENTS.md.

## Verification and completion criteria
- Test native navigation, no second login, categories/search/filter/profile behavior, saves across sign-out/sign-in, quotes and follow-ups reading back, review persistence, and unauthorized company/admin access denial.
- Test desktop/mobile appearance and existing StormBuddy navigation. Use labeled test records and remove only those created for verification.
- After the source connection is deployed, verify confirmed quote delivery and replay safety end to end, shared catalog updates, and the standalone marketplace’s existing flows.
- Report completed versus blocked checks explicitly. Full integration is not complete until the source service and delivery are working; no paid provider, purchase or live lead import is authorized by this plan.
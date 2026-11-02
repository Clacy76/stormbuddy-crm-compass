# Paste into Roof Lead Matchmaker

Connect your existing marketplace to StormBuddy, preserving all existing accounts, records, source provider UUIDs and routes. StormBuddy now has native discovery/detail/saved/request screens and company-private activity; do not replace these with an iframe or second login.

## First deliverable: catalog contract
Publish `GET https://leadgen.stormbuddy.co/api/public/stormbuddy/v1/catalog` as a deliberately public, read-only catalog of approved public provider fields. Public catalog browsing must NOT expose contacts, quote requests, favorites or unpublished review bodies. Preserve the existing signed-in standalone catalog policy; use a narrow public-safe projection inside this handler rather than opening every table.

Return JSON:
```json
{"version":1,"providers":[{"id":"existing-provider-uuid","name":"Provider name","tagline":"...","description":"...","category":"Inbound leads","lead_types":["Replacement"],"service_areas":["Texas"],"price_per_lead":null,"price_per_appointment":null,"price_monthly":null,"min_commitment":"Quote on request","exclusive":false,"preferred":false,"preferred_rank":null,"provider_claims":"","source_url":null,"website":null,"based_in":"","avg":0,"count":0,"demo":false}]}
```
Categories: Inbound leads, Appointments, Canvassing & data, Freelancers. Prices are nonnegative USD numbers or null; links HTTPS or null; ratings 0–5, counts nonnegative integers. Label synthetic seed providers `demo:true`. Do not invent categories, prices, provider claims or verification evidence. Audit the old `price_from` versus new nullable prices and National/Nationwide fields before filling real data.

## Paid preferred-vendor placement
The owner requested prominent space for paid vendors. Include `sponsored:boolean` in each catalog provider (defaults to false when omitted). StormBuddy's Preferred Vendors section shows providers with BOTH `preferred:true` and `sponsored:true`, ordered by `preferred_rank`. Preserve generic unpaid preferred listings separately. Admin-controlled paid placement must be labeled Sponsored / paid placement and must NEVER modify customer review averages or imply verification. Source administrators must verify sponsorship entitlement before setting sponsored status. No price, subscription interval, payment product or checkout is authorized yet; do not invent one.

## Second deliverable: authenticated shared operations
Design and document a versioned server-to-server service for quote submission/status/follow-up, review publication/retrieval and explicitly authorized marketplace administration. Do NOT accept a StormBuddy browser token as your own session. Authenticate the calling service with a securely configured shared credential; requests must carry actor/company identifiers whose authority is verified by StormBuddy before dispatch. Restrict credentials to the required operations, validate payloads, preserve source IDs, audit administrative actions, and use idempotency keys for every write.

StormBuddy activity fields: company_id, actor user ID, provider_id, request UUID, contact_name, business_name, email, phone, service_area, lead_type, monthly_budget, message. Own requests/company staff only may access private activity. Company owners are NOT automatically global marketplace admins.

Return verified submission receipts with `remote_id`, `status` (submitted/delivered), `receipt_id` and `delivered_at`. Delivered requires a real receipt and timestamp. Existing quote inserts are not delivery: replace unsupported “sent” wording and implement verified provider destinations, delivery failure/retries and follow-up. Do not send live test requests to real providers without explicit approval.

Review aggregates must exclude rejected/unpublished reviews. Publicly readable review bodies must be moderated and intentionally published, without private actor/company identifiers. Preserve source reviews and expose no false “verified roofer” or “vetted partner” claims.

Admin operations require a separately protected platform role, never user-editable profile metadata or ordinary company ownership. Provide listing/category/preferred edits, moderation and audit/history with receipt confirmation. Do not enable a write operation until its secure contract is agreed with StormBuddy.

## Verification and return information
Test the standalone sign-in, catalog, saves, reviews, quote storage and existing routes. Test the public catalog for private-field leakage. Return the exact deployed service contracts, supported operations, role model, credential setup instructions, delivery evidence, and any remaining blockers. No database credentials should be copied into StormBuddy.

StormBuddy currently reads only the public catalog contract. Quotes/reviews/follow-ups remain saved but awaiting delivery/publication until the authenticated service is deployed and connected in the StormBuddy chat. No automated purchased-lead imports have been implemented.
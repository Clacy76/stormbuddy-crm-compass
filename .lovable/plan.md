# Stormy Marketing Center

## Build
- Extend the existing Marketing Center rather than replace email campaigns or Buddy Build.
- Add optional package selection with proposed Starter $99, Pro $199 and Growth $349 monthly pricing, explicitly separate from operations Stormy and phone agents. Selection records interest, not payment or active access; verified entitlements are server-controlled.
- Add company/service-area/site/brand-voice/approved-logo onboarding, editable content previews, version history, per-post approval, calendar with timezone and cancellation, and manual exports.
- Add useful original blog, platform-specific social, GBP and review-response drafting; SEO/metadata/local-keyword recommendations based on supplied facts. Stormy uses the same authorized tools.
- Report actual saved activity and connected performance only; no invented traffic, rankings, reviews or leads.

## Safeguards and assumptions
- No external post or new Stripe charge is enabled in this task without verified configuration and owner approval.
- LinkedIn and Search Console per-user connectors are available, but no OAuth clients are configured. Facebook, Instagram and GBP tenant connectors require an approved official connection path; never substitute a shared workspace account.
- Drafts/export remain useful while APIs are unavailable. Calendar dates indicate planned/manual publication, not a promise of automated delivery.
- Starter allows 2 blog drafts, Pro 4; Growth blog allowance is unspecified and will not be invented. Paid AI access stays blocked without an authorized entitlement; manual onboarding and package selection remain accessible.
- Weather statements need verified evidence; human review checks factual accuracy, permissions, copyright/privacy and required AI disclosure. Existing email/SMS safeguards are retained; no new sending capability.

## Technical approach
- Reuse campaigns permissions, marketing_brand, marketing_content, marketing_events and existing billing guards. Add tenant-scoped fields/version history and a protected marketing entitlement record with migrations and RLS.
- Use authenticated server functions, pure tested package/content rules and the existing Stormy skill registry. Approvals attach to a specific saved revision; editing invalidates approval.
- Verify real signed-in create/edit/reload/approve/cancel/export flows, tenant access and pricing/allowance tests; report connector/billing blockers and preview-only status.
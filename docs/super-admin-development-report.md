# StormBuddy Super Admin — November 6, 2026

## A. Changes
Added `/super-admin` with actual recorded company/profile/membership/CRM counts, subscription environment separation, audit activity, weather ingestion, campaign/accounting status, Buddy Build request overview and platform access management. Added a role-driven Super Admin sidebar link. Initial owner assignment uses Curtis's verified requesting identity, not a guessed account.

## B. Reused
Existing authentication, bearer middleware, design controls, company/CRM records, billing entitlements, marketing campaigns, QBO connections, website requests and weather ingestion. Existing demo Settings/Analytics pages remain untouched.

## C. Database
Migration 0047 adds separate platform roles and platform access audit with explicit grants/RLS; privileged access-change function checks caller, requires verified existing login, serializes changes and protects the last super admin. Company ownership and marketplace admin are not platform access.

## D. Integrations
No new provider, outgoing send, charge or deployment. Statuses derive from stored records and narrowly disclosed configuration presence. No secrets, financial tokens, customer records or private communications are returned.

## E. Tests
15 platform/permission tests passed. Owner authenticated desktop/phone flow passed: dashboard data loaded, last-super-admin demotion rejected, explicit same-role update succeeded, audit persisted on reload, mobile had no horizontal overflow. Build log reports OK. Partner-account and ordinary-user end-to-end denial remain unverified; pure role tests cover their intended rules.

## F. QC
PASS for owner dashboard and access flow; NOT VERIFIED for independent partner session and provider connectivity.

## G. Limits
Not a raw database console or tenant impersonation tool. No historical page-visit analytics, uptime probes, detailed runtime error feed, marketing-site revenue/checkout instrumentation or fulfillment editor. Registered profiles are not monthly active users. Counts include test tenants; last-30-day activity is capped at 1,000 events. Buddy Build status overview is read-only. Partners default to analytics-only; super admins can change access.

## H. Risks
Additive change, no tenant RLS relaxation. Full-access partners must be deliberately assigned super_admin; no blanket promotion or shared password. Initial owner assignment is audited.

## I. Release
Preview only, not published. Existing login works; super admin link is visible to platform roles. New partners first need a verified existing StormBuddy login, then Curtis can assign access by email.

## J. Next action
Owner review and partner account assignment. Instrument additional analytics only after agreeing what events to track.

## Operational controls follow-up
A. Global/company Stormy, all-AI and account switches with confirmation reason and restoration.
B. Existing admin dashboard/auth reused.
C. Migrations 0048–0050: operational flags, audited RPCs and restrictive suspension guards on 75 tenant tables.
D. No provider sends, billing changes or publish; signing and crew-token paths now check suspension.
E. 20 control/platform/permission tests passed; isolated tenant toggles/reload/restore and phone layout verified. Transcription delegates to guarded chat authorization.
F. PASS for control persistence and CRM guard; universal integration cutoff NOT VERIFIED.
G. clacy@tothpros.com has no existing login; current verified admin remains. External admin-client/background handlers require further audit.
H. Account cutoff preserves data and billing; global denial wins.
I. Preview only, not a release approval.
J. Create/verify the requested login before assigning it admin access; finish external-handler shutdown audit.

## Dark map and affected-area navigation
A. Replaced both CARTO dark layers and made hail alerts/toasts navigate to report locations; NWS warning action fits published polygon.
B. Leaflet, radar, markers, swaths, layer picker and existing deep links reused.
C. No database changes for map work.
D. OpenFreeMap with Vite-configured MapLibre worker; no API key, paid provider or Google requests in this check.
E. 24 focused tests passed; signed-in Dark and Storm radar each rendered one canvas, zero CARTO images, visible Oklahoma streets, radar and attribution. Actual dashboard hail click opened its report at 42.745/-73.855, zoom 12. Phone deep link rendered Oklahoma, with horizontal overflow found; grid minimum widths corrected, remaining shared header overflow requires separate review. Mobile warning-polygon fit remains unverified.
F. PASS for dark map rendering; notification navigation coverage partial.
G. Report points/radar estimates are not confirmed damage boundaries. Existing swath visualization unchanged.
H. Added browser-only MapLibre dependency; original light/satellite map choices preserved.
I. Preview only; not published. Separate Google roof-photo custom-domain credential issue remains unchanged.
J. Owner review on custom domain after approved publication; complete notification/mobile checks.

## Current Storm Center marketing capture
Authenticated `/dashboard/storm?lat=35.5&lng=-97.5&zoom=7&day=today` rendered the current CRM shell and map at 1920×1800; 42 tiles loaded. Official reports/warnings showed zero for that displayed window; radar overlay and stored hail are not proof of a currently active storm. The available session belongs to a real contractor tenant and renders personal/lead details. No public asset was released. Supported dedicated test-user session creation was unavailable; owner's verified identity belongs to the same real tenant. Privacy-safe test-tenant access is the exact remaining blocker. Private review captures remain temporary, not public assets.
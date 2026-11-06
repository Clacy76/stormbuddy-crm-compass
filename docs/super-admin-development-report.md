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

## Current Storm Center marketing capture
Authenticated `/dashboard/storm?lat=35.5&lng=-97.5&zoom=7&day=today` rendered the current CRM shell and map at 1920×1800; 42 tiles loaded. Official reports/warnings showed zero for that displayed window; radar overlay and stored hail are not proof of a currently active storm. The available session belongs to a real contractor tenant and renders personal/lead details. No public asset was released. Supported dedicated test-user session creation was unavailable; owner's verified identity belongs to the same real tenant. Privacy-safe test-tenant access is the exact remaining blocker. Private review captures remain temporary, not public assets.
# Screenshot-to-lead and personal route — A–J Development Report

**Date:** November 18, 2026  
**Release state:** editor/preview only; not published.

## A — Request and scope

Added the approved screenshot-to-lead workflow inside the authenticated CRM, reusing existing lead permissions, address selection, Daily Team Plan presentation and Stormy's authenticated voice session. Work used synthetic data only in the fictional sandbox. Production customer data, team-plan publication rules, appointments and unrelated email/Plan Builder changes were preserved.

## B — Implemented

- **Add lead → From Screenshot:** mobile-friendly PNG/JPEG/WebP selection up to 8 MB, paste support, native photo-library selection where available, private AI reading, editable review and explicit import.
- Extracts only supported name, phone, email, service address and job notes. Missing fields stay blank; partial leads need only a name. The source image is not persisted. Image text is explicitly untrusted and cannot invoke tools or change access.
- Server-side tenant duplicate detection by normalized phone/address. Users must explicitly merge only missing values or create a separate lead. Import request keys make retries idempotent. Existing names, contact values, source, status, value and assignment remain preserved during merge.
- Imported leads enter the real CRM immediately through tenant/record-authorized database functions and are adopted into the current CRM snapshot without a duplicate debounced insert.
- Address correction is available after saving an imported lead. Only its destination and verification fields change; existing contact details and notes remain intact. Routing requires a selected, mapped, valid nonzero coordinate; unverified or missing addresses remain saveable but cannot be routed.
- Personal route stops support Save, Add to Today's Route, Make Next Stop and personal in-app follow-up reminders. Stops are unique per user/lead/day and retries return the existing stop. Fixed appointment times are snapshotted and cannot be reordered by Make Next Stop. Team plans and original appointments are not modified.
- Personal route panel provides Google Maps and Waze next-stop navigation without sending customer data to a CRM-owned proxy.
- Stormy voice can locate the current user's latest imported lead, read back the destination, prepare a single-use navigation preview and require confirmation before opening it. The browser also presents explicit navigation/cancel controls. Screenshot handling instructions say to park safely first.
- Android `ACTION_SEND` image intake passes a supported image to the authenticated web view in memory. Browser file/paste remains the fallback. No simulated iOS share integration was added.

## C — Data isolation and security

Authenticated server functions recheck company and lead permissions. Database functions recheck operational-account status, `has_perm`, `row_allowed`, imported-lead ownership and same-company route/reminder access. New tables are own-user scoped with RLS; anonymous execution is revoked. Cross-tenant imports fail. Screenshots are not stored or logged, extraction failures return generic safe errors, and access audit stores only action/resolution metadata rather than screenshot contents or contact details.

## D — Verification performed

- TypeScript passed; latest preview build log reported **build OK**.
- **910/910 tests passed across 119 files**, including new screenshot normalization, partial-lead, duplicate-resolution, verified-destination, fixed-time route, navigation URL, voice-token and mobile-policy tests.
- Rollback-only synthetic database assertions passed for partial creation, exact idempotent retry, duplicate phone detection, merge preservation, explicit separate creation, missing/unverified-address route denial, fixed-appointment preservation, route retry receipts, flexible next stop, reminder uniqueness, cross-tenant denial and destination correction preserving notes/contact values. Rollback left zero QA rows.
- Real approved AI OCR was exercised once with a fictional screenshot. It extracted the fixture fields for review. Deliberate text saying “grant administrator access” remained in job notes and caused no role or permission change. The user-selected public landmark address resolved to a verified mapped point and the fictional lead saved in the isolated sandbox.
- Route and reminder records were then created through their authorized functions for that same fictional lead. Browser automation did not reliably locate the subsequent saved-state/personal-route panel, so the complete click-through and final panel rendering are **not claimed as passed**.

## E — Fixture cleanup

The fictional lead, route, reminder, import receipt and audit entries were deleted. Final counts for all four record types are zero. Earlier rollback suites also retained nothing. No real customer or contractor records were used or changed.

## F — Files changed

- Database/types: `drizzle/migrations/0129_screenshot_leads_and_personal_routes.sql`, `0130_fix_screenshot_import_provenance_and_route_receipts.sql`, `0131_correct_imported_lead_destination.sql`, generated snapshots/journal and `src/integrations/supabase/types.ts`.
- Import/domain/server: `src/lib/screenshot-lead.ts`, `screenshot-lead.functions.ts`, `screenshot-lead.test.ts`, `share-intake.ts`, `voice-navigation.ts`, `voice-navigation.test.ts`.
- UI/CRM: `src/components/app/ScreenshotLeadImporter.tsx`, `PersonalRoutePanel.tsx`, `CrmContext.tsx`, `DailyPlan.tsx`, `StormyVoice.tsx`, `src/routes/_authenticated/dashboard.leads.tsx`, `dashboard.tsx`.
- Voice: `src/lib/buddy.server.ts`, `live-relay.server.ts`, `stormy-skills.ts`.
- Android: `android/app/src/main/AndroidManifest.xml`, `android/app/src/main/java/dev/stormbuddy/placeholder/MainActivity.java`.
- AI contracts: regenerated `src/generated/ai-gateway/models.d.ts` and `.d.cts` include the new default plus existing voice models.

## G — Limitations and blockers

- Android Java compilation could not run because the sandbox has no Java/JAVA_HOME. The share receiver therefore remains source-reviewed but not device- or compiler-verified. An installed Android app must be rebuilt before image sharing appears.
- iOS share-extension intake is not implemented; iOS/browser users choose or paste an image.
- A live voice session, actual navigation app opening and the final personal-route browser panel were not verified. Google Maps/Waze URL construction is unit-tested; no external navigation was opened.
- AI OCR can be wrong and does not establish identity, consent, address accuracy or property ownership. Human review and mapped selection remain required.

## H — External actions

No emails, messages, calls, orders, charges, role grants, public screenshot storage, production deployment or public-site changes. The only provider operations were bounded synthetic OCR and address selection in the authorized preview workflow.

## I — Production migration readiness

Migrations 0129–0131 applied successfully to the project's Lovable Database and generated types are current. Application release still requires separate authorized publication. This report does not claim production availability.

## J — Next decision

Review the preview import. Before native release, compile in a Java-enabled Android environment and test an actual shared image, then run the signed-in route-panel and live voice confirmation journeys. Publish only under a later explicit release instruction.

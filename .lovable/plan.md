# Read-only audit: Stormy to Macy, and iOS replacement readiness

No code, settings or data were changed. This report covers what I found; nothing below gets built until you approve it.

## 1. Can Stormy directly invoke Macy in the separate Writer Market?
**Verified: No.** No API, login link, data transfer or status sync goes to the separate Writer Market project.
- Stormy's `handoffToMacy` tool (`src/lib/buddy.server.ts` line 371) only **opens the CRM's own Supplements page** (`/dashboard/supplements?job=…`). The code that does this is in `src/components/app/Stormy.tsx` lines 150-155.
- The skill registry marks it `status: "handoff"`, with no submit, pay or adjuster actions (`src/lib/stormy-skills.ts` line 58).
- Macy runs **inside this CRM**. Its engine was copied from Writer Market into `src/lib/macy.functions.ts` (`runMacyOnSupplement`). It saves to this CRM's own `supplements` table, and the statuses (Draft, Macy Analyzing, Contractor Review) exist only here. That file makes no outside network calls.
- Minor: Stormy's instructions still tell it that it is working with "demo data in a prototype" (`buddy.server.ts` line 424). That is out of date.
- **Unverified:** whether Writer Market itself offers an API that could be connected. I did not open that project.

## 2. Is the CRM ready to replace the existing iOS StormBuddy app?
**Verdict: Not ready for the App Store.** The development app shell exists, but its release identity, signing and push setup are all placeholders.

| Area | Status | Evidence |
|---|---|---|
| Native wrapper | Verified present (Capacitor app shell that loads the live CRM) | `capacitor.config.ts`, `ios/App/`, `android/` |
| Mobile layout | Partly verified earlier (phone checks on WishBox and storm maps). Not every screen was checked | — |
| Sign-in | Uses the hosted CRM sign-in. Google/OAuth return to the app is **unverified** | `mobile/release.json` |
| Camera, photos, location | Permission text is present | `ios/App/App/Info.plist` lines 6-9; `src/lib/mobile.ts` |
| Push notifications | **Blocked.** `pushConfigured:false`, no Apple push setting in the entitlements, Apple/Firebase push keys absent | `App.entitlements`, `mobile/release.json` |
| Deep links | **Blocked.** Applinks are declared, but the domain verification file `public/.well-known/apple-app-site-association` does not exist, and `associatedDomainVerified:false` | `App.entitlements`, `public/` |
| Bundle ID / identity | **Blocked.** The app uses a placeholder ID, `dev.stormbuddy.placeholder`. It must be replaced with the existing App Store app's real ID so it installs as an update | `project.pbxproj` lines 321/343, `mobile/release.json` |
| Signing / TestFlight | **Blocked.** Apple Team ID is empty and no signed build exists | `mobile/release.json`, `project.pbxproj` |
| Privacy | Partial. `PrivacyInfo.xcprivacy` is a 3-line stub, the privacy policy link is empty, and the account-deletion process is unverified | `ios/App/App/PrivacyInfo.xcprivacy`, `mobile/release.json` |
| In-app purchases | Turned off on purpose (sign-up is handled outside the app) | `src/lib/mobile-policy.ts` |
| Build checks | Validation scripts and the automatic check workflow exist. A build on a real device is unverified | `scripts/mobile-check.mjs`, `scripts/mobile-prepare.mjs`, `.github/workflows/mobile-validation.yml` |

## Critical blockers (they need your information, not code)
1. The existing iOS app's bundle ID and Apple Team ID.
2. Apple push key (APNs) and Firebase setup.
3. Privacy policy link and the privacy details for the App Store listing.
4. A way to sign the app, then testing on a real device through TestFlight.

## Possible next steps if approved (separate from this audit)
- Add the domain verification file for deep links.
- Fill out the privacy file.
- Update Stormy's out-of-date "prototype" wording.
- Connect the Writer Market only after it provides a documented, secured API.

# StormBuddy native app handoff

## Architecture
Capacitor 8 hosted shell. The installed app loads only `https://newlook.stormbuddy.co`; SSR, server functions, provider callbacks, webhooks and privileged credentials remain on the hosted CRM runtime. `mobile/www` contains local startup and offline pages only. No secret, service key, signing key, push credential or private tenant data belongs in `mobile/`, `ios/`, `android/` or frontend bundles.

Native authentication uses the hosted same-origin session; no cross-origin credentialed API or wildcard CORS was added. Native Google/Lovable sign-in is intentionally disabled until a verified app-link return flow is implemented and tested. Native signup is hidden; existing customer email/password sign-in remains available.

## Native capabilities
- Camera and device photos upload to existing private lead photo storage, still constrained by tenant storage and lead edit permissions.
- Photo/document sharing writes temporary cache files and deletes them after sharing.
- Current location is requested only after tapping **Use my location** in canvassing.
- External links open in the system browser through an allowlist (`https`, `mailto`, `tel`).
- Android back closes dialogs, navigates within CRM history, or minimizes from Command Center.
- Offline status blocks form submissions and CRM autosave attempts; no tenant data is cached or queued offline.
- Push registration stores a token only for an authenticated member of the selected active tenant and is revoked on sign-out. Registration is blocked until APNs/FCM setup is configured. No sender or delivery path was implemented.

## Payments
Native purchase entry points are disabled in the UI and rejected server-side using the native user-agent marker. Existing customers may sign in and use previously purchased company access. Do not add Stripe, external upgrade links or IAP until Apple and Google policy review confirms the storefront model.

## Existing store identity
No existing bundle ID, Android application ID, team ID, signing reference or store project was found. The checked-in IDs are `dev.stormbuddy.placeholder` for development only. Production checks and native Release/preRelease hooks fail until real identities and verified release prerequisites are supplied.

## Commands
```bash
bun install --frozen-lockfile
bun run mobile:check
bun run mobile:prepare
bun run mobile:android
bun run mobile:ios
bun run mobile:check:production
```
Requirements: Node/Bun, Android Studio and JDK supported by Capacitor 8 for Android; macOS with Xcode for iOS. This sandbox has neither Xcode nor an Android SDK; no APK/AAB/IPA, emulator or device test was produced.

Generated targets: iOS 15+, Android API 24+ with compile/target API 36. Match the current Capacitor 8 toolchain requirements before building. After restoring identity in `mobile/release.json`, prepare development projects first, verify generated IDs/version counters, then run production validation. Native Release tasks invoke the production validator automatically; placeholders cannot pass.

Unsigned/signed build commands on a configured workstation:
```bash
# Android (JDK + Android SDK installed)
bun run mobile:prepare
./android/gradlew -p android assembleDebug
# After identity, policy and signing prerequisites pass:
bun run mobile:prepare:production
./android/gradlew -p android bundleRelease
# iOS, macOS/Xcode only; signing remains managed in Xcode/secure CI:
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug -sdk iphonesimulator CODE_SIGNING_ALLOWED=NO build
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release -archivePath /tmp/StormBuddy.xcarchive archive
```
Android release signing must be wired to the existing secure keystore outside the repo; `androidSigningReference` is a release prerequisite/reference, not an implemented secret loader. Apple Team ID must be selected in Xcode before archive. Upload only into the existing App Store Connect/Play Console app records, incrementing version/build counters above their last released values. Use TestFlight/internal testing before submission, supply working reviewer accounts, and review all screenshots for tenant privacy.

## Auth, domain and privacy prerequisites
The native shell has no standalone `capacitor://` API origin: hosted pages use the production HTTPS origin. Do not loosen CSRF or add `Access-Control-Allow-Origin: *` with credentials. Domain association files cannot be truthfully generated without the existing Apple Team ID/bundle ID and Android signing certificate SHA-256. Restore them from the existing store apps and configure association paths for CRM/app auth. No implicit token import from deep-link fragments; code-bearing OAuth links currently show an explicit unsupported state. Password-reset return is not yet verified on device.

Filesystem privacy manifest declares file-timestamp reason C617.1 and UserDefaults reason CA92.1. The empty collected-data manifest list is only a skeleton, not a claim that CRM collects nothing: complete Apple privacy labels and Play Data safety for account/contact data, lead addresses, photos, location on request, push tokens, business documents, diagnostics and optional AI processing. No background location permission or analytics tracker was added. Configure retention/deletion deadlines and responsible operators before setting `accountDeletionOperationsVerified`.

## Official policy references checked November 6, 2026
- Apple App Review Guidelines, 3.1.3(c) enterprise services, 3.1 payments, 4.2 minimum functionality and 5.1.1(v) deletion: https://developer.apple.com/app-store/review/guidelines/
- Google payments: https://support.google.com/googleplay/android-developer/answer/9858738?hl=en
- Google payments interpretation: https://support.google.com/googleplay/android-developer/answer/10281818?hl=en
- Google account deletion: https://support.google.com/googleplay/android-developer/answer/13327111?hl=en
- Capacitor configuration/security: https://capacitorjs.com/docs/config and https://capacitorjs.com/docs/guides/security
Apple organization-sold employee access may qualify for enterprise services; consumer/single-user sales are not automatically exempt. Google digital business software generally requires Play Billing when sold in-app. Native access-only design avoids new checkout but still needs store reviewer approval. Capacitor `server.url` is primarily documented for development/live reload: this hosted architecture requires explicit production security and App Review acceptance, not an assumption of approval.

## Development report (A–J)
A. Actual Capacitor config/projects, local failure pages, mobile adapters/settings/privacy, checkout guards and scripts/CI added.
B. Existing hosted CRM/auth, company permissions, lead-photo storage, guide PDFs and canvassing reused; screenshot assets untouched.
C. Migration 0051 added user/tenant-scoped native devices and own-account deletion requests with explicit grants/RLS. No customer rows deleted.
D. Nine Capacitor plugins registered; APNs/FCM not connected, OAuth native return blocked rather than faked. No sends/charges.
E. 22 mobile/control/permission tests pass (including camera web fallback, location denial and offline write guard); Capacitor sync succeeds for both platforms; plist files parse; production validator intentionally fails for missing identity/release prerequisites. Signed-in phone settings/error path, offline banner and privacy screen verified with no horizontal overflow. Preview build log reports build OK. Device registration positive flow, real RLS multi-user denial and deletion persistence were not exercised; those remain acceptance checks before release.
F. PASS for available web/config checks; native compilation/device behavior, push delivery and native session return NOT VERIFIED.
G. Real store identity/signing/toolchains, native OAuth, push sender, deletion processing/privacy disclosures and brand assets block release. Universal shutdown audit from prior work remains separate.
H. Native libraries load through platform-aware adapters; no static SSR export attempted. Hosted code must be deployed before native wrappers can receive these new features; current production was not changed.
I. Development skeleton and preview code only; no signed IPA/AAB/APK, store submission or production deploy.
J. Restore existing app IDs and signing lineage, configure verified auth/domain/privacy, and run physical-device acceptance tests before store updates.

## Release blockers
1. Supply the exact existing App Store bundle ID, Apple Team ID, Google Play application ID and Android signing key reference from store accounts. Never commit private keys.
2. Add Apple App Site Association and Android asset links on the production origin, verify them, then enable native OAuth return testing.
3. Configure APNs/FCM credentials, add `GoogleService-Info.plist` / `google-services.json` outside source control, set `NATIVE_PUSH_CONFIGURED=true`, and implement an approved sender.
   Capacitor iOS emits an APNs token; Android emits an FCM token. Do not send an iOS APNs token to FCM as a registration token. A platform-aware sender or verified Firebase iOS registration adapter is still required. Add the APS environment entitlement matching the provisioning profile only after existing identity is restored. The setup flag is an operator readiness attestation, not proof of provider delivery.
4. Confirm store payment policy; native checkout stays disabled.
5. Publish a privacy policy URL, complete Apple privacy labels and Play Data safety, and operationalize deletion request review/retention. Current deletion is a recorded request, not immediate deletion.
6. Replace generated icons/splash assets with approved brand assets.
7. Test camera, photos, location denial, back button, keyboard, sharing, notifications, sign-out revocation and existing-session migration on physical devices.

## Existing-app upgrade and data migration
Upgrades must use the same store identity and signing lineage. Existing native local data is unknown; inspect the old app for local drafts/session storage and implement a reviewed migration only if needed. This CRM stores business records on the hosted backend and does not create offline copies.
## iOS release preparation (Nov 7, 2026)
Done in code:
- `App.entitlements` declares `applinks:newlook.stormbuddy.co`; the app only opens allowed CRM paths (dashboard, home, auth, reset-password, account-privacy, `/sign/<token>`, `/crew/<token>`, `/qxo-demo`) via `safeNativePath`.
- `https://newlook.stormbuddy.co/.well-known/apple-app-site-association` is served by `src/routes/[.]well-known/apple-app-site-association.ts`. It returns 404 until the owner sets the `IOS_APP_IDS` secret (format `TEAMID.bundle.id`, comma separated). Placeholder IDs are rejected.
- `PrivacyInfo.xcprivacy` now lists collected data (name, email, phone, addresses, photos, coarse location, push token, user content, crash data), all for app functionality, linked to the user, no tracking. The owner must confirm it matches the App Store privacy answers.
- Photo capture checks the signed-in session, photo-library permission (full or limited), cancel and a 15 MB limit.

Owner-supplied values still required (never invent): the existing app's bundle ID and Apple Team ID (`mobile/release.json`, Xcode project), `IOS_APP_IDS` secret, public privacy policy URL (`/account-privacy` is a deletion-request page, not a policy), APNs key + Firebase config, signing certificate/profile, App Store Connect access for TestFlight. Then run `node scripts/mobile-check.mjs --production`.

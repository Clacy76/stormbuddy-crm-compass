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

## Release blockers
1. Supply the exact existing App Store bundle ID, Apple Team ID, Google Play application ID and Android signing key reference from store accounts. Never commit private keys.
2. Add Apple App Site Association and Android asset links on the production origin, verify them, then enable native OAuth return testing.
3. Configure APNs/FCM credentials, add `GoogleService-Info.plist` / `google-services.json` outside source control, set `NATIVE_PUSH_CONFIGURED=true`, and implement an approved sender.
4. Confirm store payment policy; native checkout stays disabled.
5. Publish a privacy policy URL, complete Apple privacy labels and Play Data safety, and operationalize deletion request review/retention. Current deletion is a recorded request, not immediate deletion.
6. Replace generated icons/splash assets with approved brand assets.
7. Test camera, photos, location denial, back button, keyboard, sharing, notifications, sign-out revocation and existing-session migration on physical devices.

## Existing-app upgrade and data migration
Upgrades must use the same store identity and signing lineage. Existing native local data is unknown; inspect the old app for local drafts/session storage and implement a reviewed migration only if needed. This CRM stores business records on the hosted backend and does not create offline copies.
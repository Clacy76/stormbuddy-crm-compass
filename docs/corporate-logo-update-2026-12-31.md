# Storm Buddy corporate logo update — December 31, 2026

## Scope and assets
Main-project presentation-only update. Exact local versioned transparent PNGs imported as `src/assets/stormbuddy-industrial-wordmark.png` (1983×793) and `src/assets/stormbuddy-protection-shield.png` (1082×1454). SHA-256 checks match both uploads byte-for-byte. No generation, redraw, recolor, asset upload or external service used.

Wordmark replaces corporate imagery in QXO demo, dashboard expanded/collapsed sidebar and PartnerOfficeShell. Shared `/oauth-app-logo.png` is an exact wordmark copy, also consumed by the Gmail information page and auth email layout. Email image sizing preserves the source aspect ratio; no email was sent. Browser and Apple touch icons are proportionally downscaled/padded copies. Existing root icon links already point to these filenames and remain unchanged.

Old `src/assets/stormbuddy-logo-cropped.png` retained. Previous public favicon, Apple touch icon and OAuth logo retained under `public/brand-archive/`. Protection shield retained unused: no suitable existing Field/Protection brand badge identified; no new UI added.

## Changed source files
- `src/routes/qxo-demo.tsx`
- `src/routes/_authenticated/dashboard.tsx`
- `src/components/app/PartnerOfficeShell.tsx`
- `src/routes/oauth/gmail.tsx`
- `src/lib/email-templates/auth-email-layout.tsx` (logo presentation only)
- Public brand files, local approved artwork, this report and `roadmap.md`.

## Verification
- Fresh automatic build evidence: build OK, December 31 at 05:13:07 UTC.
- `oj typecheck -b --noEmit`: exit 0.
- Existing focused tests: 28/28 across QXO enrollment/rules, Partner Office behavior/access and route matching.
- Public `/qxo-demo` and `/oauth/gmail`: desktop 1280×1800 and mobile 390×844, light/dark; loaded original 1983px image, no horizontal overflow, no unexpected page or same-origin HTTP/request errors.
- QXO: unchanged `× QXO Partner Demo`, corporate-email input, secure-link control, exact noindex metadata and isolated-simulation label verified. No real email entered/submitted; no enrollment or orders exercised.
- Real PartnerOfficeShell rendered in isolated synthetic browser fixture (no session/customer/backend access): desktop expanded and 48px collapsed rail, mobile drawer, light/dark, preserved roofer photo. Not an authenticated route acceptance check.
- QXO screenshots: `/tmp/browser/corporate-logo/qxo-demo-desktop-light.png`, `qxo-demo-desktop-dark.png`, `qxo-demo-mobile-light.png`, `qxo-demo-mobile-dark.png`. Browser script: `/tmp/browser/corporate-logo/check.py`. These are temporary sandbox evidence, not deployed assets.

## Limits and release state
Authenticated `/dashboard` and `/partner-office` routes not exercised with live identities/data. Dashboard shares the reviewed logo markup but its complete authenticated rendering remains unverified. No live data reads/writes, permission changes, backend changes, migrations, connections, orders, email sends, domain/settings changes or publishing. Other projects/websites, including Stormbuddy 2.0, not edited in this main-only scope.

Owner access: unchanged, not reassigned or independently reverified. QXO/partner authorization controls retained; focused tests passed, verified-email round trip deliberately not run. No provider charges or generated-media cost; exact Lovable credit cost unavailable in this environment. Publication requires Curtis's separate approval; no deployment attempted.

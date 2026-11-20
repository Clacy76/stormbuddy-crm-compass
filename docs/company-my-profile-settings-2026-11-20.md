# Company Profile and My Profile — November 20, 2026

## A. Changes

- Added **Company Profile** and **My Profile** to the existing signed-in **Settings & Admin → Settings** destination.
- Exact route: `/dashboard/admin`; anchors: `#company-profile` and `#my-profile`.
- Company Profile edits company name, business phone/email, street address, unit, city, state and ZIP. Owners can preview, upload, replace and remove the company logo.
- My Profile edits the signed-in user's name, contact phone/email and address. Contact email is separate from the read-only sign-in email; no authentication-email change flow was added.
- Settings is now available to sales users for My Profile. Admin-only team, integration and audit destinations remain restricted.
- Added client/server validation, loading, error, warning and success feedback, responsive layouts and safe PNG/JPEG/WebP signatures with the existing 2 MB bucket limit.

## B. Reused components and data

- Reused `companies.name`, `profiles.display_name`, the existing private `company-branding` bucket and `company_branding` record.
- Reused the existing Accounting invoice-logo consumer and routed its uploader through the same owner-checked server function.
- Preserved Appearance, Stormy, proposal email, team/seats and integration settings.

## C. Database changes

Applied migrations:

- `0135_company_and_personal_profile_settings`: business fields on `companies`; private `user_contact_details`; owner-only company branding table/storage mutations; member-only logo reads remain.
- `0136_save_my_profile_settings`: atomic caller-owned display-name/contact save. It never changes Auth email.

Existing profile emails were copied only as initial private contact emails. Personal phone/address/contact email are user-scoped; display name remains in the existing team directory.

## D. Integrations

No external provider, paid service, email, order, charge or deployment integration was added. Logo files remain in private Lovable Cloud storage and use browser-safe signed preview URLs.

## E. Tests run

- 36 focused validation/logo/navigation/permission tests passed.
- Full suite: **137 files, 1,040 tests passed**.
- `oj typecheck -b --noEmit` passed.
- Preview build log: **build OK** at `2026-11-20T02:01:40Z`.
- Seven rollback-only database checks passed: sales recognized without ownership; sales company/branding/storage writes blocked; outsider private-contact read/write blocked; atomic personal save verified and rolled back.
- Signed-in fictional owner sandbox: company fields saved/reloaded; invalid image rejected; PNG upload and rendered preview persisted; WebP replacement persisted and rendered; removal persisted; no browser errors.
- My Profile saved/reloaded unchanged values and preserved sign-in email. No real name/email/address values were altered.
- Sales-role sidebar preview reached Settings without Team, Integrations or Audit. This was display-only role preview, not a separate sales login.
- Mobile 390 px: no horizontal overflow.
- Existing **Accounting → Accounting** tab rendered the same uploaded private logo; test logo then removed.
- Cleanup query confirmed zero test memberships, sandbox identities or logo objects; fictional company contact fields and Curtis's display name were restored.

## F. QC

**PASS WITH NOTED LIMITATIONS** for preview implementation and tested paths.

## G. Known issues / not verified

- Temporary sales-user creation was unavailable because approval could not be collected in this context. A separate real sales login and its read-only Company Profile rendering were therefore **not browser-verified**. Sales sidebar rules, unit tests and direct database denials were verified instead.
- A forced database failure between new-logo upload and branding-record replacement was not fault-injected. The implementation deletes the new upload on that failure and retains the prior branding reference; invalid-file preservation was browser-tested.
- Authentication email is intentionally not editable here.

## H. Breaking risks

The shared database policies are applied now. Older deployed non-owner Accounting logo controls fail closed rather than permitting unauthorized branding changes. All other schema changes are additive and existing branding reads remain available to members.

## I. Release readiness

Preview-ready. **Not published.** Preview:

`https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app/dashboard/admin`

Existing live domain remains `https://newlook.stormbuddy.co`; this feature requires a separately authorized publish before its new UI appears there.

## J. Next action

Open **Settings & Admin → Settings** in the preview. Use **Save Company Profile**, **Save My Profile**, and the logo controls. For additional acceptance, sign in as an actual sales member and confirm Company Profile is read-only while My Profile saves normally.

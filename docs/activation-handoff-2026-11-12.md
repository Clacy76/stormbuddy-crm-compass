# Supplier activation and access-gate handoff — November 12, 2026

## A. Requested result
Identify why no new supplier interface is visible on the live CRM, verify exact configuration presence without reading values, separate live database enforcement from unpublished UI, finish focused QA, and provide a concrete secure activation/release handoff. No production operation, order or silent publish was performed.

## B. Exact configuration presence — names only
At the final check, all four required provider values were **ABSENT**:
- `QXO_CLIENT_ID_UAT`
- `QXO_API_SITE_ID`
- `ABC_CLIENT_ID_SANDBOX`
- `ABC_CLIENT_SECRET_SANDBOX`

`SUPPLIER_TOKEN_KEY` is present. No values, prefixes, hashes or derived characteristics were read or disclosed. No old production credential was reused.

Secure native entry: open `https://lovable.dev/projects/57bab958-80ba-4682-a74a-cdec72e772d6`, then **More → Settings → Secrets**. Enter the four existing provider-issued values there, never in chat. The optional `requires_secure_form` chat-card identifier is not an available tool in this session; the project editor's native Secrets form is the supported secure entry route.

### QXO — exactly two entries
- `QXO_CLIENT_ID_UAT`: copy the **Client ID** from the existing QXO **UAT** public-client application for which Alex Castner confirmed callback registration. QXO uses S256 PKCE; do not add a client secret.
- `QXO_API_SITE_ID`: copy the existing **apiSiteId** from that same UAT site/application configuration.

To verify they belong to UAT before entry: the source page/application must be labeled UAT/sandbox (not production), and its registered redirect must be exactly `https://newlook.stormbuddy.co/api/public/suppliers/callback`. After entry, only read-only UAT OAuth/account/site verification is authorized; no order.

Old Cloudways values cannot be retrieved by this project or this agent. No Cloudways credential store is connected. If those are the only copies, Curtis/Alex must retrieve the two existing UAT values from that provider configuration; no replacement value has been invented.

### ABC — exactly two entries
- `ABC_CLIENT_ID_SANDBOX`: Client ID from Penny Simpson's NEW **Storm Buddy 2.0** sandbox application.
- `ABC_CLIENT_SECRET_SANDBOX`: confidential-client secret from that same NEW sandbox application.

Verify the portal says Sandbox, not production. Requested scopes: `pricing.read order.read order.write product.read account.read location.read offline_access`. ABC callback registration remains **UNKNOWN**; Penny/ABC must confirm this exact redirect on that app:
`https://newlook.stormbuddy.co/api/public/suppliers/callback`

The TPA user's password stays in the supplier email and is entered only on ABC's official authorization page during the later read-only connection check.

## C. Live versus preview — precise state
- Primary live URL: `https://newlook.stormbuddy.co`; it responds HTTP 200.
- Current preview: `https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app`; direct unauthenticated HTTP inspection returns the expected preview-login 401.
- Signed-in browser comparison of `/dashboard/materials?supplier=ABC%20Supply`:
  - **Preview:** ABC connection/settings, delivery service/contact fields and exact missing-secret warnings are present.
  - **Live:** older Material Order is still served; ABC connection/settings and delivery contact fields are absent.
- Therefore the new UI is **not published**. Publishing is required to make the tested interface visible at newlook.stormbuddy.co.

## D. Access gate is already enforced on the shared live backend
Migration history inspection confirms applied entries through:
- `0081_qxo_public_client_pkce`
- `0082_gate_crm_company_creation`
- `0083_abc_sandbox_order_fields`

Live database function inspection confirms:
- `create_company` rejects a signed-in non-super-admin with `CRM access requires approval` before inserting a company/member.
- `decide_crm_access` requires super admin and creates company ownership only for an approved pending request.
- `claim_unclaimed` requires a platform super admin who also owns the company.
- These functions are not executable by `anon`; `authenticated` and `service_role` have execute privileges.

**Conclusion:** migration 0082 is applied to the same backend used by preview and the published app, so its server-side restrictions are active on live now even though the new onboarding/access-request UI is unpublished. The old published UI can therefore look different from the enforced backend behavior. This is not a blanket "preview-only" security gate.

## E. QA completed in this handoff
- Signed-out preview signup switched to Create account correctly and contains no direct company-creation field.
- Signed-in preview Super Admin → CRM access requests loaded successfully and displayed `No requests yet`.
- Preview ABC setup showed both missing ABC names and the new delivery fields.
- Live/preview comparison generated no ABC or QXO request and no browser page error.
- No Connect, Load accounts, Submit, order, provider sign-in or production action was clicked.
- Earlier same-source checks remain applicable: 36 focused supplier tests passed; typecheck and build passed; signed-in draft/reload and rolled-back database guards passed; full suite was 606 passed with two unrelated pre-existing voice-billing failures.
- Latest preview build at the handoff start: `build OK` at 17:16:53 UTC.
- Fresh basic security scan: no issues found. It does not run deep code analysis; the older deep scanner entries remain stale and reported no findings.

## F. QC
- **PASS:** configuration-name check, live/preview UI distinction, shared live backend function enforcement, signup/access-review rendering, disconnected supplier setup, and no supplier network calls.
- **NOT VERIFIED:** actual QXO/ABC OAuth, returned accounts/sites/branches, live catalog/pricing, ABC callback registration, any supplier order or receipt. Missing credentials prevent those checks.

## G. Remaining limitations
- All four provider values are absent; connection cannot start.
- ABC callback registration is unconfirmed.
- Old Cloudways values are inaccessible here.
- Two unrelated voice-billing tests remain red.
- Deep security scanners are stale; only the fresh basic scan completed in this handoff.

## H. Risks
- Publishing changes the visible UI and deploys server code, but does not invent credentials or contact suppliers.
- Secrets entered after a publish require a subsequent publish for the published server runtime to receive them; entering them before the single release avoids that extra release.
- A wrong environment/client/site pairing must fail closed; no production fallback or ambiguous retry is allowed.

## I. Release decision
The tested app release is prepared, but **not published** because the earlier explicit no-publish instruction still stands. One owner decision is required: approve publishing the final handoff commit reported in chat. Recommended order is: enter the four values securely and obtain ABC callback confirmation first, then publish once, then perform read-only sandbox/UAT connection checks.

Publishing is not supplier activation. Account/catalog/pricing verification remains read-only, and every order remains prohibited without separate explicit authorization.

## J. Immediate next actions
1. Curtis enters the four existing values in the native Secrets form using the environment checks above.
2. Penny/ABC confirms the exact callback on Storm Buddy 2.0 sandbox.
3. Curtis explicitly approves publishing the reported final handoff commit.
4. After deployment, run only read-only QXO UAT and ABC sandbox sign-in/account/site/branch/catalog/pricing verification. No production operation or order.

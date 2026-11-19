# QXO 2.0 UAT verification — November 19, 2026

## Recovered public client follow-up — 06:20 UTC

### Observed provider result

A single safe, unauthenticated GET was sent to the configured UAT authorization endpoint using the recovered **public** client ID, `response_type=code`, exactly `openid offline_access`, the canonical callback `https://newlook.stormbuddy.co/api/public/suppliers/callback`, and a fresh high-entropy state plus S256 PKCE challenge. The state and verifier remained in process memory only; no full authorization URL, state, challenge, verifier, cookie or response body was logged.

QXO returned **HTTP 400** with a QXO HTML page displaying **“Client not found.”** There was no form, username/email field, password field, consent screen or redirect. This is a provider rejection **before login**, not evidence of an invalid callback and not a successful login handoff. Client validation failed before redirect validation, so callback acceptance remains unverified in this attempt.

**Configuration recommendation:** do **not** save this recovered ID as `QXO_CLIENT_ID_UAT`. Alex/QXO needs to identify the enabled UAT public client, or enable this client in the UAT realm `https://identity-uat.qxo.digital/realms/becnus` and associate the exact canonical callback. Saving the rejected ID would reproduce the same provider error.

### Runtime configuration and safety

- `QXO_API_SITE_ID` is present in secure project configuration and visible to the **preview** server. The signed-in preview now reports only `QXO_CLIENT_ID_UAT` missing.
- The **live** server still reports both `QXO_CLIENT_ID_UAT` and `QXO_API_SITE_ID` missing. No publish occurred after Curtis saved the site ID, so this follows the established preview-versus-published propagation behavior.
- No credential was saved or changed programmatically. No production authorization test was made.
- No login, consent, redirect follow-up, callback invocation, authorization-code exchange, token request, account read, order, webhook, email, Cloudways action or provider account change occurred.
- No application code, ABC integration, weather code, database row or OAuth-state row was changed. Documentation and the roadmap record this follow-up only.

## Initial result at 05:42 UTC (superseded by the follow-up above)

| Stage | Status | Evidence |
|---|---|---|
| UAT configured | **BLOCKED — two secure settings absent** | `SUPPLIER_TOKEN_KEY` is present. `QXO_CLIENT_ID_UAT` and `QXO_API_SITE_ID` are absent from the project's secure configuration and from the server environment visible to this audit. Both signed-in preview and live Material Order screens report exactly those two missing names; Connect supplier and Load verified accounts are disabled. No value was displayed. |
| Production configured | **NO** | `QXO_CLIENT_ID_PRODUCTION` is also absent. No production connection or request was attempted. QXO uses public-client PKCE; no `QXO_CLIENT_SECRET` is required or requested. |
| Realm, PKCE and callback | **PASS for current implementation and public metadata** | UAT and production discovery documents returned HTTP 200 and confirm the configured issuers, authorization/token endpoints, authorization-code grant and S256 support. The app generates `response_type=code`, `scope=openid offline_access`, a fresh S256 challenge and the exact canonical callback below. No real QXO authorization URL could be generated at runtime without the UAT client ID. |
| Callback route | **PASS for safe deployed behavior** | Preview and live callback URLs each returned HTTP 302 to `supplierConnection=invalid` when opened without code/state. No OAuth state was created or consumed. The canonical callback is `https://newlook.stormbuddy.co/api/public/suppliers/callback`. Alex Castner's November 12 registration confirmation is recorded in the roadmap and Curtis reiterated it; this audit did not have QXO portal access, so portal registration was not independently re-inspected. |
| Company connected | **NO** | Database aggregate reads found zero QXO `supplier_connections`, zero QXO credential rows and zero QXO OAuth-state rows. No existing authorized read session was available; no login, consent, code exchange, refresh or token mutation occurred. |
| Accounts / branches | **BLOCKED for provider verification; local parser FIXED** | QXO's current public OpenAPI was retrieved over HTTP 200. Its `AvailableAccounts` schema uses top-level `accounts`, `accountLegacyId`, and an account-bound `branch`. The old parser looked for other ID fields and could discard every documented account. A shared parser now handles that exact schema, preserves account/branch binding, filters closed/inactive choices and retains older response shapes in both account-loading paths. No real account or branch response was available, so provider accessibility remains unverified. |
| Catalog | **BLOCKED** | The implemented UAT path and query names match the public specification: `GET https://uat-api.qxo.com/v2/rest/com/becn/itemlist` with `accountId`, `filter`, `showSkuList`, `pageSize` and `pageNo`. No authenticated product response was available; catalog response mapping and item availability remain unverified. |
| Account pricing | **BLOCKED** | The implemented path matches `GET https://uat-api.qxo.com/v2/rest/com/becn/pricing` with `accountId` and `skuIds`. Existing pricing-parser tests pass against the documented `result.priceInfo` / `unavailableSkuList` shape. No account price was returned or claimed. |
| Job-linked draft preparation | **PASS with fictional data only** | In Curtis's authorized non-sandbox internal test workspace, the normal Jobs screen created `QA QXO UAT — fictional, not a customer`. Material Order then saved and reopened an unpriced QXO draft (`QA-QXO-UAT-0539`, item `413335`, 1 BDL) linked to that job. Submission stayed disabled, no account/branch was invented and browser-level QXO request blocking recorded zero QXO requests. The temporary job, draft and draft event were deleted; final QA-job and QA-draft counts are zero. |
| Supplier orders | **NONE** | No UAT or production submission, status lookup, receipt or order mutation occurred. Existing older sandbox training history (one simulated DEMO receipt and four drafts in a separate QXO training tenant) was preserved and is not evidence of provider connectivity. |

## Exact environment and read paths inspected

- UAT issuer: `https://identity-uat.qxo.digital/realms/becnus`
- UAT authorization: `https://identity-uat.qxo.digital/realms/becnus/protocol/openid-connect/auth`
- UAT token: `https://identity-uat.qxo.digital/realms/becnus/protocol/openid-connect/token`
- Production issuer: `https://login.qxo.com/realms/becnus`
- Production authorization: `https://login.qxo.com/realms/becnus/protocol/openid-connect/auth`
- Production token: `https://login.qxo.com/realms/becnus/protocol/openid-connect/token`
- API bases: `https://uat-api.qxo.com` and `https://api.qxo.com`
- Accounts: `GET /v1/rest/com/becn/accounts`
- Branches: `GET /v3/rest/com/becn/branchData?pageNo=1&pageSize=100`
- Exact callback for both authorization and code exchange: `https://newlook.stormbuddy.co/api/public/suppliers/callback`
- Token requests identify the environment-bound public client in the form body with the PKCE verifier; no client secret or Basic authorization is used for QXO.

The public OpenAPI marks `profileId` as required for Accounts but declares it `in: path` even though the documented path has no placeholder. The current request relies on the authorized user context and does not invent a profile ID. This specification ambiguity remains for the first authorized account read; it was not treated as evidence for an untested request change.

`QXO_API_SITE_ID` is used in the documented order body. The public account, branch, item-list and pricing GET definitions do not require it as a query parameter, so the unused site ID on those reads is not a defect.

## A. Changes

- Added `parseQxoSetup` in `src/lib/qxo-rules.ts` for QXO's documented `AvailableAccounts` response and legacy account/branch shapes.
- Reused it in `src/lib/supplier-adapters.server.ts` and the sibling `qxoAccounts` path in `src/lib/qxo.functions.ts`.
- Added schema-based regressions in `src/lib/qxo-rules.test.ts` for `accountLegacyId`, nested account-bound branch, older shapes and closed/inactive choices.
- ABC, SRS, weather, production data, portal settings and Cloudways were not changed.

## B. Reused components and safeguards

Reused per-company encrypted credentials, single-use 15-minute OAuth state, exact callback binding, public-client S256 PKCE, environment-bound clients/endpoints, company permission checks, verified account/branch selection, supplier catalog/pricing adapters, job-linked drafts and disabled-submission safeguards. No replacement integration or cross-project token was introduced.

## C. Database changes

No migration, schema, role, policy, connection, credential or OAuth-state change was made. Only the explicitly created fictional QA job/draft/event were added through normal app workflows and then deleted by exact ID. Read-back confirmed zero retained QA jobs/drafts, zero QXO connections and zero QXO OAuth states.

## D. Integration configuration and boundaries

- Present: `SUPPLIER_TOKEN_KEY`.
- Absent: `QXO_CLIENT_ID_UAT`, `QXO_API_SITE_ID`, `QXO_CLIENT_ID_PRODUCTION`.
- Exact registered callback to retain: `https://newlook.stormbuddy.co/api/public/suppliers/callback`.
- No secret values, legacy Cloudways tokens or other-company credentials were accessed or copied.
- No QXO login/consent, token request, authenticated account/branch/catalog/pricing read, order, webhook, email, account change or production supplier action occurred.
- Public discovery and OpenAPI metadata are not proof of account connectivity.

## E. Verification actually run

- Secret-name listing and server-environment presence checks only; values hidden.
- Signed-in preview and live Material Order checks: UAT selected; exact two missing names; Connect and Load verified accounts disabled; submission off.
- QXO UAT and production discovery: HTTP 200; expected endpoints/grant/S256 confirmed.
- QXO public UAT OpenAPI: HTTP 200, 31 paths; current account/branch/catalog/pricing paths and parameters compared.
- Preview/live callback without OAuth parameters: safe HTTP 302 invalid response; no state change.
- New parser test failed before implementation (`parseQxoSetup is not a function`), then passed after the fix.
- Focused tests: **21/21 passed** across QXO rules, QXO OAuth and supplier rules.
- Full suite: **946/946 passed across 122 files**.
- `bunx tsgo -b --noEmit`: passed.
- Latest preview build entry: **build OK**.
- Fictional non-sandbox job → unpriced QXO draft save/reopen: passed in Workbench; submission disabled; zero QXO provider requests; fixture cleanup verified zero.

## F. QC

- **PASS:** environment-specific endpoint comparison, current PKCE/callback implementation, safe deployed callback behavior, documented account-response parsing, older-shape compatibility, draft preparation, tenant-safe cleanup, focused/full regressions, typecheck and preview build.
- **BLOCKED:** real UAT OAuth and all authenticated provider reads because the two UAT settings and an authorized company connection are absent.
- **NOT VERIFIED:** QXO portal acceptance, token exchange/refresh, actual account/branch accessibility, Accounts `profileId` behavior, live item response mapping, account pricing, UAT submission/receipt/status and production behavior.

## G. Known issues and limitations

- A public OpenAPI match and parser fixture do not prove that QXO accepts the client or returns usable account data.
- The live application has the existing PKCE implementation but not this new parser repair; the repair is preview-only until a separately authorized publish.
- The existing QXO training DEMO receipt is simulated and not supplier evidence.
- Post-submit status/synchronization and any order-payload verification were outside this read-only UAT check; no order endpoint was called.

## H. Breaking risks

- The parser intentionally rejects closed/disabled accounts and inactive branches instead of offering them as verified choices.
- Account-bound branches are preserved so a branch returned for one account cannot be verified against another.
- No production fallback, legacy callback, confidential-client secret or cross-tenant token was added.

## I. Release readiness

- **Preview parser repair: READY for owner review; NOT PUBLISHED.**
- **Real QXO UAT connection: BLOCKED** pending secure configuration and official user OAuth.
- **Ordering: NO-GO.** No UAT or production order was submitted and submission remains disabled.

Preview path: `https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app/dashboard/materials?supplier=QXO`

Live path checked: `https://newlook.stormbuddy.co/dashboard/materials?supplier=QXO`

## J. One exact next user step

Ask Alex/QXO to provide the enabled UAT public client ID, or enable the recovered client in the UAT realm and associate the exact canonical callback, because the safe authorization GET returned **HTTP 400 — Client not found** before login. Do **not** save the rejected recovered ID as `QXO_CLIENT_ID_UAT`. `QXO_API_SITE_ID` is already saved and visible to preview; live will receive it only at a later separately authorized publish. No QXO client secret is needed.

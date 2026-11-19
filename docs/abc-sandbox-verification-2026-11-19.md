# ABC 2.0 sandbox verification — November 19, 2026

## A. Current result — credential continuation at 05:05–05:12 UTC

| Stage | Status | Current evidence |
|---|---|---|
| Server configured | **PASS — presence only** | `SUPPLIER_TOKEN_KEY`, `ABC_CLIENT_ID_SANDBOX` and `ABC_CLIENT_SECRET_SANDBOX` are configured. The live preview's ABC Sandbox status has no missing-setup warning and Connect supplier is enabled. Starting OAuth passed the server's non-empty credential checks and included a client ID. No value was read, printed or disclosed; the client secret has not been provider-validated. |
| Environment and callback | **PASS for URL construction; portal registration prerequisite remains** | The captured sandbox authorization request uses the exact callback `https://newlook.stormbuddy.co/api/public/suppliers/callback`, `response_type=code`, a one-time state and the scopes below. The ABC provider page was deliberately blocked before loading, so portal acceptance and OAuth consent were not tested. |
| Local OAuth state defect | **FIXED** | The first Connect attempt returned `Could not start supplier sign-in` before any ABC request. The older QXO-only check rejected ABC's non-null callback. A narrow database constraint correction now permits only ABC's exact canonical callback with no QXO verifier. The same Connect flow then saved the state and generated the authorization URL. |
| Account connected | **NO** | Zero ABC `supplier_connections` rows and zero ABC credential records exist. Two unused diagnostic OAuth states expire automatically; none was consumed. No legacy Cloudways token was accessed or migrated. |
| Ship-To / branches | **NOT VERIFIED** | No authorized ABC user token exists. Ship-To `2010466-2` and branch `340` remain supplier-supplied test identifiers, not verified CRM selections. |
| Catalog | **NOT VERIFIED** | No product request was made. The supplied official test items are listed below for the post-authorization check. |
| Account pricing | **NOT VERIFIED** | No pricing request was made and no price is claimed. |
| Lead/job draft preparation | **Previously passed for an unpriced manual draft** | The earlier fictional lead/job prefill and unpriced draft save/reopen remained unchanged; submission stayed disabled. The QA draft was removed. |
| Provider-priced draft ready | **BLOCKED** | Requires authorized ABC user OAuth, returned Ship-To/branch verification and actual account-priced catalog results. |

## Exact current sandbox configuration

- Authorization endpoint: `https://sandbox.auth.partners.abcsupply.com/oauth2/aus1vp07knpuqf6Xz0h8/v1/authorize`
- Token endpoint: `https://sandbox.auth.partners.abcsupply.com/oauth2/aus1vp07knpuqf6Xz0h8/v1/token`
- API base: `https://partners-sb.abcsupply.com`
- Exact callback sent in both authorization and code exchange: `https://newlook.stormbuddy.co/api/public/suppliers/callback`
- Requested scopes: `pricing.read order.read order.write product.read account.read location.read offline_access`
- Accounts: `POST /api/account/v1/search/accounts`
- Products: `POST /api/product/v1/search/items`
- Pricing: `POST /api/pricing/v2/prices`
- Orders remain implemented but were not called: `POST /api/order/v2/orders`

The captured authorization query did not contain a `sourceSystem` parameter. The portal's `sourceSystem1520` label was not treated as a callback, credential or reason to alter the implementation without a documented provider requirement.

### Callback mismatch prerequisite

The visible portal prefix `https://stormbuddy.co/api/public/abc-supply/...` does not match the canonical callback above. Do not infer the truncated remainder. The ACTIVE SANDBOX TPA **Storm Buddy 2.0** app must register this complete value exactly, with no different host, path, trailing slash or legacy route:

`https://newlook.stormbuddy.co/api/public/suppliers/callback`

The canonical app callback was not changed.

### Official test-account Connect path

Existing app: **Dashboard → Material Order → ABC Supply → Sandbox → Connect supplier**

Production path: `https://newlook.stormbuddy.co/dashboard/materials?supplier=ABC%20Supply`

Preview path used for the blocked diagnostic: `https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app/dashboard/materials?supplier=ABC%20Supply`

After exact callback registration, the authorized user should complete sign-in only on ABC's official authorization page. This audit did not open that page or enter credentials.

### Supplied post-authorization read checklist

Only after a connection exists, verify returned Ship-To `2010466-2`, branch `340`, then catalog/UOM/account pricing for:

`02IKDYARAB`, `02IKDYARCA`, `0150013846`, `0170030023`, `0150013902`, `02CTL303GG`, `05CTSRR10`, `02GATZ3WW`, `04CTPRSTWW`, `01CT25BK`, `14MIDEGBK`.

No identifier is assumed to exist or be available until ABC returns it. Submission remains off.

## B. Implementation inspected and reused

- `src/lib/abc.ts`: explicit sandbox/production realms, exact callback, confidential-client scopes, Ship-To/branch parsing, branch item search, account-pricing requests, response mapping and fail-closed order validation.
- `src/lib/supplier-auth.server.ts`: environment-specific secret names, one-time state, exact callback binding, encrypted per-company tokens, refresh and disconnected/expired-token denial.
- `src/routes/api/public/suppliers/callback.ts`: hashed, expiring, single-use state and exact ABC callback validation before token exchange.
- `src/lib/abc.server.ts`, `src/lib/supplier-adapters.server.ts`, `src/lib/abc.functions.ts`: company-bound token use and separate read/account/catalog/pricing/order paths.
- `src/components/app/SupplierSettings.tsx`, `src/routes/_authenticated/dashboard.materials.tsx`, `src/components/app/LeadMaterials.tsx`: connection state, verified account/branch selection, real catalog/pricing, job-linked drafts and explicit submission controls.
- Existing QXO PKCE, ABC confidential-client OAuth and SRS configuration remain separate. No implementation replacement or UI redesign was made.

## C. Database changes

- Applied `0132_allow_abc_exact_oauth_callback.sql`.
- Replaced the obsolete QXO-only OAuth-state check with a binding that preserves QXO behavior, permits ABC only its exact canonical callback with a null QXO verifier, and preserves legacy null callbacks for SRS.
- Updated only explanatory column comments. No grants, roles, policies, customer data, companies, connections or orders changed.
- The new constraint was read back from the database and the real signed-in Connect flow successfully inserted an ABC sandbox state with the exact callback.

## D. External-service integration boundaries

- No authorization page loaded, no user login/consent occurred and no authorization code or token was obtained.
- No token endpoint, account, Ship-To, branch, catalog or pricing request was made.
- No order submission, order-status lookup, webhook registration, email, production supplier connection, live account change or Cloudways modification occurred.
- No legacy tokens or cross-company credentials were accessed. Secret values were never requested or displayed.

## E. Verification actually run

- Runtime secret-name listing: both ABC sandbox credentials and `SUPPLIER_TOKEN_KEY` present; values hidden.
- Signed-in preview before repair: ABC Sandbox selected, Connect enabled, no setup warning, submission not enabled; Connect returned `Could not start supplier sign-in`, with zero ABC state rows and zero provider requests.
- Database diagnosis: the old check required non-QXO rows to have both `code_verifier_enc` and `redirect_uri` null, conflicting with ABC's required callback.
- Signed-in preview after repair: Connect returned the sandbox authorization URL; the request was intercepted and aborted before ABC loaded.
- Captured safe URL fields: exact authorization origin/path, exact callback, `response_type=code`, expected scopes, client ID present and one-time state present. Raw client ID/state values were not reported.
- Final database counts: **0 ABC connections, 0 ABC orders, 0 consumed states**; two unused diagnostic states remain only until automatic expiry.
- Focused ABC/supplier/QXO regressions: **33/33 passed** across six files.
- Full project suite: **944/944 passed** across 122 files.
- Earlier local fictional lead/job prefill and unpriced draft-save/reopen evidence remains valid; no new customer/job draft was created in this continuation.

## F. QC

- **PASS:** runtime configuration presence, local OAuth-state creation, exact sandbox endpoint/callback/scope construction, tenant/permission-gated Connect flow, supplier isolation and regression suite.
- **NEEDS CORRECTION — external prerequisite:** confirm/replace the ABC portal redirect with the exact canonical callback if the truncated visible legacy prefix is what is registered.
- **NOT VERIFIED:** ABC portal acceptance, official test-account login/consent, client-secret validity at token exchange, Ship-To `2010466-2`, branch `340`, supplied items, UOM, account pricing and provider response schemas.

## G. Known issues and limitations

- A configured secret is not proof that ABC accepts it. Only the authorized code exchange can validate the client credentials.
- The two diagnostic OAuth states were not consumed and expire automatically; they do not establish a supplier connection.
- Requested OAuth scope includes `order.write`, but scope grant is not an order action. Submission is off and no order endpoint was called.
- No source-system behavior was changed based solely on the portal screenshot.

## H. Breaking risks

- An incorrect or partial portal callback will cause ABC to reject authorization; the app will not fall back to a legacy or production callback.
- Changing the canonical app callback to match a legacy screenshot would break the registered production flow and was deliberately not done.
- Account/catalog/pricing response mappings remain unproven until the authorized read checks run.

## I. Release readiness

- The narrow database repair is applied to the shared backend. No application publish is required for that constraint correction itself. **Newly saved server secrets are different: preview receives them immediately, while the published app receives them at the next publish.** Curtis published at 05:15:08 UTC; the follow-up verified that production now recognizes both ABC sandbox values and generates the correct handoff. See `docs/abc-published-runtime-secrets-2026-11-19.md`.
- ABC read-only provider verification is **NOT COMPLETE** pending official test-account OAuth. Exact callback registration was subsequently completed and needs no further instruction.
- ABC ordering remains **NO-GO** and requires separate explicit approval after read verification.

## J. One exact next user step

Curtis subsequently registered the exact canonical callback and published the current app. On the current live **Material Order → ABC Supply → Sandbox** page, choose **Connect supplier** and complete ABC's official sign-in with the authorized test account so the read-only account/Ship-To/branch/catalog/pricing checks can continue. No further callback or secret setup instruction is needed.

## Changed project files in this continuation

- `drizzle/migrations/0132_allow_abc_exact_oauth_callback.sql` and generated migration metadata
- `docs/abc-sandbox-verification-2026-11-19.md`
- `roadmap.md`

No production publication, supplier order, webhook, email, charge or Cloudways change occurred.

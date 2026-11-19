# ABC published-runtime secret parity — November 19, 2026

## A. Changes

- Compared the actual published Material Order page at `https://newlook.stormbuddy.co` with the current preview after Curtis's publish.
- Verified the live ABC Sandbox configuration and Connect handoff without loading ABC sign-in, entering credentials, reading account data or placing an order.
- Corrected the earlier audit's incomplete release distinction: its successful runtime check was preview-only, and production receives newly saved server secrets at the next publish.
- No application code, runtime binding, secret name, callback or supplier behavior required correction in this follow-up. Nothing was published by this follow-up.

## B. Reused implementation

The existing server path is correct and is shared by preview and production:

- `supplierStatus` calls `supplierOAuthMissing("ABC Supply", "sandbox")`.
- The sandbox environment resolves exactly `ABC_CLIENT_ID_SANDBOX` and `ABC_CLIENT_SECRET_SANDBOX`; `SUPPLIER_TOKEN_KEY` is also required.
- `supplierOAuthMissing` reads `process.env[name]` when the authenticated server function runs. These are not `VITE_*` values and are not sent to the browser.
- `supplierConnect` uses the same server-only environment lookup before creating the one-time OAuth state and authorization URL.
- Material Order refreshes supplier status through its authenticated server function when the page/company loads. It does not persist the configuration result in browser storage or a query cache.

## C. Database and authorization

- No schema or data change was needed in this follow-up.
- The earlier `0132_allow_abc_exact_oauth_callback.sql` correction remains applied.
- The live diagnostic created one unused, expiring OAuth state only after server authorization. It did not create a supplier connection or consume a callback.
- No role, membership, company, customer, job or order record changed.

## D. Deployment and secret-binding evidence

- Curtis's publish completed at **2026-11-19 05:15:08 UTC**.
- Publish state after that deployment: `has_unpublished_changes: false`.
- Repository revision at that publish: `ba433e4c0deda51ea2716873d206d1f1514da74f` (`Repair ABC sandbox OAuth callback state`).
- The secret listing contains both ABC sandbox names and `SUPPLIER_TOKEN_KEY`; values were never displayed.
- Current production and preview both show Sandbox selected, no setup-incomplete warning, and Connect supplier enabled.
- Current production Connect generated an authorization URL with a client ID and one-time state present and the exact callback `https://newlook.stormbuddy.co/api/public/suppliers/callback`.
- This proves the published runtime now receives the server bindings through the existing `process.env` access path. A Worker-env rewrite is unnecessary.

### Exact cause and limits

The preview/production contradiction was caused by **deployment-scoped secret propagation**, not different secret names:

1. Newly saved secrets were immediately available to preview when the earlier successful handoff was tested.
2. They became available to the published server app with Curtis's subsequent publish. Before that publish, only preview had the new runtime values.
3. The earlier response improperly directed the user to the production Connect path without making that distinction explicit.

The immediate post-publish screenshot still showed the old status. A fresh authenticated check after propagation shows the corrected live state. The evidence cannot distinguish whether that screenshot captured deployment propagation delay or an already-open/stale page; no persistent cache defect was reproduced. Supplier status is fetched again on page load, and the observed server-function responses had no `Age` header. No blind republish or credential re-entry is warranted.

## E. Verification actually run

- Read current publish timestamp/state and repository revision.
- Read secret names only; no values or derived values were inspected.
- Signed-in production custom-domain check: no missing-setup warning; Connect enabled; zero browser page errors.
- Signed-in preview comparison: the same configuration state.
- Signed-in production Connect diagnostic: captured only safe authorization fields, aborted the ABC request before its page loaded, and confirmed the exact sandbox authorization endpoint/callback plus client-ID/state presence.
- Inspected the actual Material Order status-loading path and live server-response cache metadata.

## F. QC

- **PASS:** current published secret binding, exact sandbox names, server-only access, configuration-status path, live Connect enablement and exact callback construction.
- **PASS:** preview/production parity after Curtis's 05:15 publish.
- **NOT VERIFIED:** ABC user consent, token exchange, Ship-To/branch, catalog and account pricing. These require the official test-account sign-in and were not attempted.

## G. Known issues and limitations

- The earlier report's production readiness wording was incomplete; this document supersedes that distinction.
- Current evidence does not prove whether the screenshot's old state came from propagation timing or a stale open page.
- Secret presence and successful authorization-URL construction do not prove that ABC will accept the client secret during token exchange.

## H. Breaking risks

- Moving these values to browser-exposed variables would disclose credentials and was not done.
- Re-entering or renaming secrets is unnecessary and could introduce a new mismatch.
- Republishing unchanged code would not repair a user-specific ABC sign-in failure and was not done.

## I. Release readiness

- The current published app has the correct secret bindings and generates the documented request, but a subsequent safe provider test reproduced ABC's generic 400 before login. URL generation was syntactic verification only, not provider acceptance. See `docs/abc-provider-authorization-400-2026-11-19.md`.
- No further publish is required for the verified configuration state itself; ABC must identify the client/redirect registration rejection before authorization can proceed.
- Ordering remains disabled and no order, webhook, email, production supplier connection or Cloudways change occurred.

## J. One concrete next action

On the now-current live **Material Order → ABC Supply → Sandbox** page, click **Connect supplier** and complete sign-in on ABC's official page with the authorized test account; then the read-only Ship-To `2010466-2`, branch `340`, supplied-item and account-pricing checks can proceed.

## Changed project files

- `docs/abc-published-runtime-secrets-2026-11-19.md`
- `docs/abc-sandbox-verification-2026-11-19.md`
- `roadmap.md`

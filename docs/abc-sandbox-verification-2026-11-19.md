# ABC 2.0 sandbox verification — November 19, 2026

## A. Current result

| Stage | Status | Evidence at 04:40–04:44 UTC |
|---|---|---|
| Server configured | **Partial / blocked** | `SUPPLIER_TOKEN_KEY` is present. `ABC_CLIENT_ID_SANDBOX` and `ABC_CLIENT_SECRET_SANDBOX` are absent. No secret values were read or displayed. |
| Environment and callback | **Implemented; callback route reachable** | ABC defaults to `sandbox`, uses the confidential-client sandbox OAuth realm and `https://partners-sb.abcsupply.com`. Preview and production `GET /api/public/suppliers/callback` with no code/state each returned HTTP 302 to `supplierConnection=invalid`; no state lookup or token exchange occurred. Curtis reports the exact production callback is registered on the new app. |
| Account connected | **No** | Zero `supplier_connections` rows for ABC Supply across all companies; therefore zero ABC encrypted credential records. No legacy Cloudways token was accessed or migrated. |
| Ship-To / branches | **Not provider-verified** | No authorized ABC user token exists. Branch `340` remains supplier-supplied test data, not a verified CRM selection. |
| Catalog | **Not provider-verified** | No product request was made. Test items `17CTRV12FN` and `0150013884` remain identifiers from prior supplier/test documentation, not a live catalog response. |
| Account pricing | **Not provider-verified** | No pricing request was made and no price is claimed. |
| Lead/job draft preparation | **Passed for an unpriced manual draft** | In the isolated fictional Audit Test Roofing workspace, an ABC draft with item `17CTRV12FN`, UOM `PC`, quantity 1 and `price: null` saved and reopened. Submission remained disabled. Lead `L-1033` → New order opened job `J-2206`, prefilled Kyle Henderson and the saved job address, and allowed ABC selection. |
| Provider-priced draft ready | **Blocked** | Requires OAuth, a returned Ship-To/branch selection, and actual account-priced catalog results. |

No ABC order exists after cleanup: the single QA draft and its one draft-created audit event were deleted. Follow-up count was zero ABC orders and zero ABC connections.

## B. Implementation inspected

- `src/lib/abc.ts`: explicit sandbox/production realms, exact callback, confidential-client scopes, Ship-To/branch parsing, branch item search, account-pricing requests, response mapping and fail-closed order validation.
- `src/lib/supplier-auth.server.ts`: environment-specific secret names, one-time state, exact callback binding, encrypted per-company tokens, refresh and disconnected/expired-token denial.
- `src/routes/api/public/suppliers/callback.ts`: hashed, expiring, single-use state and exact ABC callback validation before token exchange.
- `src/lib/abc.server.ts`, `src/lib/supplier-adapters.server.ts`, `src/lib/abc.functions.ts`: company-bound token use and separate read/account/catalog/pricing/order paths.
- `src/components/app/SupplierSettings.tsx`, `src/routes/_authenticated/dashboard.materials.tsx`, `src/components/app/LeadMaterials.tsx`: connection state, verified account/branch selection, real catalog/pricing, job-linked drafts and explicit submission controls.
- Existing November 12 reports were compared with current secret and database state rather than reused as current blockers.

The public ABC documentation URLs returned HTTP 403 to this sandbox during this audit. No new schema claim is based on that failed retrieval; the inspection used the already documented November 12 implementation and current source. Provider response mappings remain unverified until an authorized session exists.

## C. Fixes and database changes

- No verified ABC code/UI regression was found in the unblocked connection, lead-prefill, draft-save/reopen or mobile paths, so no supplier behavior was changed.
- No migration was needed or applied.
- No supplier connection, Ship-To, branch, webhook, account setting or submission flag was created or changed.

## D. Verification actually run

- Focused ABC/supplier/QXO regressions: **31/31 passed** across six files.
- Full project suite: **944/944 passed** across 122 files.
- `oj typecheck -b --noEmit`: passed.
- Signed-in preview, fictional workspace only:
  - ABC displayed Sandbox and the exact two missing setup names; Connect supplier was disabled.
  - An unpriced manual ABC draft saved and reopened; Submit to ABC Supply stayed disabled.
  - Lead `L-1033` → New order prefilled job `J-2206`, customer/reference and job address.
  - 390px mobile check had no horizontal overflow.
  - Zero requests to `abcsupply.com` and zero browser page errors across both journeys.
- Callback-only HTTP check passed as described above; this was not OAuth consent, token exchange or provider connectivity verification.

## E. Security and tenant boundaries

- CRM sandbox training was used only for local draft QA. It did not simulate an ABC connection, account, catalog or price.
- The app keeps QXO PKCE, ABC confidential-client OAuth and SRS setup separate.
- Server authorization still requires company purchasing/integration permissions; supplier tokens remain encrypted and service-role-only.
- No production customer record was used for a new draft. No role, membership or platform access changed.

## F. Not verified / limitations

- OAuth consent and callback code exchange with the new Storm Buddy 2.0 app.
- Authorized test-account Ship-To records, branch `340`, item availability/UOM and account prices.
- Current provider response schemas against live sandbox responses.
- Any order submission, confirmation, receipt, status lookup or webhook. These were deliberately not attempted.
- Production UI was not republished or smoke-tested as a new release; the callback route alone was checked.

## G. Exact remaining prerequisite and next action

1. In this CRM project, open **Project Settings → Secrets** and add `ABC_CLIENT_ID_SANDBOX` and `ABC_CLIENT_SECRET_SANDBOX` using only the NEW Storm Buddy 2.0 sandbox application. Do not paste either value into chat or reuse legacy Cloudways/QXO/production credentials.
2. In the existing app open **Dashboard → Material Order → ABC Supply**, keep **Sandbox** selected, and choose **Connect supplier**. Complete sign-in only on ABC's official authorization page with the authorized test account.
3. Choose **Load verified accounts**. Save a Ship-To and branch only if ABC returns them together; confirm branch `340` rather than assuming it.
4. Search the supplied test items and review the returned account prices/UOM. Leave **Enable submission** off. A separately approved order test is outside this audit.

No publish is required to enter secrets. If the current app does not expose the implemented ABC screen after configuration, that would be a release-state issue to inspect separately—not a reason to enable submission or publish unrelated work.

## H. Release and external-action status

- Preview path: `/dashboard/materials?supplier=ABC%20Supply`.
- Nothing was published.
- No supplier order (sandbox or production), webhook registration, email, live account change, provider purchase or Cloudways modification occurred.

## I. Changed project files

- `docs/abc-sandbox-verification-2026-11-19.md`
- `roadmap.md`

## J. Release decision

**ABC read-only provider verification is blocked only by the missing sandbox client credentials and subsequent authorized ABC user sign-in.** Local lead/job preparation and unpriced draft handling are verified. Account, branch, catalog and pricing are not ready to claim until ABC returns them. Submission remains off and no order is authorized by this audit.

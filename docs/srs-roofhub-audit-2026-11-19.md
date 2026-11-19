# SRS Distribution / RoofHub 2.0 audit — November 19, 2026

## Scope and safety

Audited the current TanStack Start/Cloud implementation, runtime configuration presence, company-scoped records, public official SRS SIPS documentation, and local draft behavior. No supplier login/consent, token request, authenticated provider read, order, webhook, email, credential rotation/migration, Cloudways change, or publication occurred. ABC and QXO were not reworked; weather, Workbench, and dashboard work was preserved.

## Stage-by-stage result

### 1. Authentication and required settings

**Before:** the current adapter assumed browser OAuth authorization-code flow and listed `SRS_CLIENT_ID`, `SRS_CLIENT_SECRET`, `SRS_OAUTH_AUTHORIZE_URL`, and `SRS_OAUTH_TOKEN_URL`. That was generic scaffolding, not a verified RoofHub authentication implementation.

**Official SRS contract:** SIPS documents `POST /authentication/token` using OAuth 2.0 `client_credentials`, `client_id`, `client_secret`, and scope `ALL`. The getting-started guide shows a JSON request and a bearer token valid for 24 hours; SRS supplies the environment base URL. Sources: [Authentication guide](https://apidocs.roofhub.pro/authentication-1994857m0), [Token API reference](https://apidocs.roofhub.pro/token-32636877e0).

**Fixed:** SRS now has a provider-specific server-to-server client-credentials token request and reauthentication path. It no longer starts browser OAuth, uses an authorize URL/callback, or requires a refresh token to renew an expired SRS access token. The public supplier callback rejects SRS. Token responses are never logged. `SUPPLIER_TOKEN_KEY` encrypts the per-company stored token.

**Required for a future sandbox token test:**

- `SRS_CLIENT_ID`
- `SRS_CLIENT_SECRET`
- `SRS_API_BASE_SANDBOX` — the exact HTTPS base assigned by SRS for Hypercare/sandbox; the public documentation's example is not assumed to be Curtis's assigned environment.
- `SUPPLIER_TOKEN_KEY` — already present.

Production would separately use `SRS_API_BASE_PRODUCTION`. Runtime secret-name inspection currently shows **none of the three SRS-named settings configured**. No values were displayed or requested in chat.

### 2. Connection and tenant isolation

Database inspection found:

- 0 SRS/RoofHub `supplier_connections`.
- 0 linked `supplier_credentials` rows.
- 0 SRS/RoofHub `supplier_oauth_states`.
- 0 SRS/RoofHub `material_orders` before QA.

Current token lookup requires the exact company and supplier, then the exact connection ID. No admin-user fallback, first-any-record fallback, or legacy `getRecord` behavior exists in the current 2.0 token chain. No legacy tokens were read or migrated. The signed-in preview now says **Authenticate server**, lists exactly `SRS_CLIENT_ID`, `SRS_CLIENT_SECRET`, and `SRS_API_BASE_SANDBOX` as missing, and leaves authentication, account loading, and submission disabled.

### 3. Endpoints, customer, account, and branch

The existing account/branch read code remains a **generic configurable adapter**, not a working provider-specific customer flow. It requires separate path settings (`SRS_ACCOUNTS_PATH` and `SRS_BRANCHES_PATH`) and has not made a real SRS read.

Official documentation identifies:

- `GET /customers/validate/?accountNumber=…`, requiring `validIndicator === "Y"`.
- `GET /branches/v2/customerBranchLocations/{customerCode}`, returning branches and numeric `jobAccountNumber` values.

Sources: [Authentication guide](https://apidocs.roofhub.pro/authentication-1994857m0), [Order flow guide](https://apidocs.roofhub.pro/order-flow-1994858m0).

Current 2.0 does not yet implement that customer-validation/job-account contract or persist a RoofHub `jobAccountNumber`. Independent account/branch list membership is not proof of a valid SRS relationship. **Fixed:** SRS branch selection now fails closed unless the returned branch explicitly carries the selected customer/account ID. Generic bearer-token URLs must remain on the configured HTTPS origin, embedded credentials are rejected, absolute cross-origin overrides are rejected, and redirects are not followed.

### 4. Catalog, pricing, UOM, and templates

Current catalog/pricing support is generic response mapping over configurable `SRS_PRODUCTS_PATH` and `SRS_PRICING_PATH`; there are no SRS fixtures substituted into the standard workflow and no verified real reads. Partner training explicitly simulates QXO only.

Official order-flow documentation identifies:

- `GET /branches/v2/activeBranchProducts/{branchCode}` with numeric `productId`, variants, and `productUOM`.
- `POST /products/v2/price` with `sourceSystem`, `branchCode`, numeric `jobAccountNumber`, product lines and UOM.
- Pricing responses with `priceUOM`, `requestedUOM`, and `uomConversionFactor`.

Source: [Order flow guide](https://apidocs.roofhub.pro/order-flow-1994858m0).

Current 2.0 has string-level UOM validation only, not the documented SRS pricing conversion/job-account implementation. **Fixed:** null, missing, malformed, or negative generic SRS prices remain unpriced rather than `Number(null)` becoming an invented `$0`. A genuine numeric zero remains zero. No supplier order-template retrieval exists in the current Material Order workflow; endpoint request templates are not RoofHub order templates.

### 5. Job-linked draft preparation

**PASS in the standard non-sandbox draft workflow.** A temporary fictional job `J-SRS-AUDIT-20261119` was created with a test address. Through the signed-in Material Order UI, an SRS draft was prepared with:

- PO `SRS-AUDIT-NO-SEND-001`.
- Fictional SKU `SRS-QA-ITEM-001`, quantity 2, UOM `EA`.
- Null price, explicitly not a catalog/availability claim.
- Status/state `draft`, no supplier order ID, and no submission timestamp.

The draft saved, listed, and reopened with its job and material line after asynchronous loading completed. Browser monitoring recorded **0 RoofHub requests** and 0 page errors. Submission remained disabled. A separate partner-demo check also saved a draft but that workspace's training UI is QXO-only; no training success was inferred from it. All temporary jobs, drafts, and events in both workspaces were deleted; cleanup verification returned 0 QA jobs, 0 QA drafts, 0 QA events, and 0 SRS connections.

### 6. Submission and production approval

SRS submission remains unconditionally fail-closed behind `SRS_CONFIRMED_ORDER_SCHEMA`; that is a code state, not a secret that enables ordering. The unavailable-submit path says SRS was not contacted and leaves the draft unchanged. There is no implemented SRS order POST, provider receipt, status synchronization, production approval, or production test/cancel-order authorization. Legacy Hypercare history does not transfer production approval to 2.0.

## Verification

- 11/11 focused SRS/supplier tests passed, including a fully mocked client-credentials token request with no real network call.
- 952/952 full project tests passed across 124 files.
- Typecheck passed.
- Signed-in preview configuration and disabled-action checks passed with no browser errors.
- Standard fictional job-linked draft save/list/reopen passed with 0 provider requests.
- QA cleanup read-back passed: zero retained QA rows and zero SRS connections.

## Exact next user step

Current 2.0 has a corrected client-credentials token path, but full secure customer/branch/job-account onboarding is not ready to offer as a working UI flow. Before adding credentials, identify the **existing officially assigned RoofHub base URL and sourceSystem/customer configuration from source only**. From the legacy Laravel application root, run this read-only source grep; it does not read the database, print `.env`, or migrate tokens:

```bash
grep -RIn --include='*Roofhub*.php' --include='*RoofHub*.php' \
  -E 'https?://|sourceSystem|grant_type|client_credentials|jobAccountNumber|customerCode|branchCode' \
  app config routes \
  | sed -E 's/(client_id|client_secret|access_token|refresh_token|token|password)([[:space:]]*(=>|=)[[:space:]]*)[^,;]+/\1\2[REDACTED]/Ig'
```

Share only the resulting endpoint paths, base-host/environment names, `sourceSystem` identifier, and field names. Do not include credential values, database rows, access/refresh tokens, or `.env` contents. That evidence is needed before wiring and testing the official customer validation, branch/job-account, catalog, UOM, and pricing contracts.

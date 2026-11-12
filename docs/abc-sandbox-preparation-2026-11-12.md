# ABC Supply sandbox preparation — November 12, 2026

## A. Changes
- Replaced ABC's generic configuration blockers with a dedicated implementation based on the official ABC Partner API documentation for Penny Simpson's NEW **Storm Buddy 2.0** sandbox application.
- Added confidential-client user OAuth for ABC only. QXO remains public-client S256 PKCE; SRS remains separate and blocked pending its own documented setup.
- Added explicit sandbox/production environment binding, the exact registered redirect URI, one-time encrypted OAuth state, and environment-specific token refresh.
- Added Ship-To account and associated branch retrieval, branch-scoped item search, account-specific pricing, documented order submission, confirmation parsing, and manual order-status lookup.
- Added required ABC delivery service and delivery contact fields. Dimensional products are excluded until the UI has a length selector; unpriced lines cannot be submitted.
- No approved sandbox account, branch, item or price is hardcoded as a real-company default. Penny's supplied identifiers were used only in tests.

## B. Reuse
- Reused authenticated server functions, company membership and `has_perm` authorization, `supplier_connections`, encrypted supplier tokens, atomic material-order claims, same-company job validation, sandbox denial, explicit review/confirmation, receipt history and ambiguous-result reconciliation.
- Preserved access-gate migration `0082_gate_crm_company_creation.sql` unchanged. QXO behavior and regression tests remain intact.

## C. Database
- Applied `0083_abc_sandbox_order_fields.sql`: added ABC delivery service/contact fields, a delivery-service constraint, and immutable delivery/contact fields after an order enters submitting/confirmed/ambiguous state.
- The migration tool regenerated `src/integrations/supabase/types.ts`.
- No existing customer, job, connection or order was changed. The rolled-back security test and all browser QA drafts were removed; follow-up counts were zero.

## D. Official-document integration boundaries
Sources read from `https://apidocs.abcsupply.com/`:
- `authorization-methods/`: sandbox and production authorization/token realms, Basic confidential-client authentication and user scopes.
- `third-party-aggregator-integration-track/`: user-token requirement for Ship-To accounts, account pricing and orders; orders remain Requested until branch review.
- `search-accounts/`, `search-branches/`: Ship-To account and associated branch lookup.
- `search-items/`: item/description and branch search, UOM and dimensional-item metadata.
- `price-items/`: account/branch/UOM pricing, request/line IDs, 50-line pricing limit and valid-zero-price warning.
- `place-orders/`: single-order JSON array, 16-character PO, delivery/contact/line requirements, 99-line limit and request/confirmation response.
- `get-orders/`: status lookup by confirmation number; a newly Requested order may not yet be available.
- `register-webhook/`, `order-update-event/`: webhook registration returns a secret and ORDER_UPDATE uses the Authorization header. **No webhook is registered or claimed active**; this preview offers manual status lookup only.

Implemented sandbox endpoints:
- OAuth realm: `https://sandbox.auth.partners.abcsupply.com/oauth2/aus1vp07knpuqf6Xz0h8/v1/`
- API host: `https://partners-sb.abcsupply.com`
- Accounts: `POST /api/account/v1/search/accounts`
- Branches: `GET /api/location/v1/branches`
- Products: `POST /api/product/v1/search/items`
- Pricing: `POST /api/pricing/v2/prices`
- Orders: `POST /api/order/v2/orders`
- Status: `GET /api/order/v2/orders?confirmationNumber=...`

Exact redirect URI to register on the NEW sandbox app:
`https://newlook.stormbuddy.co/api/public/suppliers/callback`

Requested user scopes: `pricing.read order.read order.write product.read account.read location.read offline_access`.

Only these existing new-app values are still needed in **Project Settings → Secrets**:
- `ABC_CLIENT_ID_SANDBOX` — currently absent.
- `ABC_CLIENT_SECRET_SANDBOX` — currently absent.

`SUPPLIER_TOKEN_KEY` is already configured. Do not reuse old production credentials or QXO public-client settings. Exact portal callback registration has not been independently confirmed.

## E. Tests actually executed
- 36 focused tests passed across ABC payload/auth/server boundaries, QXO OAuth regression, supplier validation, QXO rules and material takeoff.
- ABC tests cover documented hosts/scopes/callback, no QXO PKCE, production/sandbox credential separation, account/branch/product/pricing mapping, approved sandbox items `17CTRV12FN` and `0150013884` with UOM `PC`, branch `340`, Ship-To `2010466-2`, order shape, rejected/ambiguous/confirmed outcomes, and no fetch on environment mismatch.
- Rolled-back database test passed: forged client status/receipt was rejected; insert fields were sanitized; submitted ABC contact fields were immutable. No test row remained.
- Signed-in browser: missing setup names displayed; Connect, account loading and submission disabled; no `abcsupply.com` request; no page error; 390px layout had no horizontal overflow.
- Signed-in draft persistence passed with `17CTRV12FN / PC`, delivery service `OTG`, delivery contact and real job. The three QA drafts created across selector retries were deleted and the follow-up count was zero.
- `bunx tsgo -b --noEmit`: passed. Latest preview build: `build OK` at 17:01:18 UTC.
- Full suite: **606 passed, 2 failed** in pre-existing `commercial-terms.test.ts` voice-overage rounding/pricing tests (`cycleOverageMinutes` and `cycleOverageCents` at 300 minutes + 61 seconds). No ABC/supplier test failed; those unrelated failures were not changed.

## F. QC
- **PASS** for documented request construction, tenant/permission gates, environment isolation, explicit submit-once behavior, draft persistence, database immutability and disconnected preview truthfulness.
- **NOT VERIFIED** against ABC itself: OAuth sign-in, returned Ship-To/branch records, live sandbox catalog/prices, order confirmation or provider status. No such live claim is made.

## G. Known issues and limitations
- No ABC OAuth or API call was made because the new sandbox client ID/secret are absent and portal callback registration is unconfirmed.
- Manual status lookup is implemented; webhook notification registration/receiving is not active.
- Dimensional items are intentionally unavailable to add until a length selector exists.
- A $0 price is accepted by ABC's pricing API but still requires branch confirmation; the review screen displays that warning.
- The two unrelated voice-billing tests remain red.

## H. Breaking risks
- Incorrect portal scopes/callback or a mismatch between sandbox and production credentials will fail closed; no fallback to production is allowed.
- Network loss or an unrecognized submission response becomes ambiguous and requires reconciliation, never an automatic retry.
- This preview is not the published build; deploying it requires separate owner approval.

## I. Release readiness
- Preview implementation is ready for review. Live ABC activation is **NO-GO** until secrets/callback/scopes are configured, the corrected build is owner-approved for deployment, and the official ABC sandbox user completes sign-in and account/catalog/pricing verification.
- **No sandbox or production order was placed. No production contact, credential disclosure or publishing occurred.**

## J. Next action
1. Add only the NEW sandbox app's `ABC_CLIENT_ID_SANDBOX` and `ABC_CLIENT_SECRET_SANDBOX` in Project Settings → Secrets; keep the TPA password in Penny's supplier email and enter it only on ABC's official authorization page.
2. Have Penny confirm the exact callback above and requested scopes on **Storm Buddy 2.0** in the ABC Partner Developer Portal.
3. After owner-approved deployment, connect through the official ABC page, load the returned Ship-To/branch, and verify the supplied account/branch/items rather than assuming them.
4. Only after that validation and separate approval, place the single sandbox test order and reconcile its confirmation/status. Do not place a production order.

## Changed files
- `src/lib/abc.ts`, `src/lib/abc.server.ts`, `src/lib/abc.functions.ts`
- `src/lib/abc.test.ts`, `src/lib/abc-oauth.test.ts`, `src/lib/abc-server.test.ts`
- `src/lib/supplier-auth.server.ts`, `src/lib/supplier-adapters.server.ts`, `src/lib/supplier.functions.ts`
- `src/lib/qxo-oauth.test.ts`
- `src/routes/api/public/suppliers/callback.ts`
- `src/components/app/SupplierSettings.tsx`
- `src/routes/_authenticated/dashboard.materials.tsx`
- `drizzle/migrations/0083_abc_sandbox_order_fields.sql`
- `src/integrations/supabase/types.ts` (generated)
- `docs/material-order-production-2026-11-12.md`, `roadmap.md`

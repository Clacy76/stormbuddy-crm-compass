# ABC provider authorization 400 — November 19, 2026

## A. Changes and accurate status

- Reproduced Curtis's ABC-branded **400 Bad Request — “Your request resulted in an error”** using a fresh authorization GET from the published Material Order page.
- The rejection occurs **before ABC displays a password field, before sign-in/consent, before any callback, and before token exchange**.
- Compared the actual request against ABC's official authorization documentation and live sandbox authorization-server metadata.
- Tested only safe authorization GET variants; no credentials, full authorize URL, state, code, session or token was logged.
- No concrete application request defect was found, so no request code, credential, portal registration or callback was changed. No publish occurred.

The earlier “valid handoff” result was **syntactic only**. It proved that the app could construct a URL, not that ABC accepted the client/redirect combination. This report supersedes any implication of provider acceptance.

## B. Reused implementation and official comparison

Current app request construction in `src/lib/supplier-auth.server.ts` and constants in `src/lib/abc.ts` match ABC's documented Authorization Code Flow:

| Field | Current app | Official ABC evidence |
|---|---|---|
| Sandbox issuer/realm | `https://sandbox.auth.partners.abcsupply.com/oauth2/aus1vp07knpuqf6Xz0h8` | Matches official docs and live metadata |
| Authorization endpoint | Realm + `/v1/authorize` | Exact match |
| Token endpoint | Realm + `/v1/token` | Exact match |
| `response_type` | `code` | Supported and documented |
| `client_id` | Present in the generated query; value not logged | Required |
| `redirect_uri` | `https://newlook.stormbuddy.co/api/public/suppliers/callback` | Correct field; Curtis registered this exact URI |
| `state` | Present, random and single-use; value not logged | Required |
| Scopes | `pricing.read order.read order.write product.read account.read location.read offline_access` | Exact documented set; every scope appears in live metadata |
| Client authentication for later token exchange | HTTP Basic confidential-client authentication | `client_secret_basic` is supported and documented |
| `sourceSystem` | Not sent | Not present in ABC's documented authorization request |

Official sources:
- [ABC Authorization Methods](https://apidocs.abcsupply.com/authorization-methods/)
- [ABC Third-Party Aggregator Integration Track](https://apidocs.abcsupply.com/third-party-aggregator-integration-track/)
- Live public metadata: `https://sandbox.auth.partners.abcsupply.com/oauth2/aus1vp07knpuqf6Xz0h8/.well-known/oauth-authorization-server`

The metadata confirms `code`, all seven requested scopes, `client_secret_basic`, and S256 support. The current confidential-client flow correctly does not substitute QXO's PKCE flow.

## C. Database and account boundaries

- No schema, company, role, membership, customer, job, connection or order change was made.
- The diagnostics created unused, expiring OAuth-state rows only. No ABC connection or credential record was created.
- No callback was consumed, no authorization code was received and no token endpoint was called.
- No ABC user sign-in, consent, account read/write, order, webhook or email occurred.

## D. Provider evidence

Primary fresh-browser reproduction:

- HTTP status: **400** from `sandbox.auth.partners.abcsupply.com/oauth2/aus1vp07knpuqf6Xz0h8/v1/authorize`
- ABC/Okta request ID: **`av6IKvtFxOXT2EEm_wkzmwABqBI`**
- Body: `400 Bad Request — Your request resulted in an error.`
- Password field present: **No**
- Redirect to CRM callback: **No**
- Credentials entered / consent / token exchange: **No / No / No**

This is the same visible error Curtis reported, reproduced before login rather than after login.

## E. Safe parameter diagnostics actually run

All of these remained HTTP 400 with ABC's generic error page:

1. Current documented parameters and URL encoding.
2. The same parameters with spaces encoded as `%20` instead of `+`.
3. The documented request plus `sourceSystem=1520`.
4. Seven separate requests each removing one documented scope: `pricing.read`, `order.read`, `order.write`, `product.read`, `account.read`, `location.read`, or `offline_access`.

Therefore the evidence does **not** support a fix based on scope encoding, `offline_access`, another individual scope, or adding `sourceSystem`. Altering those fields would be speculative.

The public metadata request returned HTTP 200 and independently confirmed the realm/endpoints/capabilities above. Existing unit tests also already assert the documented callback, scopes, response type and confidential-client token method.

## F. QC and specific conclusion

- **PASS:** reproduction of the real provider rejection before login; exact realm/endpoints; documented scopes; response type; callback field/value; state presence; client-ID presence; supported client-auth method.
- **RULED OUT BY TEST:** current-vs-`%20` space encoding, any one scope alone causing the rejection, and omission of `sourceSystem=1520`.
- **NOT ESTABLISHED:** whether ABC rejects the client ID itself, the redirect URI's association with that client, or the private app's authorization-code grant configuration. ABC returns the same generic 400 without an error code or description, and the safe public diagnostics cannot inspect the app's private Okta registration.

**Specific evidence-based conclusion:** the request reaches the correct ABC sandbox authorization server and conforms to the documented public request shape, but ABC rejects the client application's registration before user authentication. The remaining distinction requires ABC's server-side rejection detail for the request ID. It is not a CRM session, post-login, token-exchange, weather, or order failure.

## G. Known issues and limitations

- Client-ID integrity inside ABC's private app registration cannot be verified from a presence check or a generic 400. No client ID/secret value or derived property was inspected or disclosed.
- Registering a URI in the portal is not proof that the authorization server has associated it with the same active sandbox client at request time.
- No provider error payload beyond the generic branded page was available.
- No claim of provider acceptance, account connectivity, Ship-To/branch/catalog/pricing access or token validity is made.

## H. Breaking risks

- Changing scopes, realm, callback, client authentication or adding undocumented parameters without evidence could break the documented request further.
- Regenerating credentials or changing portal registration again could destroy useful evidence and is not warranted.
- Copying a full authorize URL into chat or a support ticket would expose its one-time state and registered client identifier; do not do that.

## I. Release readiness

- No code fix is justified by the current evidence. Nothing was published and no credential/portal change was made.
- ABC OAuth remains **BLOCKED AT PROVIDER AUTHORIZATION** before login. Ship-To, branch, catalog and account-pricing verification remain unverified.
- Orders remain disabled; no order or production supplier action occurred.

## J. One concrete next action

Send ABC API Support only this safe diagnostic and ask them to identify the rejection reason for the active sandbox app:

> Sandbox TPA **Storm Buddy 2.0**, `sourceSystem1520`: the authorization GET returns HTTP 400 before login with request ID **`av6IKvtFxOXT2EEm_wkzmwABqBI`**. The realm is `aus1vp07knpuqf6Xz0h8`, `response_type=code`, and the registered redirect is `https://newlook.stormbuddy.co/api/public/suppliers/callback`. Please identify whether this request was rejected for the client ID, the redirect URI association, or the app's authorization-code grant configuration.

Do **not** include the client secret, full authorize URL, state, authorization code, CRM session or user password. No further portal/credential change should be made until ABC identifies that rejection.

## Changed project files

- `docs/abc-provider-authorization-400-2026-11-19.md`
- `docs/abc-published-runtime-secrets-2026-11-19.md`
- `roadmap.md`

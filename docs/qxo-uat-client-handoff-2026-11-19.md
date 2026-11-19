# QXO UAT client handoff — November 19, 2026 (14:2x UTC)

- Secrets: `QXO_CLIENT_ID_UAT` and `QXO_API_SITE_ID` present in the preview runtime. The client ID equals Alex Castner's UAT public ID `96159196ffe19b25f5ecf962fcf1552c` (compared in place; secret not printed); it is not the rejected `48cfc117…`. Site ID equals `BUD`.
- Live: the secrets are stored in the project's single shared backend store used by preview and production. The published worker was **not** read directly here (it has no unauthenticated endpoint that reports whether settings are present), so live runtime presence is inferred, not observed.
- Unauthenticated UAT GET to `identity-uat.qxo.digital/realms/becnus/.../auth` with the configured ID, fresh S256 PKCE, random state, scopes `openid offline_access`, exact callback `https://newlook.stormbuddy.co/api/public/suppliers/callback`: **HTTP 200 QXO sign-in page** (login form, password and one-time-code fields). No "Client not found", no redirect_uri error. Stopped there: no login, consent, token exchange or order.
- This shows QXO accepts the client ID and callback at the authorize step only. Token exchange, account, branch and pricing remain **unverified**.
- Per-company QXO connections: none exist, so no account/catalog/pricing reads were possible.
- No code changes, no publish.

Next action: Curtis opens Material Orders → QXO (UAT) → Connect on the live site and signs in with the QXO UAT account.

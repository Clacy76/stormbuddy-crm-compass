# src/lib notes

- QuickBooks Online: QBO access only via `qbo.server.ts` (encrypted tokens, refresh rotation) behind accounting-gated `qbo.functions.ts`; OAuth/webhook under `/api/public/qbo/*` (single-use state, HMAC); sync starts off, sample ledger rows never sync. Why: no guessed auth, no double counting, tenant isolation server-side.

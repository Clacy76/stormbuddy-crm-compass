// QuickBooks Online integration — pure helpers (no server-only imports here).
// Source of truth rules:
//   - Storm Buddy is the source of truth for invoice line items and amounts.
//   - QuickBooks is the source of truth for payment/balance status (imported back).
//   - We export individual invoices only — never summary journals for the same
//     transactions — to avoid double counting.
//   - We never create bank transfers and never process payments in QBO.

export type QboEnvironment = "sandbox" | "production";

export const QBO_URLS: Record<QboEnvironment, { api: string; authorize: string; token: string }> = {
  sandbox: {
    api: "https://sandbox-quickbooks.api.intuit.com",
    authorize: "https://appcenter.intuit.com/connect/oauth2",
    token: "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer",
  },
  production: {
    api: "https://quickbooks.api.intuit.com",
    authorize: "https://appcenter.intuit.com/connect/oauth2",
    token: "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer",
  },
};

export const QBO_SCOPES = "com.intuit.quickbooks.accounting";

/** Which secrets the server needs before Connect can start. */
export function qboConfigured(env: Record<string, string | undefined>): { configured: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!env["QBO_CLIENT_ID"]) missing.push("QBO_CLIENT_ID");
  if (!env["QBO_CLIENT_SECRET"]) missing.push("QBO_CLIENT_SECRET");
  if (!env["QBO_TOKEN_KEY"]) missing.push("QBO_TOKEN_KEY");
  return { configured: missing.length === 0, missing };
}

export interface QboInvoiceLineInput {
  description: string;
  quantity: number;
  unitPrice: number;
  /** local_key of the mapped QBO item; unmapped lines are rejected before export. */
  itemLocalKey: string;
}

/** Builds the QBO Invoice create payload. Amounts are computed, never trusted from the client. */
export function buildInvoicePayload(input: {
  docNumber: string;
  customerQboId: string;
  txnDate: string; // YYYY-MM-DD
  dueDate?: string;
  lines: QboInvoiceLineInput[];
  itemMap: Record<string, string>; // local_key -> QBO Item Id
}): Record<string, unknown> {
  if (!input.customerQboId) throw new Error("Customer is not mapped to a QuickBooks customer");
  if (input.lines.length === 0) throw new Error("Invoice has no lines");
  const line = input.lines.map((l, i) => {
    const itemId = input.itemMap[l.itemLocalKey];
    if (!itemId) throw new Error(`Line "${l.description}" has no mapped QuickBooks item`);
    if (!(l.quantity > 0) || !(l.unitPrice >= 0)) throw new Error("Line quantity and price must be positive");
    return {
      DetailType: "SalesItemLineDetail",
      Amount: Math.round(l.quantity * l.unitPrice * 100) / 100,
      Description: l.description.slice(0, 4000),
      SalesItemLineDetail: {
        ItemRef: { value: itemId },
        Qty: l.quantity,
        UnitPrice: l.unitPrice,
      },
      LineNum: i + 1,
    };
  });
  return {
    DocNumber: input.docNumber.slice(0, 21),
    TxnDate: input.txnDate,
    ...(input.dueDate ? { DueDate: input.dueDate } : {}),
    CustomerRef: { value: input.customerQboId },
    Line: line,
  };
}

/** Stable idempotency key for the durable queue — retrying the same entity version is a no-op. */
export function dedupeKey(direction: "export" | "import", entity: string, localId: string, version: string | number): string {
  return `${direction}:${entity}:${localId}:v${version}`;
}

/** Capped exponential backoff: 1m, 2m, 4m … max 60m. */
export function retryDelaySeconds(attempts: number): number {
  const base = 60 * Math.pow(2, Math.max(0, attempts - 1));
  return Math.min(base, 3600);
}

export type QboPaymentStatus = "paid" | "partial" | "open";

/** QBO Balance semantics: 0 = paid, < TotalAmt = partial, = TotalAmt = open. */
export function classifyPaymentStatus(balance: number, totalAmt: number): QboPaymentStatus {
  if (balance <= 0) return "paid";
  if (balance < totalAmt) return "partial";
  return "open";
}

export interface ConflictCheck {
  localUpdatedAt: string;
  qboUpdatedAt: string; // QBO MetaData.LastUpdatedTime
  exportedAt: string;
}

/**
 * Loop suppression + conflict detection. If QBO changed the entity after our last
 * export AND the local record also changed, a human must review — we never pick a
 * winner silently. Returns the conflict reason or null.
 */
export function detectConflict(c: ConflictCheck): string | null {
  const exported = Date.parse(c.exportedAt);
  const qboChanged = Date.parse(c.qboUpdatedAt) > exported;
  const localChanged = Date.parse(c.localUpdatedAt) > exported;
  if (qboChanged && localChanged) return "changed_in_both_systems";
  return null;
}

/** Entities this integration supports, stated honestly for the UI. */
export const SUPPORTED_SYNC = [
  { entity: "invoice", direction: "export", label: "Already-queued invoice exports → QuickBooks; durable Accounting invoice handoff is not implemented" },
  { entity: "payment", direction: "import", label: "Queued QuickBooks payment/balance fetches; durable Accounting ledger write-back is not implemented" },
  { entity: "customer", direction: "export", label: "Customers → QuickBooks (as part of invoice export)" },
  { entity: "item", direction: "export", label: "Map existing QuickBooks items to invoice lines" },
  { entity: "account", direction: "export", label: "Map chart of accounts (reference only)" },
  { entity: "tax_code", direction: "export", label: "Map QuickBooks tax codes (reference only)" },
] as const;

export const UNSUPPORTED_SYNC = [
  "Vendor / bill / expense export — not implemented; no vendor mapping or durable Accounting handoff is wired.",
  "Bank transfers and payment processing — never performed by this integration.",
  "Summary journal entries — not synced alongside individual invoices (would double count).",
  "Automatic historical backfill — nothing syncs until you preview the scope and enable sync.",
  "QuickBooks Desktop — this integration targets QuickBooks Online only.",
] as const;

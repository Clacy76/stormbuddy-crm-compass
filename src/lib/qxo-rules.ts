// Pure QXO rules taken from QXO's published OpenAPI spec (consolidated-api-json).
// Kept free of network code so they can be tested.

export type QxoState = "draft" | "submitting" | "confirmed" | "unknown" | "rejected";

export const QXO_BASE = {
  uat: "https://uat-api.qxo.com",
  production: "https://api.qxo.com",
} as const;

/** Only drafts and orders QXO definitely rejected may be (re)submitted. */
export function canSubmit(state: QxoState | null | undefined): boolean {
  return state == null || state === "draft" || state === "rejected";
}

/**
 * Map a submitOrder outcome to a local state.
 * 200 + orderId → confirmed. 400/401/403 → rejected (spec: no order created; retry needs a new UUID).
 * 500, timeouts and network errors are ambiguous → unknown (must be reconciled, never auto-retried).
 */
export function classifySubmit(status: number | "timeout" | "network", body: unknown): { state: QxoState; orderId: string | null } {
  if (status === 200 || status === 201) {
    const id = body && typeof body === "object" ? (body as { orderId?: unknown }).orderId : null;
    if (typeof id === "string" && id.trim()) return { state: "confirmed", orderId: id.trim() };
    return { state: "unknown", orderId: null };
  }
  if (status === 400 || status === 401 || status === 403) return { state: "rejected", orderId: null };
  return { state: "unknown", orderId: null };
}

/** Parse /v2/rest/com/becn/pricing → { sku: { UOM: price } } plus unavailable SKUs. */
export function parsePricing(body: unknown): { prices: Record<string, Record<string, number>>; unavailable: string[] } {
  const r = (body as { result?: { priceInfo?: unknown; unavailableSkuList?: unknown } } | null)?.result;
  const prices: Record<string, Record<string, number>> = {};
  const info = r?.priceInfo;
  if (info && typeof info === "object") {
    for (const [sku, uoms] of Object.entries(info as Record<string, unknown>)) {
      if (!uoms || typeof uoms !== "object") continue;
      for (const [uom, p] of Object.entries(uoms as Record<string, unknown>)) {
        if (typeof p === "number" && Number.isFinite(p)) (prices[sku] ??= {})[uom] = p;
      }
    }
  }
  const unavailable = Array.isArray(r?.unavailableSkuList) ? (r!.unavailableSkuList as unknown[]).map(String) : [];
  return { prices, unavailable };
}

export interface QxoSetupChoice { id: string; name: string; accountId?: string }

/** Parse AvailableAccounts plus the older account/branch response shapes without losing account-branch binding. */
export function parseQxoSetup(accountsBody: unknown, branchesBody?: unknown): { accounts: QxoSetupChoice[]; branches: QxoSetupChoice[] } {
  const accounts: QxoSetupChoice[] = [];
  const branches: QxoSetupChoice[] = [];
  const accountIds = new Set<string>();
  const branchIds = new Set<string>();
  const addBranch = (row: Record<string, unknown>, accountId?: string) => {
    if (row["active"] === false) return;
    const id = qxoText(row, ["branchNumber", "branchId", "id"]);
    if (!id) return;
    const key = `${accountId ?? ""}:${id}`;
    if (branchIds.has(key)) return;
    branchIds.add(key);
    branches.push({ id, name: qxoText(row, ["branchName", "name"]), ...(accountId ? { accountId } : {}) });
  };

  for (const row of qxoRows(accountsBody, "accounts")) {
    if (row["accountEnabled"] === false || row["isAccountClosed"] === true) continue;
    const id = qxoText(row, ["accountLegacyId", "accountId", "accountNumber", "id"]);
    if (!id || accountIds.has(id)) continue;
    accountIds.add(id);
    accounts.push({ id, name: qxoText(row, ["accountName", "name"]) });
    if (qxoObject(row["branch"])) addBranch(row["branch"] as Record<string, unknown>, id);
  }
  for (const row of qxoRows(branchesBody, "branches")) addBranch(row);
  return { accounts, branches };
}

function qxoObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function qxoText(row: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) if (row[key] != null && row[key] !== "") return String(row[key]);
  return "";
}
function qxoRows(body: unknown, collectionKey: string): Record<string, unknown>[] {
  if (qxoObject(body)) {
    const direct = body[collectionKey];
    if (Array.isArray(direct)) return direct.filter(qxoObject);
    const result = body["result"];
    if (Array.isArray(result)) return result.filter(qxoObject);
    if (qxoObject(result)) {
      const nested = result[collectionKey];
      if (Array.isArray(nested)) return nested.filter(qxoObject);
      for (const value of Object.values(result)) if (Array.isArray(value)) return value.filter(qxoObject);
    }
    for (const value of Object.values(body)) if (Array.isArray(value)) return value.filter(qxoObject);
  }
  return Array.isArray(body) ? body.filter(qxoObject) : [];
}

/** Build skuIds query value: "253729:BDL,253737". */
export function skuQuery(lines: { itemNumber: string; uom?: string }[]): string {
  return lines.map((l) => (l.uom ? `${l.itemNumber}:${l.uom}` : l.itemNumber)).join(",");
}

export interface QxoLine { itemNumber: string; quantity: number; uom: string; description?: string }
export interface QxoOrderInput {
  apiSiteId: string; accountId: string; uuid: string; po: string;
  jobName?: string | undefined; jobNumber?: string | undefined;
  method: "Delivery" | "Pickup"; branch: string;
  address?: { address1: string; city: string; state: string; postalCode: string };
  pickupDate?: string | undefined; pickupTime?: string | undefined; notes?: string | undefined; lines: QxoLine[];
}

const LIMITS: [string, (i: QxoOrderInput) => string | undefined, number][] = [
  ["Account", (i) => i.accountId, 6],
  ["PO number", (i) => i.po, 22],
  ["Job name", (i) => i.jobName, 15],
  ["Job number", (i) => i.jobNumber, 7],
  ["Branch", (i) => i.branch, 4],
  ["Street", (i) => i.address?.address1, 30],
  ["City", (i) => i.address?.city, 25],
  ["State", (i) => i.address?.state, 2],
  ["ZIP", (i) => i.address?.postalCode, 10],
  ["Notes", (i) => i.notes, 234],
  ["Request ID", (i) => i.uuid, 100],
];

/** Validate against the spec's max lengths and build the SubmitAPIOrderInfoV2 body. */
export function buildSubmitPayload(i: QxoOrderInput): { ok: true; body: Record<string, unknown> } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!i.apiSiteId) errors.push("QXO site ID is not configured");
  if (!i.accountId) errors.push("Pick a QXO account");
  if (!i.uuid) errors.push("Missing request ID");
  for (const [label, get, max] of LIMITS) { const v = get(i); if (v && v.length > max) errors.push(`${label} must be ${max} characters or fewer`); }
  if (!i.lines.length) errors.push("Add at least one item");
  i.lines.forEach((l, n) => {
    if (!l.itemNumber || l.itemNumber.length > 6) errors.push(`Line ${n + 1}: item number must be 1–6 characters`);
    if (!Number.isInteger(l.quantity) || l.quantity <= 0) errors.push(`Line ${n + 1}: quantity must be a whole number above 0`);
    if (!l.uom || l.uom.length > 3) errors.push(`Line ${n + 1}: pick a unit of measure`);
  });
  if (i.method === "Delivery" && !(i.address?.address1 && i.address.city && i.address.state && i.address.postalCode)) errors.push("Delivery needs street, city, state and ZIP");
  if (i.pickupDate && !/^\d{4}-\d{2}-\d{2}$/.test(i.pickupDate)) errors.push("Date must be yyyy-mm-dd");
  if (errors.length) return { ok: false, errors };
  const body: Record<string, unknown> = {
    apiSiteId: i.apiSiteId, accountId: i.accountId, UUID: i.uuid, purchaseOrderNo: i.po,
    sellingBranch: i.branch,
    shipping: {
      shippingMethod: i.method === "Pickup" ? "P" : "D",
      shippingBranch: i.branch,
      ...(i.method === "Delivery" && i.address ? { address: i.address } : {}),
    },
    lineItems: i.lines.map((l) => ({ itemNumber: l.itemNumber, quantity: l.quantity, unitOfMeasure: l.uom, ...(l.description ? { description: l.description.slice(0, 128) } : {}) })),
  };
  if (i.jobName || i.jobNumber) body["job"] = { ...(i.jobName ? { jobName: i.jobName } : {}), ...(i.jobNumber ? { jobNumber: i.jobNumber } : {}) };
  if (i.notes) body["specialInstruction"] = i.notes;
  if (i.pickupDate) body["pickupDate"] = i.pickupDate;
  if (i.pickupTime) body["pickupTime"] = i.pickupTime;
  return { ok: true, body };
}

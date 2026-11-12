import { parseShipTo, type MaterialLine } from "./supplier";

export const ABC_CALLBACK_URL = "https://newlook.stormbuddy.co/api/public/suppliers/callback";
export const ABC_USER_SCOPES = "pricing.read order.read order.write product.read account.read location.read offline_access";
export const ABC_OAUTH = {
  sandbox: {
    authorizeUrl: "https://sandbox.auth.partners.abcsupply.com/oauth2/aus1vp07knpuqf6Xz0h8/v1/authorize",
    tokenUrl: "https://sandbox.auth.partners.abcsupply.com/oauth2/aus1vp07knpuqf6Xz0h8/v1/token",
    apiBase: "https://partners-sb.abcsupply.com",
  },
  production: {
    authorizeUrl: "https://auth.partners.abcsupply.com/oauth2/ausvvp0xuwGKLenYy357/v1/authorize",
    tokenUrl: "https://auth.partners.abcsupply.com/oauth2/ausvvp0xuwGKLenYy357/v1/token",
    apiBase: "https://partners.abcsupply.com",
  },
} as const;

export type AbcEnvironment = keyof typeof ABC_OAUTH;
export type AbcDeliveryService = "COM" | "CPU" | "EXP" | "OTR" | "OTG" | "OTW" | "TPC";
export const ABC_DELIVERY_SERVICES: Record<AbcDeliveryService, string> = {
  COM: "Common carrier",
  CPU: "Customer pickup",
  EXP: "Express pickup",
  OTR: "ABC truck · roof",
  OTG: "ABC truck · ground",
  OTW: "ABC truck · window",
  TPC: "Third-party carrier",
};

export function requireAbcEnvironment(value: unknown): AbcEnvironment {
  if (value !== "sandbox" && value !== "production") throw new Error("ABC requires an explicit sandbox or production environment");
  return value;
}

export function abcClientIdSecret(environment: AbcEnvironment): string {
  return environment === "sandbox" ? "ABC_CLIENT_ID_SANDBOX" : "ABC_CLIENT_ID_PRODUCTION";
}
export function abcClientSecretSecret(environment: AbcEnvironment): string {
  return environment === "sandbox" ? "ABC_CLIENT_SECRET_SANDBOX" : "ABC_CLIENT_SECRET_PRODUCTION";
}

export type AbcChoice = { id: string; name: string; accountId?: string };
export function parseAbcAccounts(body: unknown): { accounts: AbcChoice[]; branches: AbcChoice[] } {
  const rows = Array.isArray((body as { shipTos?: unknown } | null)?.shipTos) ? (body as { shipTos: unknown[] }).shipTos : [];
  const accounts: AbcChoice[] = [];
  const branches: AbcChoice[] = [];
  for (const value of rows) {
    const account = value as Record<string, unknown>;
    const id = text(account["number"]);
    const status = text(account["status"]).toLowerCase();
    const branchRows = Array.isArray(account["branches"]) ? account["branches"] as unknown[] : [];
    const usableBranches = branchRows.map((entry) => entry as Record<string, unknown>).filter((branch) => text(branch["number"]) && (!text(branch["status"]) || text(branch["status"]).toLowerCase() === "active"));
    if (!id || !usableBranches.length || (status && status !== "active") || account["isSellable"] === false) continue;
    accounts.push({ id, name: text(account["name"]) || `Ship-To ${id}` });
    for (const branch of usableBranches) branches.push({ id: text(branch["number"]), name: text(branch["name"]) || `Branch ${text(branch["number"])}`, accountId: id });
  }
  return { accounts, branches };
}

export function abcSearchRequest(query: string, branchId: string) {
  const value = query.trim();
  if (value.length < 2 || value.length > 80) throw new Error("Enter between 2 and 80 characters for an ABC product search");
  return {
    filters: [
      { key: /^[A-Za-z0-9-]+$/.test(value) ? "itemNumber" : "itemDescription", condition: "contains", values: [value], joinCondition: "and" },
      { key: "branchNumber", condition: "equals", values: [branchId], joinCondition: null },
    ],
    embed: ["branches", "variations"],
    pagination: { itemsPerPage: 24, pageNumber: 1 },
  };
}

export function abcExactItemsRequest(itemNumbers: string[], branchId: string) {
  const unique = [...new Set(itemNumbers.map((item) => item.trim()).filter(Boolean))];
  if (!unique.length || unique.length > 99) throw new Error("ABC item validation requires between 1 and 99 item numbers");
  return {
    filters: [
      { key: "itemNumber", condition: "equals", values: unique, joinCondition: "and" },
      { key: "branchNumber", condition: "equals", values: [branchId], joinCondition: null },
    ],
    embed: ["branches", "variations"],
    pagination: { itemsPerPage: 100, pageNumber: 1 },
  };
}

export type AbcCatalogItem = { itemNumber: string; name: string; uoms: string[]; requiresDimensions: boolean; availableAtBranch: boolean };
export function parseAbcCatalog(body: unknown, branchId: string): AbcCatalogItem[] {
  const rows = Array.isArray((body as { items?: unknown } | null)?.items) ? (body as { items: unknown[] }).items : [];
  return rows.map((value) => {
    const row = value as Record<string, unknown>;
    const uomRows = Array.isArray(row["uoms"]) ? row["uoms"] as unknown[] : [];
    const uoms = [...new Set(uomRows.map((entry) => {
      if (typeof entry === "string") return entry;
      return text((entry as Record<string, unknown>)?.["code"]);
    }).filter(Boolean))];
    const branchRows = Array.isArray(row["branches"]) ? row["branches"] as unknown[] : [];
    return {
      itemNumber: text(row["itemNumber"]),
      name: text(row["itemDescription"]),
      uoms,
      requiresDimensions: row["isDimensional"] === true,
      availableAtBranch: branchRows.some((entry) => text((entry as Record<string, unknown>)?.["number"]) === branchId),
    };
  }).filter((item) => item.itemNumber);
}

export type AbcPriceLine = { id: string; itemNumber: string; quantity: number; uom: string };
export function abcPricingRequest(requestId: string, accountId: string, branchId: string, lines: AbcPriceLine[]) {
  if (!requestId.trim()) throw new Error("ABC pricing request ID is required");
  if (!lines.length || lines.length > 50) throw new Error("ABC pricing accepts between 1 and 50 lines per request");
  for (const line of lines) {
    if (!line.itemNumber || !line.uom || !Number.isInteger(line.quantity) || line.quantity <= 0) throw new Error("ABC pricing needs an item, positive whole quantity and UOM for every line");
  }
  return { requestId, shipToNumber: accountId, branchNumber: branchId, purpose: "ordering", lines: lines.map((line) => ({ id: line.id, itemNumber: line.itemNumber, quantity: line.quantity, uom: line.uom })) };
}

export type AbcPricedLine = AbcPriceLine & { unitPrice: number; priceUom: string; status: string };
export function parseAbcPricing(body: unknown): AbcPricedLine[] {
  const rows = Array.isArray((body as { lines?: unknown } | null)?.lines) ? (body as { lines: unknown[] }).lines : [];
  return rows.map((value) => {
    const row = value as Record<string, unknown>;
    const statusRow = row["status"] && typeof row["status"] === "object" ? row["status"] as Record<string, unknown> : {};
    return {
      id: text(row["id"]), itemNumber: text(row["itemNumber"]), quantity: Number(row["quantity"]), uom: text(row["uom"]),
      unitPrice: Number(row["unitPrice"]), priceUom: text(row["uom"]), status: text(statusRow["code"]),
    };
  }).filter((line) => line.itemNumber && line.id && Number.isFinite(line.unitPrice) && line.unitPrice >= 0);
}

export type AbcOrderInput = {
  requestId: string;
  purchaseOrder: string;
  jobName: string;
  accountId: string;
  branchId: string;
  deliveryService: string;
  method: "Delivery" | "Pickup";
  deliveryDate: string;
  deliveryTime: "AM" | "PM" | "Anytime";
  address: string;
  notes: string;
  submitter: { name: string; email: string };
  deliveryContact: { name: string; email: string; phone: string };
  lines: Array<MaterialLine & { catalogName: string; priceUom: string; requiresDimensions: boolean }>;
};

export function buildAbcOrder(input: AbcOrderInput): { ok: true; body: unknown[] } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!input.requestId.trim()) errors.push("Request ID is required");
  if (!input.purchaseOrder.trim() || input.purchaseOrder.length > 16) errors.push("ABC purchase order must be 1–16 characters");
  if (!input.jobName.trim()) errors.push("ABC job name is required");
  if (!input.accountId || !input.branchId) errors.push("Verified ABC Ship-To account and branch are required");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.deliveryDate)) errors.push("Requested delivery/pickup date is required");
  const service = input.deliveryService as AbcDeliveryService;
  if (!(service in ABC_DELIVERY_SERVICES)) errors.push("Choose the ABC delivery service confirmed for this branch");
  if (input.method === "Pickup" && !["CPU", "EXP"].includes(service)) errors.push("Pickup requires Customer Pickup or Express Pickup");
  if (input.method === "Delivery" && ["CPU", "EXP"].includes(service)) errors.push("A pickup service cannot be used for delivery");
  const address = input.method === "Delivery" ? parseShipTo(input.address) : null;
  if (input.method === "Delivery" && !address) errors.push("Delivery needs street, city, two-letter state and ZIP");
  if (!validContact(input.submitter.name, input.submitter.email)) errors.push("Your profile needs a name and valid email for ABC order submission");
  if (!validContact(input.deliveryContact.name, input.deliveryContact.email) || input.deliveryContact.phone.replace(/\D/g, "").length < 7) errors.push("Delivery contact name, valid email and phone are required");
  if (!input.lines.length || input.lines.length > 99) errors.push("ABC orders require 1–99 lines");
  input.lines.slice(0, 99).forEach((line, index) => {
    if (!line.sku || !line.catalogName || !line.unit || !Number.isInteger(line.qty) || line.qty <= 0) errors.push(`Line ${index + 1}: ABC item, description, quantity and UOM are required`);
    if (line.price == null || !Number.isFinite(line.price) || line.price < 0 || !line.priceUom) errors.push(`Line ${index + 1}: current ABC account pricing is required`);
    if (line.requiresDimensions) errors.push(`Line ${index + 1}: dimensional items need a length selector before they can be ordered`);
  });
  if (errors.length) return { ok: false, errors };
  const shipToAddress = address ?? { address1: "", city: "", state: "", postalCode: "" };
  const instructions = input.notes.trim().slice(0, 255);
  const order = {
    requestId: input.requestId,
    purchaseOrder: input.purchaseOrder,
    branchNumber: input.branchId,
    deliveryService: service,
    typeCode: "SO",
    dates: { deliveryRequestedFor: input.deliveryDate },
    deliveryAppointment: { instructionsTypeCode: input.deliveryTime === "Anytime" ? "AT" : input.deliveryTime, instructions, fromTime: "00:00", toTime: "00:00" },
    currency: "USD",
    shipTo: {
      name: input.jobName.trim(), number: input.accountId,
      address: { line1: shipToAddress.address1, line2: "", line3: "", city: shipToAddress.city, state: shipToAddress.state, postal: shipToAddress.postalCode, country: "USA" },
      contacts: [
        { name: input.submitter.name.trim(), functionCode: "SM", email: input.submitter.email.trim(), phones: [{ number: "", type: "", ext: "" }] },
        { name: input.deliveryContact.name.trim(), functionCode: "DC", email: input.deliveryContact.email.trim(), phones: [{ number: input.deliveryContact.phone.trim(), type: "MOBILE", ext: "" }] },
      ],
    },
    ...(input.notes.trim() ? { orderComments: [{ code: "H", description: input.notes.trim() }] } : {}),
    lines: input.lines.map((line, index) => ({
      id: String(index + 1), itemNumber: line.sku, itemDescription: line.catalogName,
      orderedQty: { value: line.qty, uom: line.unit },
      unitPrice: { value: line.price, uom: line.priceUom, instructions: "" },
    })),
  };
  return { ok: true, body: [order] };
}

export type AbcSubmitResult = { state: "confirmed" | "rejected" | "unknown"; confirmationNumber: string | null; message: string };
export function classifyAbcSubmission(status: number, body: unknown, requestId: string): AbcSubmitResult {
  const rows = Array.isArray((body as { orders?: unknown } | null)?.orders) ? (body as { orders: unknown[] }).orders : [];
  const match = rows.map((entry) => entry as Record<string, unknown>).find((row) => text(row["requestId"]) === requestId);
  const confirmation = text(match?.["confirmationNumber"]);
  if (status === 201 && match && confirmation) return { state: "confirmed", confirmationNumber: confirmation, message: text(match["message"]) || "ABC accepted the order; branch review is pending" };
  if (status >= 400 && status < 500 && ![408, 409, 425, 429].includes(status)) return { state: "rejected", confirmationNumber: null, message: `ABC rejected the request (${status}); nothing was confirmed` };
  return { state: "unknown", confirmationNumber: null, message: "ABC did not return a matching confirmation; reconcile before any retry" };
}

export function parseAbcOrderStatus(body: unknown, confirmationNumber: string): { confirmationNumber: string; orderNumber: string | null; status: string } | null {
  const salesOrder = (body as { salesOrder?: unknown } | null)?.salesOrder;
  if (!salesOrder || typeof salesOrder !== "object") return null;
  const row = salesOrder as Record<string, unknown>;
  if (text(row["confirmationNumber"]) !== confirmationNumber) return null;
  const status = text(row["status"]);
  if (!status) return null;
  return { confirmationNumber, orderNumber: text(row["orderNumber"]) || null, status };
}

function text(value: unknown): string { return value == null ? "" : String(value).trim(); }
function validContact(name: string, email: string): boolean { return !!name.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()); }

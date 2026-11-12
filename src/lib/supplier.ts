export const SUPPLIERS = ["QXO", "ABC Supply", "SRS Distribution"] as const;
export type SupplierName = (typeof SUPPLIERS)[number];
export type SupplierEnvironment = "uat" | "sandbox" | "production";
export type SupplierOrderState = "draft" | "submitting" | "confirmed" | "unknown" | "rejected";

export interface MaterialLine {
  sku: string;
  name: string;
  qty: number;
  unit: string;
  price: number | null;
}

export function isSupplier(value: string): value is SupplierName {
  return (SUPPLIERS as readonly string[]).includes(value);
}

export function defaultEnvironment(supplier: SupplierName): SupplierEnvironment {
  return supplier === "QXO" ? "uat" : "sandbox";
}

export function environmentLabel(environment: SupplierEnvironment, supplier: SupplierName): string {
  if (environment === "production") return "Production";
  if (supplier === "QXO") return "UAT";
  return supplier === "SRS Distribution" ? "Hypercare / sandbox" : "Sandbox";
}

export function normalizeEnvironment(supplier: SupplierName, value: string): SupplierEnvironment {
  if (value === "production") return "production";
  if (supplier === "QXO") return "uat";
  return "sandbox";
}

export function validateMaterialLines(lines: MaterialLine[]): string[] {
  const errors: string[] = [];
  if (!lines.length) errors.push("Add at least one material line");
  if (lines.length > 100) errors.push("An order can contain at most 100 lines");
  lines.slice(0, 100).forEach((line, index) => {
    const n = index + 1;
    if (!line.sku.trim() || line.sku.length > 80) errors.push(`Line ${n}: supplier item number is required (80 characters maximum)`);
    if (line.name.length > 240) errors.push(`Line ${n}: description is too long`);
    if (!Number.isInteger(line.qty) || line.qty <= 0 || line.qty > 1_000_000) errors.push(`Line ${n}: quantity must be a positive whole number`);
    if (!/^[A-Za-z0-9_/-]{1,12}$/.test(line.unit)) errors.push(`Line ${n}: enter a valid supplier unit of measure`);
    if (line.price != null && (!Number.isFinite(line.price) || line.price < 0)) errors.push(`Line ${n}: price is invalid`);
  });
  return errors;
}

/** Convert the CRM's single ship-to field into the structured QXO address without inventing missing parts. */
export function parseShipTo(value: string): { address1: string; city: string; state: string; postalCode: string } | null {
  const parts = value.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length < 3) return null;
  const tail = parts.at(-1)!.split(/\s+/);
  const state = tail[0]?.toUpperCase() ?? "";
  const postalCode = tail.slice(1).join(" ");
  if (!/^[A-Z]{2}$/.test(state) || !/^\d{5}(?:-\d{4})?$/.test(postalCode)) return null;
  return { address1: parts.slice(0, -2).join(", "), city: parts.at(-2)!, state, postalCode };
}

export function knownPriceTotal(lines: MaterialLine[]): { total: number; unpriced: number } {
  return lines.reduce((out, line) => {
    if (line.price == null) out.unpriced += 1;
    else out.total += line.price * line.qty;
    return out;
  }, { total: 0, unpriced: 0 });
}

export function orderStateLabel(state: string | null | undefined, supplierOrderId?: string | null): string {
  if (state === "confirmed") return supplierOrderId ? "Confirmed by supplier" : "Confirmation needs review";
  if (state === "submitting") return "Submitting — do not retry";
  if (state === "unknown") return "Receipt unknown — reconcile before retry";
  if (state === "rejected") return "Rejected — not placed";
  return "Draft — not sent";
}

/** Only identifiers and non-sensitive receipt fields cross the server boundary. */
export function sanitizedReceipt(body: unknown): { orderId: string | null; status: string | null } {
  if (!body || typeof body !== "object") return { orderId: null, status: null };
  const row = body as Record<string, unknown>;
  const nested = row["result"] && typeof row["result"] === "object" ? row["result"] as Record<string, unknown> : row;
  const id = ["orderId", "order_id", "orderNumber", "order_number", "id"].map((k) => nested[k]).find((v) => typeof v === "string" || typeof v === "number");
  const status = ["status", "orderStatus", "order_status"].map((k) => nested[k]).find((v) => typeof v === "string");
  return { orderId: id == null ? null : String(id).slice(0, 120), status: status == null ? null : String(status).slice(0, 80) };
}

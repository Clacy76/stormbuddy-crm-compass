/** Crew portal rules shared by the server and pages. Pure functions so they can be tested. */
export interface CrewShare { materials?: boolean; supplier?: boolean; contact?: boolean; instructions?: boolean }
export interface OrderItem { sku?: string; name: string; brand?: string; spec?: string; qty: number; unit: string; price?: number }
export interface OrderRow {
  id: string; po: string; supplier: string; status: string; delivery_date: string | null; delivery_time: string; method: string;
  address: string; notes: string; items: OrderItem[]; crew_received_at: string | null;
}

export const tokenOk = (t: string) => /^[A-Za-z0-9_-]{32,80}$/.test(t);
export const emailMatches = (invited: string, typed: string) => !!typed.trim() && invited.trim().toLowerCase() === typed.trim().toLowerCase();

/** What a crew may see of a material order: never prices; supplier only when the contractor allows it. */
export function crewOrderView(o: OrderRow, share: CrewShare) {
  return {
    id: o.id, po: o.po,
    supplier: share.supplier ? o.supplier : "",
    submitted: o.status !== "draft",
    statusLabel: o.status === "draft" ? "Draft list — not yet ordered from supplier" : o.status === "delivered" ? "Delivered" : "Ordered from supplier",
    delivery: { date: o.delivery_date, time: o.delivery_time, method: o.method, address: o.address },
    notes: o.notes, received: o.crew_received_at,
    items: (o.items ?? []).map((i) => ({ name: i.name, brand: i.brand ?? "", spec: i.spec ?? "", qty: i.qty, unit: i.unit })),
  };
}

export const REQUEST_STATUSES = ["submitted", "under_review", "approved", "rejected", "ordered", "delivered", "closed"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const requestLabel = (s: string) => s.replace("_", " ").replace(/^./, (c) => c.toUpperCase());

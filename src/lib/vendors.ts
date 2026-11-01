/** Vendor directory rules shared by My Vendors, Trade Connect handoff, and tests. */
export const VENDOR_CLASSES = ["Labor crew", "Specialty subcontractor", "Material supplier", "Equipment provider", "Inspection service", "Professional service", "Other vendor"] as const;

export const TRADE_CONNECT_ORIGINS = ["https://storm-roof-trade-connect.lovable.app", "https://id-preview--eb916e67-ffec-4d2c-a073-3dfbbe68572a.lovable.app"];

/** What Trade Connect sends when a contractor taps "Add to My Vendors". Only these fields are kept. */
export interface MarketplaceVendor { source: string; source_id: string; name: string; category?: string; phone?: string; website?: string; address?: string; service_area?: string; description?: string; rating?: number | null; partner?: boolean }

const str = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Validates a message from Trade Connect. Returns null for anything malformed. */
export function parseMarketplaceVendor(v: unknown): MarketplaceVendor | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const source = str(o["source"], 40), source_id = str(o["source_id"], 200), name = str(o["name"], 200);
  if (!/^[a-z_-]+$/.test(source) || !source_id || !name) return null;
  const website = str(o["website"], 400);
  return {
    source, source_id, name, category: str(o["category"], 80), phone: str(o["phone"], 40),
    website: /^https?:\/\//i.test(website) ? website : "", address: str(o["address"]), service_area: str(o["service_area"], 120),
    description: str(o["description"], 1000), rating: typeof o["rating"] === "number" && isFinite(o["rating"]) ? o["rating"] : null, partner: o["partner"] === true,
  };
}

export const vendorKey = (source: string, id: string | null) => `${source}:${id ?? ""}`;

/** New directory row from a marketplace profile. Marketplace data lives in `marketplace`; private fields start empty. */
export function vendorRowFromMarketplace(m: MarketplaceVendor, companyId: string, userId: string) {
  return {
    company_id: companyId, created_by: userId, name: m.name, phone: m.phone ?? "", website: m.website ?? "", trade: m.category ?? "",
    service_area: m.service_area ?? "", categories: ["Specialty subcontractor"], source: `tc-${m.source}`, source_id: m.source_id,
    marketplace: { ...m, synced_at: new Date().toISOString() },
  };
}

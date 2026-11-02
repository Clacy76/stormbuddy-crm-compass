import { z } from "zod";

export const LEAD_CATEGORIES = ["Inbound leads", "Appointments", "Canvassing & data", "Freelancers"] as const;
export const ProviderSchema = z.object({
  id: z.string().uuid(), name: z.string().min(1).max(200), tagline: z.string().max(500), description: z.string().max(15000),
  category: z.enum(LEAD_CATEGORIES), lead_types: z.array(z.string().max(100)).max(50), service_areas: z.array(z.string().max(100)).max(100),
  price_per_lead: z.number().nonnegative().nullable(), price_per_appointment: z.number().nonnegative().nullable(), price_monthly: z.number().nonnegative().nullable(),
  min_commitment: z.string().max(500), exclusive: z.boolean(), preferred: z.boolean(), preferred_rank: z.number().nullable(),
  provider_claims: z.string().max(10000), source_url: z.string().url().refine((u) => u.startsWith("https://")).nullable(),
  website: z.string().url().refine((u) => u.startsWith("https://")).nullable(), based_in: z.string().max(200),
  avg: z.number().min(0).max(5), count: z.number().int().nonnegative(), demo: z.boolean(),
  sponsored: z.boolean().default(false),
});
export type LeadProvider = z.infer<typeof ProviderSchema>;
export const CatalogSchema = z.object({ version: z.literal(1), providers: z.array(ProviderSchema).max(3000) });
export type ProviderFilters = { search: string; category: string; area: string; leadType: string; pricing: string; sort: string };
export function preferredPlacements(providers: readonly LeadProvider[]) {
  return providers.filter((p) => p.preferred && p.sponsored).sort((a, b) => (a.preferred_rank ?? 99) - (b.preferred_rank ?? 99));
}
export function priceLines(p: LeadProvider) {
  return [[p.price_per_lead, "lead"], [p.price_per_appointment, "appointment"], [p.price_monthly, "month"]].flatMap(([value, unit]) => typeof value === "number" ? [`From $${value.toLocaleString("en-US")}/${unit}`] : []);
}
export function lowestPrice(p: LeadProvider) {
  const prices = [p.price_per_lead, p.price_per_appointment, p.price_monthly].filter((n): n is number => n !== null);
  return prices.length ? Math.min(...prices) : Infinity;
}
export function filterProviders(providers: readonly LeadProvider[], f: ProviderFilters) {
  const q = f.search.trim().toLowerCase();
  return providers.filter((p) => (!f.category || p.category === f.category)
    && (!q || `${p.name} ${p.tagline} ${p.description}`.toLowerCase().includes(q))
    && (!f.leadType || p.lead_types.includes(f.leadType))
    && (!f.area || p.service_areas.some((area) => area === f.area || /^(national|nationwide)$/i.test(area)))
    && (!f.pricing || (f.pricing === "Per lead" ? p.price_per_lead !== null : f.pricing === "Per appointment" ? p.price_per_appointment !== null : f.pricing === "Monthly" ? p.price_monthly !== null : priceLines(p).length === 0)))
    .sort((a, b) => Number(b.preferred) - Number(a.preferred) || (a.preferred && b.preferred ? (a.preferred_rank ?? 99) - (b.preferred_rank ?? 99) : 0)
      || (f.sort === "price" ? lowestPrice(a) - lowestPrice(b) : f.sort === "name" ? a.name.localeCompare(b.name) : b.avg - a.avg));
}
export const CompanyInput = z.object({ companyId: z.string().uuid() });
export const FavoriteInput = CompanyInput.extend({ providerId: z.string().uuid(), saved: z.boolean() });
export const QuoteInput = CompanyInput.extend({
  requestId: z.string().uuid(), providerId: z.string().uuid(), contactName: z.string().trim().min(1).max(200),
  businessName: z.string().trim().min(1).max(200), email: z.string().email().max(250), phone: z.string().trim().min(7).max(50),
  serviceArea: z.string().trim().min(1).max(300), leadType: z.string().trim().min(1).max(100), monthlyBudget: z.string().max(100), message: z.string().trim().min(1).max(5000),
});
export const ReviewInput = CompanyInput.extend({ providerId: z.string().uuid(), rating: z.number().int().min(1).max(5), body: z.string().trim().min(1).max(5000) });
export const FollowUpInput = CompanyInput.extend({ requestId: z.string().uuid(), eventId: z.string().uuid(), body: z.string().trim().min(1).max(5000) });
export const ReceiptSchema = z.object({ remote_id: z.string().min(1).max(200), status: z.enum(["submitted", "delivered"]), receipt_id: z.string().min(1).max(200).nullable(), delivered_at: z.string().datetime().nullable() });
export function confirmedDelivery(receipt: z.infer<typeof ReceiptSchema>) {
  return receipt.status === "delivered" && Boolean(receipt.receipt_id && receipt.delivered_at);
}
export const REQUEST_STATUS: Record<string, string> = { awaiting_delivery: "Saved · awaiting delivery", submitted: "Submitted · delivery unconfirmed", delivered: "Delivery confirmed", failed: "Delivery failed" };
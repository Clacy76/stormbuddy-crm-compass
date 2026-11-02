import { describe, expect, it } from "vitest";
import { confirmedDelivery, filterProviders, preferredPlacements, QuoteInput, ReviewInput, type LeadProvider, type ProviderFilters } from "./lead-generation";
const provider: LeadProvider = { id: "00000000-0000-4000-8000-000000000001", name: "Test provider", tagline: "Test", description: "Test record", category: "Inbound leads", lead_types: ["Replacement"], service_areas: ["Nationwide"], price_per_lead: 90, price_per_appointment: null, price_monthly: null, min_commitment: "None", exclusive: false, preferred: false, preferred_rank: null, provider_claims: "", source_url: null, website: null, based_in: "", avg: 0, count: 0, demo: true, sponsored: false };
const filters: ProviderFilters = { search: "", category: "", area: "", leadType: "", pricing: "", sort: "price" };
describe("Native lead generation rules", () => {
  it("places paid preferred vendors by administrative rank without altering reviews", () => {
    const paid = { ...provider, preferred: true, sponsored: true, preferred_rank: 2, avg: 2.5 };
    const first = { ...paid, preferred_rank: 1, avg: 1 };
    expect(preferredPlacements([paid, provider, first])).toEqual([first, paid]);
    expect(paid.avg).toBe(2.5);
    expect(preferredPlacements([{ ...paid, sponsored: false }])).toHaveLength(0);
  });
  it("matches nationwide providers to a state", () => expect(filterProviders([provider], { ...filters, area: "Texas" })).toHaveLength(1));
  it("preserves each of the four source categories", () => {
    for (const category of ["Inbound leads", "Appointments", "Canvassing & data", "Freelancers"] as const) expect(filterProviders([{ ...provider, category }], { ...filters, category })).toHaveLength(1);
    expect(filterProviders([provider], { ...filters, category: "Appointments" })).toHaveLength(0);
  });
  it("filters search, lead type and pricing", () => {
    expect(filterProviders([provider], { ...filters, search: "TEST", leadType: "Replacement", pricing: "Per lead" })).toHaveLength(1);
    expect(filterProviders([provider], { ...filters, leadType: "Commercial" })).toHaveLength(0);
    expect(filterProviders([provider], { ...filters, pricing: "Monthly" })).toHaveLength(0);
  });
  it("sorts by displayed price rather than legacy price fields", () => expect(filterProviders([provider, { ...provider, id: "00000000-0000-4000-8000-000000000002", price_per_lead: 30 }], filters)[0]?.price_per_lead).toBe(30));
  it("never confirms delivery without a receipt and delivery time", () => {
    expect(confirmedDelivery({ remote_id: "r", status: "delivered", receipt_id: null, delivered_at: null })).toBe(false);
    expect(confirmedDelivery({ remote_id: "r", status: "submitted", receipt_id: "r", delivered_at: "2026-11-02T00:00:00Z" })).toBe(false);
    expect(confirmedDelivery({ remote_id: "r", status: "delivered", receipt_id: "receipt-1", delivered_at: "2026-11-02T00:00:00Z" })).toBe(true);
  });
  it("rejects review ratings outside one to five", () => {
    expect(ReviewInput.safeParse({ companyId: provider.id, providerId: provider.id, rating: 6, body: "test" }).success).toBe(false);
    expect(ReviewInput.safeParse({ companyId: provider.id, providerId: provider.id, rating: 5, body: "test" }).success).toBe(true);
  });
  it("requires the service area and lead type on quote requests", () => expect(QuoteInput.safeParse({ companyId: provider.id, providerId: provider.id, requestId: provider.id, contactName: "Test", businessName: "Test", email: "test@example.com", phone: "5551234567", serviceArea: "", leadType: "", monthlyBudget: "", message: "Test" }).success).toBe(false));
});
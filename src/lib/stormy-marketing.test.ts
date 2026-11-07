import { describe, expect, it } from "vitest";
import { MARKETING_PACKAGES, contentWarnings, liveMarketingAccess, marketingDraftSchema, seoReview } from "./stormy-marketing";
describe("Stormy Marketing proposed commercial rules", () => {
  it("Starter is proposed $99 and 2 blogs", () => { expect(MARKETING_PACKAGES[0].cents).toBe(9900); expect(MARKETING_PACKAGES[0].blogs).toBe(2); });
  it("Pro is proposed $199 and 4 blogs", () => { expect(MARKETING_PACKAGES[1].cents).toBe(19900); expect(MARKETING_PACKAGES[1].blogs).toBe(4); });
  it("Growth is proposed $349 with no invented blog allowance", () => { expect(MARKETING_PACKAGES[2].cents).toBe(34900); expect(MARKETING_PACKAGES[2].blogs).toBeNull(); });
  it("sandbox payment does not activate live marketing", () => { expect(liveMarketingAccess({ status: "active", environment: "sandbox", verified_event_id: "verified", paid_through: "2026-12-01T00:00:00Z" }, Date.parse("2026-11-07"))).toBe(false); });
  it("expired payment does not activate marketing", () => { expect(liveMarketingAccess({ status: "active", environment: "live", verified_event_id: "verified", paid_through: "2026-11-01T00:00:00Z" }, Date.parse("2026-11-07"))).toBe(false); });
  it("verified active unexpired live entitlement activates marketing", () => { expect(liveMarketingAccess({ status: "active", environment: "live", verified_event_id: "verified", paid_through: "2026-12-01T00:00:00Z" }, Date.parse("2026-11-07"))).toBe(true); });
  it("unverified entitlement cannot activate marketing", () => { expect(liveMarketingAccess({ status: "active", environment: "live", verified_event_id: null, paid_through: "2026-12-01T00:00:00Z" }, Date.parse("2026-11-07"))).toBe(false); });
});
describe("Content safeguards and metadata review", () => {
  it("flags weather claims without evidence", () => { expect(contentWarnings("Hail hit our community yesterday.", "").length).toBeGreaterThan(0); });
  it("flags guaranteed rankings", () => { expect(contentWarnings("Guaranteed rankings and traffic", "").length).toBeGreaterThan(0); });
  it("flags repeated scaled paragraphs", () => { const p = "An original roof inspection should include safe professional evaluation"; expect(contentWarnings(`${p}. ${p}.`, "").length).toBeGreaterThan(0); });
  it("local keyword candidates use only entered services and areas", () => { expect(seoReview({ title: "Roof care", description: "Inspection service", headings: "Roof inspections", company: "Test Roofer", areas: "Dallas, Plano", services: "Roof inspection" }).keywords).toEqual(["Roof inspection Dallas", "Roof inspection Plano"]); });
  it("rejects invalid scheduling timezone", () => { expect(marketingDraftSchema.safeParse({ companyId: "d16f9fab-ef46-4601-9b4d-9b51cdfbfab0", kind: "blog", channel: "manual", title: "Roof care", body: "Roof care facts", facts: "", aiDisclosure: false, plannedAt: null, timezone: "Fake/Timezone" }).success).toBe(false); });
});
import { describe, expect, it } from "vitest";
import { demoReadiness, INTERNAL_DEMO_COMPANY_ID, INTERNAL_DEMO_PARTNERS, internalToolAccess, preferredCompanyId } from "./internal-demo";

const active = { user_id: INTERNAL_DEMO_PARTNERS[1].userId, kind: "owner_internal", scope: ["all_tools"], revoked_at: null };

describe("internal demo partner access", () => {
  it("allows only the exact granted person and preserves revocation", () => {
    expect(internalToolAccess([active], active.user_id, "marketing")).toBe(true);
    expect(internalToolAccess([active], "someone-else", "marketing")).toBe(false);
    expect(internalToolAccess([{ ...active, revoked_at: "2026-11-17" }], active.user_id, "marketing")).toBe(false);
  });

  it("supports a narrow grant without turning it into all-tools access", () => {
    const grant = { ...active, scope: ["measurements"] };
    expect(internalToolAccess([grant], active.user_id, "measurements")).toBe(true);
    expect(internalToolAccess([grant], active.user_id, "marketing")).toBe(false);
  });

  it("prefers the internal company for Will without merging his other company", () => {
    const companies = [{ companyId: "other-company" }, { companyId: INTERNAL_DEMO_COMPANY_ID }];
    expect(preferredCompanyId(active.user_id, companies, null)).toBe(INTERNAL_DEMO_COMPANY_ID);
    expect(preferredCompanyId(active.user_id, companies, "other-company")).toBe("other-company");
    expect(preferredCompanyId("unrelated-user", companies, null)).toBe("other-company");
  });

  it("never turns internal permission into provider or payment readiness", () => {
    const rows = demoReadiness({ measurementProvider: false, savedMeasurements: 0, aiConfigured: false, appEmailConfigured: false, personalMailConnected: false, supplierConnections: 0, quickBooksConnected: false, meetingConnections: 0, twilioConfigured: false, phoneAgents: 0, phoneNumbers: 0, harborShieldBindings: 0, liveStripeKey: false });
    expect(rows.every((r) => r.permitted)).toBe(true);
    expect(rows.find((r) => r.tool === "Measurements & estimates")?.connected).toContain("not configured");
    expect(rows.find((r) => r.tool === "Macy supplements & paid purchases")?.connected).toBe("Live billing not ready");
    expect(rows.find((r) => r.tool === "Materials & purchasing")?.note).toContain("no order is sent");
  });
});

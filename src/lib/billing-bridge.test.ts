import { describe, expect, it } from "vitest";
import { billingEventSchema, hasAccess, isLiveEntitlement, mapProduct, seatLimit } from "./billing-bridge";

const validEvent = {
  event_id: "evt_test_123456",
  environment: "sandbox",
  kind: "activated",
  customer: { email: "owner@roofing.com", name: "Roofer", external_user_id: "u_1" },
  company: { name: "Top Roofing", external_company_id: "co_1" },
  subscription: {
    id: "sub_123",
    customer_id: "cus_123",
    status: "active",
    product_key: "stormbuddy_cip_monthly",
    extra_seats: 3,
    agents: ["stormy_sales"],
    jackie: false,
    billing_cycle: "monthly",
    current_period_end: new Date(Date.now() + 86400000).toISOString(),
  },
};

describe("billingEventSchema", () => {
  it("accepts a valid activation event", () => {
    expect(billingEventSchema.parse(validEvent).subscription.extra_seats).toBe(3);
  });
  it("rejects a bad email", () => {
    expect(() => billingEventSchema.parse({ ...validEvent, customer: { ...validEvent.customer, email: "nope" } })).toThrow();
  });
  it("rejects seats above the 200 cap", () => {
    expect(() => billingEventSchema.parse({ ...validEvent, subscription: { ...validEvent.subscription, extra_seats: 201 } })).toThrow();
  });
  it("rejects unknown event kinds", () => {
    expect(() => billingEventSchema.parse({ ...validEvent, kind: "refunded" })).toThrow();
  });
});

describe("mapProduct", () => {
  it("maps the CRM platform key to crm", () => expect(mapProduct("stormbuddy_cip_monthly")).toBe("crm"));
  it("maps seat and agent keys to crm", () => {
    expect(mapProduct("stormbuddy_seat_2_9")).toBe("crm");
    expect(mapProduct("stormbuddy_ai_agent_monthly")).toBe("crm");
  });
  it("maps BuddyScope products away from CRM access", () => expect(mapProduct("buddyscope_measurement")).toBe("buddyscope"));
  it("rejects unknown products", () => expect(mapProduct("random_thing")).toBe("unknown"));
});

describe("hasAccess", () => {
  const future = new Date(Date.now() + 86400000).toISOString();
  const past = new Date(Date.now() - 86400000).toISOString();
  it("active with future period has access", () => expect(hasAccess("active", future)).toBe(true));
  it("past_due keeps grace access while period runs", () => expect(hasAccess("past_due", future)).toBe(true));
  it("canceled keeps access until paid period ends", () => {
    expect(hasAccess("canceled", future)).toBe(true);
    expect(hasAccess("canceled", past)).toBe(false);
  });
  it("canceled with no period end has no access", () => expect(hasAccess("canceled", null)).toBe(false));
  it("incomplete has no access", () => expect(hasAccess("incomplete", future)).toBe(false));
});

describe("seatLimit", () => {
  it("base plan includes 1 user", () => expect(seatLimit(0)).toBe(1));
  it("adds extra seats", () => expect(seatLimit(9)).toBe(10));
  it("caps at 201 users", () => expect(seatLimit(500)).toBe(201));
});

describe("isLiveEntitlement", () => {
  const future = new Date(Date.now() + 86400000).toISOString();
  it("live + active counts", () => expect(isLiveEntitlement("live", "active", future)).toBe(true));
  it("sandbox never counts as live activation", () => expect(isLiveEntitlement("sandbox", "active", future)).toBe(false));
  it("live + expired canceled does not count", () => expect(isLiveEntitlement("live", "canceled", new Date(Date.now() - 1000).toISOString())).toBe(false));
});

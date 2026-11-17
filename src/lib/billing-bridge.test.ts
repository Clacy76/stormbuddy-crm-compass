import { describe, expect, it } from "vitest";
import { billingEventSchema, hasAccess, hasIncludedCrmSubscription, hasPaidFirstOnDoor, isLiveEntitlement, isStaleBillingEvent, mapProduct, seatLimit } from "./billing-bridge";

const validEvent = {
  event_id: "evt_test_123456",
  environment: "sandbox",
  kind: "activated",
  occurred_at: "2026-11-17T14:32:00Z",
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
  it("requires a source timestamp for replay ordering", () => {
    const { occurred_at: _omitted, ...withoutTimestamp } = validEvent;
    expect(() => billingEventSchema.parse(withoutTimestamp)).toThrow();
    expect(() => billingEventSchema.parse({ ...validEvent, occurred_at: "yesterday" })).toThrow();
  });
});

describe("billing event ordering", () => {
  it("rejects an older snapshot", () => expect(isStaleBillingEvent(
    { source_event_id: "evt_new", source_occurred_at: "2026-11-17T14:33:00Z" },
    { event_id: "evt_old", occurred_at: "2026-11-17T14:32:00Z" },
  )).toBe(true));
  it("rejects competing snapshots at the same timestamp", () => expect(isStaleBillingEvent(
    { source_event_id: "evt_b", source_occurred_at: "2026-11-17T14:32:00Z" },
    { event_id: "evt_a", occurred_at: "2026-11-17T14:32:00Z" },
  )).toBe(true));
  it("allows the same event to retry after a failure", () => expect(isStaleBillingEvent(
    { source_event_id: "evt_retry", source_occurred_at: "2026-11-17T14:32:00Z" },
    { event_id: "evt_retry", occurred_at: "2026-11-17T14:32:00Z" },
  )).toBe(false));
  it("accepts a newer snapshot and legacy rows without ordering metadata", () => {
    expect(isStaleBillingEvent(
      { source_event_id: "evt_old", source_occurred_at: "2026-11-17T14:32:00Z" },
      { event_id: "evt_new", occurred_at: "2026-11-17T14:33:00Z" },
    )).toBe(false);
    expect(isStaleBillingEvent(
      { source_event_id: null, source_occurred_at: null },
      { event_id: "evt_new", occurred_at: "2026-11-17T14:33:00Z" },
    )).toBe(false);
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

describe('paid First on the Door', () => {
  const now = Date.parse('2026-11-06T06:24:00Z');
  const event = billingEventSchema.parse({ ...validEvent, environment: 'live', subscription: { ...validEvent.subscription, first_on_door: { subscribed: true, payment_verified: true, paid_through: '2026-12-06T06:24:00Z', stripe_price_id: 'price_fixture', stripe_invoice_id: 'in_fixture' } } });
  it('requires a separate add-on, not Core or Jackie', () => expect(hasPaidFirstOnDoor(billingEventSchema.parse({ ...validEvent, environment: 'live', subscription: { ...validEvent.subscription, jackie: true } }), now)).toBe(false));
  it('accepts active paid live add-on proof', () => expect(hasPaidFirstOnDoor(event, now)).toBe(true));
  it('rejects sandbox', () => expect(hasPaidFirstOnDoor({ ...event, environment: 'sandbox' }, now)).toBe(false));
  it.each(['trialing', 'past_due', 'canceled', 'incomplete'])('rejects %s automation even if Core keeps grace access', status => expect(hasPaidFirstOnDoor({ ...event, subscription: { ...event.subscription, status } }, now)).toBe(false));
  it('rejects expired paid period', () => expect(hasPaidFirstOnDoor(event, Date.parse('2026-12-06T06:24:00Z'))).toBe(false));
  it('rejects unverified payment', () => expect(hasPaidFirstOnDoor({ ...event, subscription: { ...event.subscription, first_on_door: { subscribed: true, payment_verified: false, paid_through: '2026-12-06T06:24:00Z', stripe_price_id: 'price_fixture', stripe_invoice_id: 'in_fixture' } } }, now)).toBe(false));
  it('never grants CRM automation from BuddyScope', () => expect(hasPaidFirstOnDoor({ ...event, subscription: { ...event.subscription, product_key: 'buddyscope_monthly' } }, now)).toBe(false));
});

describe("included CRM measurements", () => {
  const now = Date.parse("2026-11-17T14:00:00Z");
  const future = "2026-12-17T14:00:00Z";
  const row = { product_area: "crm", environment: "live", status: "active", current_period_end: future };
  it("includes measurements with an active live CRM subscription", () => expect(hasIncludedCrmSubscription([row], now)).toBe(true));
  it("keeps access through a canceled subscription's paid period", () => expect(hasIncludedCrmSubscription([{ ...row, status: "canceled" }], now)).toBe(true));
  it("does not mark a company paid when no entitlement exists", () => expect(hasIncludedCrmSubscription([], now)).toBe(false));
  it("never accepts a sandbox entitlement as live payment", () => expect(hasIncludedCrmSubscription([{ ...row, environment: "sandbox" }], now)).toBe(false));
  it("never accepts a BuddyScope purchase as CRM access", () => expect(hasIncludedCrmSubscription([{ ...row, product_area: "buddyscope" }], now)).toBe(false));
  it("rejects an expired CRM subscription", () => expect(hasIncludedCrmSubscription([{ ...row, current_period_end: "2026-11-16T14:00:00Z" }], now)).toBe(false));
});

import { measurementAccess } from "./billing-bridge";
describe("measurementAccess", () => {
  const now = Date.parse("2026-11-17T12:00:00Z");
  const live = { product_area: "crm", environment: "live", status: "active", current_period_end: "2026-12-17T00:00:00Z" };
  const grant = { kind: "owner_internal", scope: ["measurements", "estimates"], revoked_at: null };
  it("allows a live CRM subscription", () => expect(measurementAccess([live], [], now)).toEqual({ allowed: true, basis: "subscription" }));
  it("allows an active owner-internal grant without a subscription", () => expect(measurementAccess([], [grant], now)).toEqual({ allowed: true, basis: "owner_internal" }));
  it("denies a revoked owner-internal grant", () => expect(measurementAccess([], [{ ...grant, revoked_at: "2026-11-17T10:00:00Z" }], now).allowed).toBe(false));
  it("denies a grant not scoped to measurements", () => expect(measurementAccess([], [{ ...grant, scope: ["estimates"] }], now).allowed).toBe(false));
  it("still denies a sandbox-only entitlement with no grant", () => expect(measurementAccess([{ ...live, environment: "sandbox" }], [], now).allowed).toBe(false));
});

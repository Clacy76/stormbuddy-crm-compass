import { describe, expect, it } from "vitest";
import { campaignAttributionMatches, settledPaymentMatches, supplementAttributionMatches } from "./payment-fulfillment";

const supplement = { id: "sup_1", order_no: "SB-0001", company_id: "company_1", price_cents: 12500 };
const paid = {
  status: "complete",
  payment_status: "paid",
  livemode: true,
  amount_total: 12500,
  currency: "usd",
  metadata: { supplementId: "sup_1", orderNo: "SB-0001", companyId: "company_1" },
};

describe("settledPaymentMatches", () => {
  it("accepts a settled $125 live payment in USD", () => expect(settledPaymentMatches(paid, "live", 12500)).toBe(true));
  it("rejects a test event in the live environment", () => expect(settledPaymentMatches({ ...paid, livemode: false }, "live", 12500)).toBe(false));
  it("rejects a live event in the test environment", () => expect(settledPaymentMatches(paid, "sandbox", 12500)).toBe(false));
  it("rejects an unpaid or incomplete session", () => {
    expect(settledPaymentMatches({ ...paid, payment_status: "unpaid" }, "live", 12500)).toBe(false);
    expect(settledPaymentMatches({ ...paid, status: "open" }, "live", 12500)).toBe(false);
  });
  it("rejects a different amount or currency", () => {
    expect(settledPaymentMatches({ ...paid, amount_total: 15000 }, "live", 12500)).toBe(false);
    expect(settledPaymentMatches({ ...paid, currency: "eur" }, "live", 12500)).toBe(false);
  });
});

describe("campaignAttributionMatches", () => {
  it("requires the exact persisted recipient count and quoted price", () => {
    expect(campaignAttributionMatches({ recipient_count: 500, price_cents: 2500 }, 500, 2500)).toBe(true);
    expect(campaignAttributionMatches({ recipient_count: 501, price_cents: 2500 }, 500, 2500)).toBe(false);
    expect(campaignAttributionMatches({ recipient_count: 500, price_cents: null }, 500, 2500)).toBe(false);
  });
});

describe("supplementAttributionMatches", () => {
  it("accepts the matching supplement, company and order", () => expect(supplementAttributionMatches(paid, supplement, "live")).toBe(true));
  it("rejects another supplement", () => expect(supplementAttributionMatches({ ...paid, metadata: { ...paid.metadata, supplementId: "sup_2" } }, supplement, "live")).toBe(false));
  it("rejects another company", () => expect(supplementAttributionMatches({ ...paid, metadata: { ...paid.metadata, companyId: "company_2" } }, supplement, "live")).toBe(false));
  it("rejects another order number", () => expect(supplementAttributionMatches({ ...paid, metadata: { ...paid.metadata, orderNo: "SB-0002" } }, supplement, "live")).toBe(false));
});

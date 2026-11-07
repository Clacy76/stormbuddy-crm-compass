import { describe, it, expect } from "vitest";
import { phoneEstimate, PHONE_AGENT_TERMS, buyPhrase } from "./phone-agents";

describe("phone agent draft package", () => {
  it("one agent with one number and under 300 minutes is $150", () => {
    expect(phoneEstimate([{ numbers: 1, connectedSeconds: 299 * 60 }]).totalCents).toBe(15000);
  });
  it("extra number is $10/month", () => {
    expect(phoneEstimate([{ numbers: 3, connectedSeconds: 0 }]).numbersCents).toBe(2000);
  });
  it("overage is $0.25/min, rounded up once on the aggregate", () => {
    const e = phoneEstimate([{ numbers: 1, connectedSeconds: 300 * 60 + 61 }]);
    expect(e.overageMinutes).toBe(2);
    expect(e.overageCents).toBe(50);
  });
  it("does not bill the generic AI seat and is still a draft", () => {
    expect(PHONE_AGENT_TERMS.billsGenericAiSeat).toBe(false);
    expect(PHONE_AGENT_TERMS.status).toBe("draft");
  });
  it("purchase needs the exact typed phrase", () => {
    expect(buyPhrase("+14695550100")).toBe("BUY +14695550100");
  });
});

import { usageForProduct, OUTBOUND_AGENT_TERMS, OUTBOUND_AGENT_NAME, PRODUCT_LABEL } from "./phone-agents";
describe("inbound vs outbound separation", () => {
  const rows = [{ product: "inbound_receptionist", connected_seconds: 600 }, { product: "outbound_jackie", connected_seconds: 120 }, { product: null, connected_seconds: 60 }];
  it("inbound minutes never include outbound usage", () => { expect(usageForProduct(rows, "inbound")).toBe(660); });
  it("outbound minutes never include inbound usage", () => { expect(usageForProduct(rows, "outbound")).toBe(120); });
  it("outbound agent is always named Jackie and priced $199 draft", () => { expect(OUTBOUND_AGENT_NAME).toBe("Jackie"); expect(OUTBOUND_AGENT_TERMS.monthlyCents).toBe(19900); expect(OUTBOUND_AGENT_TERMS.billingActive).toBe(false); });
  it("labels are distinct", () => { expect(PRODUCT_LABEL.inbound).toBe("Inbound Receptionist"); expect(PRODUCT_LABEL.outbound).toBe("Jackie Outbound"); });
});

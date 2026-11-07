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

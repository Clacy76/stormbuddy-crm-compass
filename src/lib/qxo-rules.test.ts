import { describe, it, expect } from "vitest";
import { canSubmit, classifySubmit, parsePricing, parseQxoSetup, skuQuery, buildSubmitPayload, type QxoOrderInput } from "./qxo-rules";

const base: QxoOrderInput = { apiSiteId: "SITE", accountId: "280381", uuid: "u-1", po: "PO-1", method: "Pickup", branch: "180", lines: [{ itemNumber: "413335", quantity: 3, uom: "BDL" }] };

describe("qxo rules", () => {
  it("blocks resubmitting sent, confirmed or unknown orders", () => {
    expect(canSubmit("draft")).toBe(true);
    expect(canSubmit("rejected")).toBe(true);
    expect(canSubmit("submitting")).toBe(false);
    expect(canSubmit("confirmed")).toBe(false);
    expect(canSubmit("unknown")).toBe(false);
  });
  it("only a 200 with an orderId is QXO-confirmed", () => {
    expect(classifySubmit(200, { orderId: "TD24077" })).toEqual({ state: "confirmed", orderId: "TD24077" });
    expect(classifySubmit(200, {}).state).toBe("unknown");
  });
  it("timeouts and 500s are ambiguous, 4xx are rejected", () => {
    expect(classifySubmit("timeout", null).state).toBe("unknown");
    expect(classifySubmit(500, null).state).toBe("unknown");
    expect(classifySubmit(403, null).state).toBe("rejected");
  });
  it("parses account pricing per UOM", () => {
    const r = parsePricing({ result: { priceInfo: { "413335": { BDL: 56.17 }, "39596": { EA: 0 } }, unavailableSkuList: ["39596"] } });
    expect(r.prices["413335"]?.["BDL"]).toBe(56.17);
    expect(r.unavailable).toEqual(["39596"]);
    expect(skuQuery([{ itemNumber: "253729", uom: "BDL" }, { itemNumber: "253737" }])).toBe("253729:BDL,253737");
  });
  it("parses QXO's documented accountLegacyId and account-bound branch", () => {
    const result = parseQxoSetup({
      result: {},
      accounts: [{
        accountLegacyId: "280381",
        accountName: "e-Commerce Test Customer-BR180",
        accountEnabled: true,
        isAccountClosed: false,
        branch: { branchNumber: "300", branchName: "DENVER HUB BRANCH", active: true },
      }],
    });
    expect(result.accounts).toEqual([{ id: "280381", name: "e-Commerce Test Customer-BR180" }]);
    expect(result.branches).toEqual([{ id: "300", name: "DENVER HUB BRANCH", accountId: "280381" }]);
  });
  it("keeps legacy account and branch shapes and rejects closed or inactive choices", () => {
    const result = parseQxoSetup({
      result: [
        { accountId: "OPEN", accountName: "Open account", accountEnabled: true },
        { accountId: "CLOSED", accountName: "Closed account", isAccountClosed: true },
      ],
    }, { result: [{ branchId: "180", branchName: "Open branch", active: true }, { branchId: "999", branchName: "Inactive branch", active: false }] });
    expect(result.accounts).toEqual([{ id: "OPEN", name: "Open account" }]);
    expect(result.branches).toEqual([{ id: "180", name: "Open branch" }]);
  });
  it("enforces spec field limits", () => {
    const bad = buildSubmitPayload({ ...base, accountId: "1234567", po: "x".repeat(23) });
    expect(bad.ok).toBe(false);
    expect(buildSubmitPayload({ ...base, method: "Delivery" }).ok).toBe(false);
    const ok = buildSubmitPayload(base);
    expect(ok.ok && (ok.body["shipping"] as { shippingMethod: string }).shippingMethod).toBe("P");
  });
});

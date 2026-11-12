import { describe, expect, it } from "vitest";
import {
  ABC_CALLBACK_URL, ABC_OAUTH, abcExactItemsRequest, abcPricingRequest, abcSearchRequest,
  buildAbcOrder, classifyAbcSubmission, parseAbcAccounts, parseAbcCatalog, parseAbcOrderStatus, parseAbcPricing,
} from "./abc";

const accountBody = { shipTos: [{ number: "2010466-2", name: "Sandbox Roofing", status: "active", isSellable: true, branches: [{ number: "340", name: "ABC Sandbox", status: "active" }] }, { number: "retired", status: "active", branches: [] }] };
const catalogBody = { items: [{ itemNumber: "17CTRV12FN", itemDescription: "Sandbox test item", isDimensional: false, uoms: [{ code: "PC", description: "stocking" }], branches: [{ number: "340" }] }] };

describe("ABC documented sandbox mapping", () => {
  it("uses only the official environment-specific OAuth and API hosts and exact callback", () => {
    expect(ABC_CALLBACK_URL).toBe("https://newlook.stormbuddy.co/api/public/suppliers/callback");
    expect(ABC_OAUTH.sandbox.authorizeUrl).toContain("sandbox.auth.partners.abcsupply.com");
    expect(ABC_OAUTH.sandbox.tokenUrl).toContain("/v1/token");
    expect(ABC_OAUTH.sandbox.apiBase).toBe("https://partners-sb.abcsupply.com");
    expect(ABC_OAUTH.production.apiBase).toBe("https://partners.abcsupply.com");
  });

  it("maps only sellable Ship-To accounts with usable associated branches", () => {
    expect(parseAbcAccounts(accountBody)).toEqual({ accounts: [{ id: "2010466-2", name: "Sandbox Roofing" }], branches: [{ id: "340", name: "ABC Sandbox", accountId: "2010466-2" }] });
  });

  it("searches approved item numbers at the selected branch and maps stocking UOM", () => {
    expect(abcSearchRequest("17CTRV12FN", "340").filters).toEqual([
      { key: "itemNumber", condition: "contains", values: ["17CTRV12FN"], joinCondition: "and" },
      { key: "branchNumber", condition: "equals", values: ["340"], joinCondition: null },
    ]);
    expect(abcExactItemsRequest(["17CTRV12FN", "0150013884"], "340").pagination.itemsPerPage).toBe(100);
    expect(parseAbcCatalog(catalogBody, "340")).toEqual([{ itemNumber: "17CTRV12FN", name: "Sandbox test item", uoms: ["PC"], requiresDimensions: false, availableAtBranch: true }]);
  });

  it("builds and parses user-specific account pricing without treating zero as an error", () => {
    const request = abcPricingRequest("price-request", "2010466-2", "340", [{ id: "1", itemNumber: "17CTRV12FN", quantity: 2, uom: "PC" }]);
    expect(request).toMatchObject({ shipToNumber: "2010466-2", branchNumber: "340", purpose: "ordering" });
    expect(parseAbcPricing({ lines: [{ ...request.lines[0], unitPrice: 0, status: { code: "OK" } }] })[0]).toMatchObject({ unitPrice: 0, priceUom: "PC", status: "OK" });
  });

  it("builds the documented order array with current price, contacts and explicit delivery service", () => {
    const built = buildAbcOrder({
      requestId: "request-1", purchaseOrder: "PO-SANDBOX", jobName: "Approved sandbox test", accountId: "2010466-2", branchId: "340",
      deliveryService: "CPU", method: "Pickup", deliveryDate: "2026-11-20", deliveryTime: "Anytime", address: "123 Main St, Orem, UT 84058", notes: "Sandbox only",
      submitter: { name: "CRM User", email: "user@example.com" }, deliveryContact: { name: "Site Contact", email: "site@example.com", phone: "555-555-5555" },
      lines: [{ sku: "17CTRV12FN", name: "local label", catalogName: "Sandbox test item", qty: 2, unit: "PC", price: 12.5, priceUom: "PC", requiresDimensions: false }],
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.body).toHaveLength(1);
    expect(built.body[0]).toMatchObject({ requestId: "request-1", purchaseOrder: "PO-SANDBOX", branchNumber: "340", deliveryService: "CPU", typeCode: "SO", shipTo: { number: "2010466-2" } });
  });

  it("fails closed for long POs, ambiguous delivery services, unpriced and dimensional lines", () => {
    const base = {
      requestId: "r", purchaseOrder: "THIS-PO-IS-FAR-TOO-LONG", jobName: "Job", accountId: "2010466-2", branchId: "340", deliveryService: "OTG", method: "Delivery" as const,
      deliveryDate: "2026-11-20", deliveryTime: "AM" as const, address: "123 Main St, Orem, UT 84058", notes: "", submitter: { name: "User", email: "user@example.com" },
      deliveryContact: { name: "Contact", email: "contact@example.com", phone: "5555555555" },
      lines: [{ sku: "17CTRV12FN", name: "", catalogName: "Item", qty: 1, unit: "PC", price: null, priceUom: "PC", requiresDimensions: true }],
    };
    const result = buildAbcOrder(base);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.join(" ")).toContain("1–16");
    expect(result.errors.join(" ")).toContain("pricing");
    expect(result.errors.join(" ")).toContain("dimensional");
  });

  it("confirms only HTTP 201 with the matching request ID and confirmation number", () => {
    expect(classifyAbcSubmission(201, { orders: [{ requestId: "r", confirmationNumber: "C10-1", message: "Ordered successfully" }] }, "r")).toEqual({ state: "confirmed", confirmationNumber: "C10-1", message: "Ordered successfully" });
    expect(classifyAbcSubmission(200, { orders: [{ requestId: "r", confirmationNumber: "C10-1" }] }, "r").state).toBe("unknown");
    expect(classifyAbcSubmission(201, { orders: [{ requestId: "other", confirmationNumber: "C10-1" }] }, "r").state).toBe("unknown");
    expect(classifyAbcSubmission(400, null, "r").state).toBe("rejected");
    expect(classifyAbcSubmission(409, null, "r").state).toBe("unknown");
    expect(classifyAbcSubmission(0, null, "r").state).toBe("unknown");
  });

  it("maps later order details only for the stored confirmation number", () => {
    expect(parseAbcOrderStatus({ salesOrder: { confirmationNumber: "C10-1", orderNumber: "10001", status: "Accepted" } }, "C10-1")).toEqual({ confirmationNumber: "C10-1", orderNumber: "10001", status: "Accepted" });
    expect(parseAbcOrderStatus({ salesOrder: { confirmationNumber: "other", status: "Accepted" } }, "C10-1")).toBeNull();
  });
});

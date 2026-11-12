import { describe, expect, it } from "vitest";
import { defaultEnvironment, knownPriceTotal, orderStateLabel, parseShipTo, sanitizedReceipt, validateMaterialLines } from "./supplier";

const line = { sku: "413335", name: "Architectural shingles", qty: 3, unit: "BDL", price: 56.17 };

describe("supplier material-order rules", () => {
  it("requires real line identifiers, positive quantities and supplier UOM", () => {
    expect(validateMaterialLines([line])).toEqual([]);
    expect(validateMaterialLines([{ ...line, sku: "" }])).toHaveLength(1);
    expect(validateMaterialLines([{ ...line, qty: 0 }])).toHaveLength(1);
    expect(validateMaterialLines([{ ...line, unit: "" }])).toHaveLength(1);
    expect(validateMaterialLines([])).toEqual(["Add at least one material line"]);
  });

  it("uses QXO UAT and supplier sandboxes by default, never production", () => {
    expect(defaultEnvironment("QXO")).toBe("uat");
    expect(defaultEnvironment("ABC Supply")).toBe("sandbox");
    expect(defaultEnvironment("SRS Distribution")).toBe("sandbox");
  });

  it("parses a complete ship-to address and rejects incomplete locations", () => {
    expect(parseShipTo("305 Pine Hollow Rd, Wylie, TX 75098")).toEqual({ address1: "305 Pine Hollow Rd", city: "Wylie", state: "TX", postalCode: "75098" });
    expect(parseShipTo("305 Pine Hollow Rd, Wylie")).toBeNull();
    expect(parseShipTo("305 Pine Hollow Rd, Wylie, Texas")).toBeNull();
  });

  it("keeps unpriced supplier lines out of the known-price subtotal", () => {
    expect(knownPriceTotal([line, { ...line, sku: "X", price: null }])).toEqual({ total: 168.51, unpriced: 1 });
  });

  it("does not call an ambiguous result sent or allow a fabricated receipt", () => {
    expect(orderStateLabel("unknown")).toContain("reconcile");
    expect(orderStateLabel("confirmed", null)).toContain("needs review");
    expect(sanitizedReceipt({ access_token: "must-not-survive", orderId: "A-1", status: "Accepted" })).toEqual({ orderId: "A-1", status: "Accepted" });
  });
});

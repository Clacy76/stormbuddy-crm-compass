import { describe, expect, it } from "vitest";
import { findLeadByAddress, normalizeAddress } from "./field-intake";

describe("Buddy Scope address matching", () => {
  const leads = [{ id: "L1", address: "124 Parkhurst Lane, Plano, TX" }, { id: "L2", address: "1916 Moore Dr, Plano" }];
  it("matches the same street written differently", () => {
    expect(findLeadByAddress(leads, "124 parkhurst ln.")?.id).toBe("L1");
  });
  it("does not match a different house number", () => {
    expect(findLeadByAddress(leads, "126 Parkhurst Lane")).toBeUndefined();
  });
  it("normalizes street words", () => {
    expect(normalizeAddress("1916 Moore Drive")).toBe("1916 moore dr");
  });
});

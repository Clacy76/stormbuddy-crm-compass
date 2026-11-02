import { describe, expect, it } from "vitest";
import { approvedItems, canPrint, MACY_PRICE_CENTS, supplementTotal } from "./macy-rules";

describe("Macy supplement rules", () => {
  it("a Macy supplement costs $125", () => { expect(MACY_PRICE_CENTS).toBe(12500); });
  it("can't print without the signed statement", () => { expect(canPrint([true], false)).toBe(false); });
  it("can't print with no confirmed item", () => { expect(canPrint([false, false], true)).toBe(false); });
  it("prints with one confirmed item and the statement", () => { expect(canPrint([false, true], true)).toBe(true); });
  it("total skips items missing quantity or price", () => {
    expect(supplementTotal([{ quantity: 10, unitPrice: 2.5 }, { quantity: null, unitPrice: 9 }, { quantity: 3, unitPrice: null }])).toBe(25);
  });
  it("rejected items stay out of the package", () => {
    expect(approvedItems(["drip edge", "starter", "permit"], { "0": "approved", "1": "rejected" })).toEqual(["drip edge"]);
  });
});

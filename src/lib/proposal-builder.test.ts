import { describe, expect, it } from "vitest";
import { lineTotal, starterItems, totals } from "./proposal-builder";

describe("proposal builder", () => {
  it("line total is qty × price to the cent", () => {
    expect(lineTotal({ desc: "", qty: 24.33, unit: "sq", price: 450 })).toBe(10948.5);
  });
  it("discount comes off before tax, deposit leaves balance", () => {
    const t = totals({ items: [{ desc: "", qty: 10, unit: "sq", price: 500 }], discount: 1000, taxPct: 8.25, deposit: 1000 });
    expect(t).toEqual({ subtotal: 5000, discount: 1000, tax: 330, total: 4330, deposit: 1000, balance: 3330 });
  });
  it("discount and deposit cannot exceed the price", () => {
    const t = totals({ items: [{ desc: "", qty: 1, unit: "job", price: 100 }], discount: 500, taxPct: 0, deposit: 999 });
    expect(t.total).toBe(0);
    expect(t.balance).toBe(0);
  });
  it("measured squares fill the shingle quantities", () => {
    expect(starterItems("replacement", 28.67)[1]?.qty).toBe(28.67);
  });
});

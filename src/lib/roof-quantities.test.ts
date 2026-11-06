import { describe, expect, it } from "vitest";
import { roofQuantities } from "./roof-quantities";

describe("Putting Green exact quantities", () => {
  it("keeps 5394.54591578 base separate from 10% waste and bundle rounding", () => {
    const q = roofQuantities(5394.54591578, 10);
    expect(q.baseSquares).toBeCloseTo(53.9454591578, 10);
    expect(q.wasteSqft).toBeCloseTo(539.454591578, 9);
    expect(q.totalSqft).toBeCloseTo(5934.000507358, 8);
    expect(q.orderSquares).toBeCloseTo(59 + 2/3, 10);
  });
  it("GAF 5538 base is 55.38 exact squares, not 56 order squares", () => {
    const q = roofQuantities(5538, 0);
    expect(q.baseSquares).toBe(55.38);
    expect(q.orderSquares).toBeCloseTo(55 + 2/3, 10);
    expect(Math.ceil(q.baseSquares)).toBe(56);
  });
  it("8% waste is separate and preserves GAF base", () => {
    const q = roofQuantities(5538, 8);
    expect(q.baseSqft).toBe(5538);
    expect(q.totalSqft).toBeCloseTo(5981.04, 8);
    expect(Math.ceil(q.totalSqft / 100)).toBe(60);
  });
});
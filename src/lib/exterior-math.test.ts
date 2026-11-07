import { describe, it, expect } from "vitest";
import { gableAreaSqft, sidingSqft, perimeterFromAreaFt, solarEstimate, wallSidingSqft, footprintDims, roofLines, valleyLengthFt, computeExterior } from "./exterior-math";
describe("computeExterior", () => {
  it("siding result matches Buddy Scope sidingSqft", () => {
    const r = computeExterior("siding", { perimeterFt: 160, wallHeightFt: 9, gables: 0, gableWidthFt: 0, rise: 6, openingsPct: 10 });
    expect(r.results.sqft).toBeCloseTo(1296, 5);
  });
  it("valleys count two per wing", () => {
    const r = computeExterior("roof_lines", { long: 40, short: 30, rise: 0, style: "gable", wings: [20] });
    expect((r.results as { valleys: number }).valleys).toBeCloseTo(28.28, 2);
  });
  it("refuses solar without panel data instead of inventing it", () => {
    expect(() => computeExterior("solar", { panels: 10 }, null)).toThrow();
  });
  it("rejects out-of-range inputs", () => {
    expect(() => computeExterior("siding", { perimeterFt: -5, wallHeightFt: 9, gables: 0, gableWidthFt: 0, rise: 6, openingsPct: 10 })).toThrow();
  });
});

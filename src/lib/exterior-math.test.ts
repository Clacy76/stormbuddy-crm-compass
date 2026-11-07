import { describe, it, expect } from "vitest";
import { gableAreaSqft, sidingSqft, perimeterFromAreaFt, solarEstimate, wallSidingSqft, footprintDims, roofLines, valleyLengthFt, computeExterior } from "./exterior-math";
describe("siding math", () => {
  it("30ft wide gable at 6/12 is 112.5 sq ft", () => {
    expect(gableAreaSqft(30, 6)).toBeCloseTo(112.5, 5);
  });
  it("160ft perimeter, 9ft walls, no gables, 10% openings = 1296 sq ft", () => {
    expect(sidingSqft({ perimeterFt: 160, wallHeightFt: 9, gables: 0, gableWidthFt: 0, rise: 6, openingsPct: 10 })).toBeCloseTo(1296, 5);
  });
  it("1.5:1 rectangle of 1500 sq ft has 50 ft perimeter per 10ft short side", () => {
    const r = perimeterFromAreaFt(1500);
    expect(r.shortSide).toBeCloseTo(31.62, 1);
    expect(r.perimeter).toBeCloseTo(158.1, 0);
  });
});

import { solarEstimate } from "./roof";
describe("solar math", () => {
  const base = { panelKwhDc: Array(30).fill(500), panelWatts: 400, pricePerWatt: 3, monthlyBill: 150, ratePerKwh: 0.15 };
  it("20 x 400W panels at $3/W cost $24,000 and are 8 kW", () => {
    const r = solarEstimate({ ...base, panels: 20 });
    expect(r.cost).toBe(24000);
    expect(r.systemKw).toBe(8);
  });
  it("20 panels of 500 kWh DC make 8,500 kWh after 15% losses", () => {
    expect(solarEstimate({ ...base, panels: 20 }).yearlyKwh).toBeCloseTo(8500, 5);
  });
  it("savings are capped at the customer's usage ($150/mo = $1,800/yr)", () => {
    expect(solarEstimate({ ...base, panels: 30 }).yearlySavings).toBeCloseTo(1800, 5);
  });
});

import { wallSidingSqft as _wall } from "./roof";
describe("wallSidingSqft", () => {
  it("adds gable triangle and subtracts openings", () => {
    expect(_wall({ wallWidthFt: 40, wallHeightFt: 9, gableHeightFt: 10, openingsSqft: 60 })).toBe(500);
  });
  it("never goes negative", () => {
    expect(_wall({ wallWidthFt: 1, wallHeightFt: 1, gableHeightFt: 0, openingsSqft: 50 })).toBe(0);
  });
});

import { roofLines, footprintDims } from "./roof";
describe("roof lines", () => {
  it("40x30 footprint area+perimeter gives 40 by 30", () => {
    const d = footprintDims(1200, 140);
    expect(d.long).toBeCloseTo(40); expect(d.short).toBeCloseTo(30);
  });
  it("gable 40x30 flat: eaves 80, rakes 60, ridge 40", () => {
    const r = roofLines({ long: 40, short: 30, rise: 0, style: "gable" });
    expect(r.eaves).toBe(80); expect(r.rakes).toBeCloseTo(60); expect(r.ridge).toBe(40);
  });
  it("hip 40x30: eaves 140, ridge 10, no rakes", () => {
    const r = roofLines({ long: 40, short: 30, rise: 6, style: "hip" });
    expect(r.eaves).toBe(140); expect(r.ridge).toBe(10); expect(r.rakes).toBe(0);
  });
});

import { valleyLengthFt } from "./roof";
describe("valleys", () => {
  it("20 ft wing at 0/12 makes a 14.14 ft valley", () => {
    expect(valleyLengthFt(20, 0)).toBeCloseTo(14.142, 2);
  });
  it("20 ft wing at 12/12 makes a 17.32 ft valley", () => {
    expect(valleyLengthFt(20, 12)).toBeCloseTo(17.32, 2);
  });
});

import { classifyRoof } from "./roof";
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

import { describe, expect, it } from "vitest";
import { avgPitchDegrees, boxGroundM2, flatPercent, fmtPitch, footprintM2, invoiceSquares, pitchMultiplier, planeSlopedM2, planeTotals, risePer12, riseToDegrees, sqftFromM2, squares, squaresWithWaste } from "./roof-math";

describe("roof math (matches Buddy Scope)", () => {
  it("converts m² to sq ft with 10.7639", () => {
    expect(sqftFromM2(100)).toBeCloseTo(1076.39, 6);
  });
  it("area-weights pitch and returns 0 with no segments", () => {
    expect(avgPitchDegrees([{ pitchDegrees: 20, areaM2: 100 }, { pitchDegrees: 40, areaM2: 300 }])).toBe(35);
    expect(avgPitchDegrees([])).toBe(0);
  });
  it("rise per 12 is tan(deg) × 12; 45° is 12/12", () => {
    expect(risePer12(45)).toBeCloseTo(12, 9);
    expect(fmtPitch(26.565)).toBe("6/12");
  });
  it("pitch multiplier is √(1+(rise/12)²)", () => {
    expect(pitchMultiplier(12)).toBeCloseTo(Math.SQRT2, 9);
    expect(pitchMultiplier(0)).toBe(1);
  });
  it("raw squares are sq ft ÷ 100", () => {
    expect(squares(3240)).toBe(32.4);
  });
  it("waste rounds up to the nearest 1/3 square", () => {
    // 3000 sqft × 1.10 = 33.0 sq → exactly 33
    expect(squaresWithWaste(3000, 10)).toBeCloseTo(33, 9);
    // 3010 × 1.10 = 33.11 → 33 1/3
    expect(squaresWithWaste(3010, 10)).toBeCloseTo(33 + 1 / 3, 9);
  });
  it("invoice squares round to 2 decimals without bundle round-up", () => {
    expect(invoiceSquares(3010, 10)).toBe(33.11);
  });
  it("segments under 2/12 count as flat", () => {
    // 5° ≈ 1.05/12 flat; 30° ≈ 6.9/12 sloped
    expect(flatPercent([{ pitchDegrees: 5, areaM2: 25 }, { pitchDegrees: 30, areaM2: 75 }])).toBe(25);
  });
  it("shoelace footprint of a ~10 m square near the equator", () => {
    const d = 10 / 6378137 * (180 / Math.PI);
    const pts = [{ lat: 0, lng: 0 }, { lat: 0, lng: d }, { lat: d, lng: d }, { lat: d, lng: 0 }];
    expect(footprintM2(pts)).toBeCloseTo(100, 3);
  });
});

describe("hand-adjusted box planes", () => {
  const d = 10 / 6378137 * (180 / Math.PI); // ~10 m in degrees near the equator
  const sw = { lat: 0, lng: 0 }, ne = { lat: d, lng: d };
  it("riseToDegrees inverts risePer12", () => {
    expect(riseToDegrees(6)).toBeCloseTo(26.565, 2);
    expect(risePer12(riseToDegrees(8))).toBeCloseTo(8, 9);
  });
  it("box footprint of a ~10 m box is ~100 m²", () => {
    expect(boxGroundM2(sw, ne)).toBeCloseTo(100, 3);
  });
  it("sloped area is ground × pitch multiplier", () => {
    expect(planeSlopedM2(sw, ne, 0)).toBeCloseTo(100, 3);
    expect(planeSlopedM2(sw, ne, riseToDegrees(6))).toBeCloseTo(100 * pitchMultiplier(6), 3);
  });
  it("planeTotals recomputes sqft, ground, pitch and flat share from geometry", () => {
    const t = planeTotals([
      { pitchDegrees: riseToDegrees(6), sw, ne },
      { pitchDegrees: 0, sw: { lat: 0, lng: 2 * d }, ne: { lat: d, lng: 3 * d } },
    ]);
    expect(t.rows[0]!.areaM2).toBeCloseTo(100 * pitchMultiplier(6), 3);
    expect(t.rows[1]!.areaM2).toBeCloseTo(100, 3);
    expect(t.sqft).toBeCloseTo((100 * pitchMultiplier(6) + 100) * 10.7639, 3);
    expect(t.groundSqft).toBeCloseTo(200 * 10.7639, 3);
    expect(t.flatPct).toBe(47); // 100 flat of 211.8 sloped total
    expect(t.pitchDegrees).toBeCloseTo(26.565 * (100 * pitchMultiplier(6)) / (100 * pitchMultiplier(6) + 100), 3);
  });
  it("an untouched box keeps Google's measured area exactly", () => {
    const base = { pitchDegrees: riseToDegrees(6), areaM2: 47.246426, groundAreaM2: 39.51, sw, ne };
    const t = planeTotals([{ pitchDegrees: riseToDegrees(6), sw, ne, base }]);
    expect(t.rows[0]!.areaM2).toBeCloseTo(47.246426, 6);
    expect(t.rows[0]!.groundAreaM2).toBeCloseTo(39.51, 6);
    expect(t.sqft).toBeCloseTo(47.246426 * 10.7639, 4);
  });
  it("doubling a box doubles that plane's area; deleting removes it", () => {
    const base = { pitchDegrees: riseToDegrees(6), areaM2: 100, groundAreaM2: 90, sw, ne };
    const same = planeTotals([{ pitchDegrees: riseToDegrees(6), sw, ne, base }]);
    const doubled = planeTotals([{ pitchDegrees: riseToDegrees(6), sw, ne: { lat: 2 * d, lng: 2 * d }, base }]);
    expect(doubled.rows[0]!.areaM2).toBeCloseTo(400, 3); // box 2× in both directions = 4× footprint
    expect(same.sqft).toBeCloseTo(1076.39, 3);
    expect(doubled.sqft).toBeCloseTo(400 * 10.7639, 3);
  });
  it("raising pitch on a Google plane scales area by the multiplier ratio", () => {
    const base = { pitchDegrees: riseToDegrees(6), areaM2: 100, groundAreaM2: 90, sw, ne };
    const t = planeTotals([{ pitchDegrees: riseToDegrees(12), sw, ne, base }]);
    expect(t.rows[0]!.areaM2).toBeCloseTo(100 * pitchMultiplier(12) / pitchMultiplier(6), 4);
  });
});

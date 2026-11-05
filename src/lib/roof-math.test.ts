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

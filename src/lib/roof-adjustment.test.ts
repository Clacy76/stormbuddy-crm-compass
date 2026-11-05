import { describe, expect, it } from "vitest";
import { singleAdjustmentBox } from "./roof-adjustment";
import { planeTotals } from "./roof-math";

const planes = [
  { sw: { lat: 30, lng: -98 }, ne: { lat: 30.0001, lng: -97.9999 }, pitchDegrees: 20, azimuthDegrees: 90, areaM2: 60, groundAreaM2: 50 },
  { sw: { lat: 30.00005, lng: -97.99995 }, ne: { lat: 30.0002, lng: -97.9998 }, pitchDegrees: 40, azimuthDegrees: 180, areaM2: 100.96, groundAreaM2: 85 },
];

describe("simplified roof adjustment", () => {
  it("starts with one box enclosing all roof planes", () => {
    const boxes = singleAdjustmentBox(planes);
    expect(boxes).toHaveLength(1);
    expect(boxes[0]?.sw).toEqual({ lat: 30, lng: -98 });
    expect(boxes[0]?.ne).toEqual({ lat: 30.0002, lng: -97.9998 });
  });
  it("keeps the measured area unchanged before dragging", () => {
    const total = planeTotals(singleAdjustmentBox(planes));
    expect(total.sqft).toBeCloseTo(160.96 * 10.7639, 6);
    expect(total.groundSqft).toBeCloseTo(135 * 10.7639, 6);
  });
  it("allows another box without modifying the original scan", () => {
    const boxes = singleAdjustmentBox(planes);
    const total = planeTotals([...boxes, { pitchDegrees: 20, sw: { lat: 30, lng: -97.9997 }, ne: { lat: 30.0001, lng: -97.9996 } }]);
    expect(total.rows).toHaveLength(2);
    expect(total.sqft).toBeGreaterThan(160.96 * 10.7639);
    expect(planes[0]?.areaM2).toBe(60);
  });
});
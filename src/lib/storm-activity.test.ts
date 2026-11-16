import { describe, expect, it } from "vitest";
import { stormActivity, stormActivityFocus } from "./storm-activity";

describe("Storm tracker radar activity", () => {
  it("detects radar hail when spotter reports are empty", () => {
    const result = stormActivity([], [{ lat: 35.5, lng: -97.5, inches: 0.75 }]);
    expect(result.detected).toBe(true);
    expect(result.spotterReports).toBe(0);
    expect(result.radarCells).toBe(1);
    expect(result.items[0]).toMatchObject({ source: "radar", lat: 35.5, lng: -97.5, magnitude: "75" });
  });
  it("does not signal a storm with no observations", () => {
    expect(stormActivity([], []).detected).toBe(false);
    expect(stormActivity([], [{ lat: 35.5, lng: -97.5, inches: 0 }]).detected).toBe(false);
  });
  it("labels multi-cell radar as an aggregate and fits only the detected bounds", () => {
    const activity = stormActivity([], [{ lat: 35.5, lng: -97.5, inches: 0.75 }, { lat: 35.52, lng: -97.48, inches: 1 }], "2026-11-16T20:00:00Z");
    const focus = stormActivityFocus(activity);
    expect(focus).toMatchObject({ source: "radar", observedAt: "2026-11-16T20:00:00Z" });
    expect(focus?.bounds?.[0][0]).toBeCloseTo(35.495);
    expect(focus?.bounds?.[0][1]).toBeCloseTo(-97.505);
    expect(focus?.bounds?.[1][0]).toBeCloseTo(35.525);
    expect(focus?.bounds?.[1][1]).toBeCloseTo(-97.475);
    expect(focus?.location).toBe("Company-area radar · 2 detected cells");
    expect(focus?.eventId).toContain("mrms-area:2026-11-16T20:00:00Z");
  });
  it("ignores non-finite cells instead of corrupting aggregate bounds", () => {
    const activity = stormActivity([], [{ lat: Number.NaN, lng: -97.5, inches: 1 }, { lat: 35.5, lng: -97.5, inches: 0.5 }]);
    expect(activity.radarCells).toBe(1);
    expect(activity.radarBounds).toEqual([[35.495, -97.505], [35.505, -97.495]]);
  });
});
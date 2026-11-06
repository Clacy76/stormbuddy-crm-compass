import { describe, expect, it } from "vitest";
import { stormActivity } from "./storm-activity";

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
});
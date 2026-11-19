import { describe, expect, it } from "vitest";
import { hailDataState, reportsWithinCompanyArea, stormActivity, stormActivityFocus, stormAffectedAreas, stormAreasOverviewSearch } from "./storm-activity";
import type { StormReport } from "./noaa";

const report = (overrides: Partial<StormReport> = {}): StormReport & { day: string } => ({
  kind: "hail", time: "1845", magnitude: "100", location: "Test City", county: "Test County", state: "VA",
  lat: 39, lng: -77, comments: "Synthetic fixture", observedAt: "2026-11-18T18:45:00Z", day: "today", source: "spotter", ...overrides,
});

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

describe("company hail affected areas", () => {
  it.each([
    [{ loading: true, error: false, stale: false, areaCount: 0 }, "loading"],
    [{ loading: false, error: true, stale: false, areaCount: 0 }, "unavailable"],
    [{ loading: false, error: false, stale: true, areaCount: 0 }, "stale"],
    [{ loading: false, error: true, stale: true, areaCount: 0 }, "stale"],
    [{ loading: false, error: false, stale: false, areaCount: 0 }, "empty"],
    [{ loading: true, error: true, stale: true, areaCount: 2 }, "ready"],
  ] as const)("keeps the hail data state useful for %j", (input, expected) => {
    expect(hailDataState(input)).toBe(expected);
  });

  it("uses the same 250-mile company area for SPC reports and the MRMS feed", () => {
    const near = report({ eventId: "near" });
    const far = report({ eventId: "far", lat: 26.03, lng: -80.19 });
    const simulated = report({ eventId: "sim", source: "simulated", location: "Simulated storm", lat: 35, lng: -97 });
    expect(reportsWithinCompanyArea([near, far, simulated], { lat: 38.9072, lng: -77.0369 }).map((r) => r.eventId)).toEqual(["near", "sim"]);
  });

  it("keeps a ground report as a point and groups only adjacent radar cells into stable selectable areas", () => {
    const activity = stormActivity([report({ eventId: "ground-fixture" })], [
      { lat: 40, lng: -80, inches: 1.1 }, { lat: 40.01, lng: -79.99, inches: 0.75 }, { lat: 42, lng: -76, inches: 0.5 },
    ], "2026-11-18T23:30:00Z");
    const areas = stormAffectedAreas(activity);
    const ground = areas.find((area) => area.cellCount === 0)!;
    const adjacent = areas.find((area) => area.cellCount === 2)!;
    expect(areas).toHaveLength(3);
    expect(ground.label).toBe("Test City, Test County Co., VA");
    expect(ground.report.bounds).toBeUndefined();
    expect(adjacent.label).toBe("Radar area · 2 cells · center 40.005, -79.995");
    expect(adjacent.report.magnitude).toBe("110");
    expect(adjacent.report.bounds?.[0][0]).toBeCloseTo(39.995);
    expect(adjacent.report.bounds?.[0][1]).toBeCloseTo(-80.005);
    expect(adjacent.report.bounds?.[1][0]).toBeCloseTo(40.015);
    expect(adjacent.report.bounds?.[1][1]).toBeCloseTo(-79.985);
    expect(adjacent.report.comments).toContain("not a verified damage footprint");
    expect(stormAffectedAreas(activity).map((area) => area.report.eventId)).toEqual(areas.map((area) => area.report.eventId));
  });

  it("keeps Florida radar geography factual without assigning a legacy filename's Texas label", () => {
    const activity = stormActivity([], [{ lat: 25.97455, lng: -80.21827, inches: 0.5 }], "2026-11-17T12:00:00Z");
    const [area] = stormAffectedAreas(activity);
    expect(area?.label).toBe("Radar cell at 25.97, -80.22");
    expect(area?.report.state).toBe("");
    expect(area?.report.bounds?.[0][0]).toBeCloseTo(25.96955);
    expect(area?.report.bounds?.[0][1]).toBeCloseTo(-80.22327);
    expect(area?.report.bounds?.[1][0]).toBeCloseTo(25.97955);
    expect(area?.report.bounds?.[1][1]).toBeCloseTo(-80.21327);
    expect(area?.label).not.toContain("Texas");
  });

  it("fits all selected points and detection bounds for a mixed overview without inventing a point footprint", () => {
    const activity = stormActivity([report({ eventId: "ground-fixture" })], [{ lat: 40, lng: -80, inches: 1.1 }], "2026-11-18T23:30:00Z");
    const areas = stormAffectedAreas(activity);
    const overview = stormAreasOverviewSearch(areas)!;
    expect(overview).toMatchObject({ source: "mixed", kind: "hail", weather: "hail", day: "today", at: "2026-11-18T23:30:00Z" });
    expect(decodeBounds(overview.bounds!)).toEqual([[39, -80.005], [40.005, -77]]);
    expect(stormAreasOverviewSearch([areas.find((area) => area.cellCount === 0)!])!.bounds).toBeUndefined();
  });
});

function decodeBounds(value: string) {
  const [south, west, north, east] = value.split(",").map(Number);
  return [[south, west], [north, east]];
}

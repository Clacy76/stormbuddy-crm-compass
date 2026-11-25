import { describe, expect, it } from "vitest";
import { stormActivity, stormAffectedAreas, stormAreasOverviewSearch } from "@/lib/storm-activity";
import { sourceTimeLabel, stormQueryMapFocus } from "@/lib/storm-focus";
import { archiveDayLabel } from "@/lib/hail-cells";

// Exact hail_live cells (≥0.5") stored for product 2026-11-25T14:30Z within 250 mi of Philadelphia.
const LIVE = [
  [41.555, -77.235, 0.5], [41.555, -77.225, 0.75], [41.545, -77.245, 0.75], [41.535, -77.265, 0.5],
  [42.785, -74.545, 0.5], [42.785, -74.535, 0.5], [42.785, -74.525, 0.5],
  [42.365, -74.375, 1.25], [42.365, -74.365, 0.8], [42.355, -74.405, 1.65], [42.355, -74.395, 1.05], [42.345, -74.435, 1.3], [42.345, -74.425, 0.8], [42.335, -74.455, 0.6],
  [43.015, -74.425, 0.5], [43.015, -74.415, 0.6],
].map(([lat, lng, inches]) => ({ lat: lat!, lng: lng!, inches: inches! }));
const PHILLY = { lat: 39.9526, lng: -75.1652 };

describe("Nov 25 2026 hail banner accuracy", () => {
  const activity = stormActivity([], LIVE, "2026-11-25T14:30:00Z");
  const areas = stormAffectedAreas(activity, PHILLY);

  it("counts one sparse diagonal MRMS swath as one detection, not four", () => {
    expect(areas).toHaveLength(4);
    expect(areas[0]!.cellCount).toBe(7);
    expect(areas[0]!.report.magnitude).toBe("165");
  });

  it("states distance from the company instead of implying local hail", () => {
    expect(Math.round(Math.min(...areas.map((a) => a.miles!)))).toBe(155);
    const overview = stormAreasOverviewSearch(areas)!;
    expect(overview.title).toBe('4 separate hail detections · up to 1.65" · nearest 155 mi');
    expect(stormQueryMapFocus({ ...overview, lat: overview.lat, lng: overview.lng }, 1).detail).toContain("not one storm");
  });

  it("labels the rolling product time as the end of a 24-hour window", () => {
    const label = sourceTimeLabel("radar", "2026-11-25T14:00:00Z");
    expect(label).toMatch(/^Observation window .*Nov 24, 2026.* – .*Nov 25, 2026.*not the hail time/);
    expect(sourceTimeLabel("spotter", "2026-11-25T14:00:00Z")).toMatch(/^Source time /);
  });

  it("labels a stored archive day with its 12Z-to-12Z window", () => {
    expect(archiveDayLabel("2026-11-12")).toBe("Stored NOAA MRMS hail · 2026-11-12 12:00 UTC – 2026-11-13 12:00 UTC");
    expect(archiveDayLabel("bad")).toBe("Radar hail history unavailable");
  });
});

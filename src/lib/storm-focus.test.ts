import { describe, expect, it } from "vitest";
import { decodeStormFocusBounds, parseStormFocusSearch, stormAlertMapFocus, stormFocusSearch } from "./storm-focus";
import type { StormReport } from "./noaa";

const report: StormReport = {
  kind: "hail", time: "1845", magnitude: "175", location: "Santa Cruz", county: "Santa Cruz", state: "CA",
  lat: 36.9741, lng: -122.0308, comments: "Test fixture", observedAt: "2026-11-15T18:45:00Z", day: "yesterday", source: "spotter",
};

describe("storm event deep links", () => {
  it("preserves a non-Denver report identity, point, source, date and observation time", () => {
    const search = stormFocusSearch(report);
    expect(search).toMatchObject({ lat: 36.9741, lng: -122.0308, zoom: 12, day: "yesterday", source: "spotter", kind: "hail", at: report.observedAt });
    expect(search.event).toContain("spotter:hail:1845:36.97410:-122.03080");
    expect(parseStormFocusSearch(search)).toMatchObject({ lat: report.lat, lng: report.lng, day: "yesterday", event: search.event, at: report.observedAt });
  });

  it("carries exact radar-cell bounds and an absolute day without inventing a swath", () => {
    const radar = { ...report, source: "radar" as const, lat: 35.5, lng: -97.5, day: "2026-11-15", eventId: "mrms:fixture:35.5:-97.5" };
    const search = stormFocusSearch(radar);
    expect(search.bounds).toBe("35.49500,-97.50500,35.50500,-97.49500");
    expect(parseStormFocusSearch(search)).toMatchObject({ day: "2026-11-15", bounds: "35.49500,-97.50500,35.50500,-97.49500" });
    expect(decodeStormFocusBounds(search.bounds)).toEqual([[35.495, -97.505], [35.505, -97.495]]);
  });

  it("rejects invalid coordinates and malformed or reversed bounds", () => {
    expect(parseStormFocusSearch({ lat: 120, lng: -122 })).toEqual({});
    expect(decodeStormFocusBounds("36,-122,35,-121")).toBeUndefined();
    expect(decodeStormFocusBounds("36,not-a-number,37,-121")).toBeUndefined();
  });

  it("clamps zoom and drops unsupported source, kind and timestamp values", () => {
    expect(parseStormFocusSearch({ lat: 36, lng: -122, zoom: 99, source: "invented", kind: "other", at: "not-a-date" })).toEqual({ lat: 36, lng: -122, zoom: 18 });
  });

  it("fits the actual warning geometry rather than its first point or a default city", () => {
    const polygon: [number, number][] = [[37.1, -122.2], [36.8, -122.2], [36.8, -121.7], [37.1, -121.7], [37.1, -122.2]];
    const focus = stormAlertMapFocus({ id: "nws-fixture", event: "Tornado Warning", headline: "Fixture", areaDesc: "Santa Cruz, CA", expires: "2026-11-16T23:00:00Z", polygons: [polygon] }, 42);
    expect(focus).toMatchObject({ lat: 36.95, lng: -121.95, key: 42, eventId: "nws-fixture", source: "nws", bounds: polygon });
    expect(focus?.detail).toContain("official geometry bounds");
    expect(stormAlertMapFocus({ id: "empty", event: "Warning", headline: "", areaDesc: "", expires: "", polygons: [] }, 1)).toBeNull();
  });
});

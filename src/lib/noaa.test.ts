import { describe, expect, it } from "vitest";
import { alertGeometry, formatMagnitude, formatReportDateTime, hailInches, parseSpcCsv, type StormReport } from "./noaa";

const duvalReport: StormReport = {
  kind: "hail", time: "1415", magnitude: "175", location: "1 W Benavides",
  county: "Duval", state: "TX", lat: 27.6, lng: -98.42, comments: "(CRP)",
  observedAt: "2026-11-10T14:15:00.000Z",
};

describe("NOAA report observation time", () => {
  it("shows the actual date and UTC time of the Duval County hail report", () => {
    expect(formatReportDateTime(duvalReport)).toBe("Nov 10, 2026 · 14:15 UTC");
  });

  it("keeps rolling radar windows distinct from dated ground reports", () => {
    expect(formatReportDateTime({ ...duvalReport, observedAt: null, time: "Radar, last 24h" })).toBe("Radar, last 24h");
  });
});

describe("NOAA units and geometry", () => {
  it("converts hundredths of an inch and preserves documented SPC wind mph", () => {
    expect(hailInches("175")).toBe(1.75);
    expect(hailInches("-1")).toBeNull();
    expect(formatMagnitude({ ...duvalReport, kind: "wind", magnitude: "60" })).toBe("60 mph wind");
  });
  it("rejects invalid or blank report coordinates instead of creating a 0,0 report", () => {
    const csv = "Time,Speed,Location,County,State,Lat,Lon,Comments\n1200,60,Bad,Test,TX,99,-98,Invalid\n1200,60,Blank,Test,TX,,,Invalid\n1200,60,Good,Test,TX,27.6,-98.4,Valid";
    expect(parseSpcCsv(csv).map((r) => r.location)).toEqual(["Good"]);
  });
  it("converts GeoJSON lng/lat to map lat/lng and preserves interior holes", () => {
    const parsed = alertGeometry({ type: "Polygon", coordinates: [[[-98, 27], [-97, 27], [-97, 28], [-98, 27]], [[-97.8, 27.2], [-97.7, 27.2], [-97.8, 27.3], [-97.8, 27.2]]] });
    expect(parsed.polygons[0]?.[0]).toEqual([27, -98]);
    expect(parsed.polygonHoles[0]?.[0]?.[0]).toEqual([27.2, -97.8]);
  });
  it("rejects a malformed official ring rather than deleting vertices and changing its shape", () => {
    const valid = [[-98, 27], [-97, 27], [-97, 28], [-98, 27]];
    const malformed = [[-80, 25], [null, 25], [-80, 26], [-80, 25]];
    expect(alertGeometry({ type: "Polygon", coordinates: [malformed] })).toEqual({ polygons: [], polygonHoles: [] });
    const parsed = alertGeometry({ type: "MultiPolygon", coordinates: [[valid], [malformed]] });
    expect(parsed.polygons).toEqual([[[27, -98], [27, -97], [28, -97], [27, -98]]]);
  });
});

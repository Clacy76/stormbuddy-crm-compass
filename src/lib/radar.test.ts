import { describe, expect, it } from "vitest";
import { parseRadarCatalog, radarIsStale, radarLocalLabel, radarTileUrl, radarUtcLabel, RADAR_AUTOPLAY_DEFAULT, RADAR_MAX_NATIVE_ZOOM } from "./radar";

const now = Date.parse("2026-11-14T18:50:00Z");
const catalog = {
  host: "https://tilecache.rainviewer.com",
  radar: {
    past: [
      { time: 1794681000, path: "/v2/radar/older" },
      { time: 1794681600, path: "/v2/radar/newer" },
      { time: 1794681600, path: "/v2/radar/newer" },
    ],
    nowcast: [{ time: 1794682800, path: "/v2/radar/forecast" }],
  },
};

describe("precipitation radar catalog", () => {
  it("caps native requests at the provider's supported zoom 7 and safely overzooms beyond it", () => {
    expect(RADAR_MAX_NATIVE_ZOOM).toBe(7);
  });
  it("starts paused so uncached radar frames do not continuously replace visible tiles", () => {
    expect(RADAR_AUTOPLAY_DEFAULT).toBe(false);
  });
  it("uses de-duplicated past frames only, never nowcast forecasts", () => {
    const parsed = parseRadarCatalog(catalog, now);
    expect(parsed.frames.map((f) => f.path)).toEqual(["/v2/radar/older", "/v2/radar/newer"]);
  });
  it("rejects untrusted hosts and frame paths", () => {
    expect(() => parseRadarCatalog({ ...catalog, host: "https://rainviewer.com.evil.example" }, now)).toThrow("untrusted");
    expect(() => parseRadarCatalog({ host: catalog.host, radar: { past: [{ time: 1794681600, path: "/v2/radar/x/../../private" }] } }, now)).toThrow("no usable");
    expect(() => radarTileUrl(catalog.host, { time: 1, path: "/v2/radar/x/../y" })).toThrow("Invalid");
  });
  it("builds the vivid provider palette without changing the underlying frame", () => {
    expect(radarTileUrl(catalog.host, catalog.radar.past[1]!)).toBe("https://tilecache.rainviewer.com/v2/radar/newer/256/{z}/{x}/{y}/4/1_1.png");
  });
  it("labels exact source time and distinguishes stale from current frames", () => {
    const frame = catalog.radar.past[1]!;
    expect(radarUtcLabel(frame)).toBe("2026-11-14 18:40 UTC");
    expect(radarLocalLabel(frame)).toBe("Nov 14, 6:40 PM UTC");
    expect(radarIsStale(frame, now)).toBe(false);
    expect(radarIsStale(frame, Date.parse("2026-11-14T19:20:00Z"))).toBe(true);
    expect(radarIsStale(undefined, now)).toBe(true);
  });
});

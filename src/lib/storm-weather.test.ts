import { describe, expect, it } from "vitest";
import { focusedReportKinds, parseWeatherFocusMode, reportsForWeatherMode, weatherLayerVisibility, weatherModeForKind, type WeatherLayerChoices } from "./storm-weather";
import type { StormReport } from "./noaa";

const prior: WeatherLayerChoices = { precipitation: false, hailEstimates: false, reports: false, warnings: false };
const report = (kind: StormReport["kind"]): StormReport => ({ kind, time: "1200", magnitude: kind === "hail" ? "100" : "60", location: "Fixture", county: "Fixture", state: "VA", lat: 38, lng: -78, comments: "Synthetic fixture" });

describe("focused weather layers", () => {
  it("hail focus hides precipitation, wind/tornado reports and warnings while retaining hail estimates and points", () => {
    expect(weatherLayerVisibility("hail", prior)).toEqual({ precipitation: false, hailEstimates: true, reports: true, warnings: false });
    expect(reportsForWeatherMode([report("hail"), report("wind"), report("tornado")], "hail").map((item) => item.kind)).toEqual(["hail"]);
    expect(focusedReportKinds("hail")).toEqual({ hail: true, wind: false, tornado: false });
  });

  it("wind focus hides precipitation, hail estimates/reports, tornado reports and warnings", () => {
    expect(weatherLayerVisibility("wind", { ...prior, precipitation: true, hailEstimates: true, reports: true, warnings: true })).toEqual({ precipitation: false, hailEstimates: false, reports: true, warnings: false });
    expect(reportsForWeatherMode([report("hail"), report("wind"), report("tornado")], "wind").map((item) => item.kind)).toEqual(["wind"]);
    expect(focusedReportKinds("wind")).toEqual({ hail: false, wind: true, tornado: false });
  });

  it("Show All Weather returns every prior choice exactly, including disabled layers", () => {
    expect(weatherLayerVisibility("all", prior)).toEqual(prior);
    expect(weatherLayerVisibility("all", { precipitation: true, hailEstimates: false, reports: true, warnings: false })).toEqual({ precipitation: true, hailEstimates: false, reports: true, warnings: false });
    expect(focusedReportKinds("all")).toEqual({ hail: true, wind: true, tornado: true });
  });

  it("parses only explicit supported modes and derives event focus from hail/wind kinds", () => {
    expect(parseWeatherFocusMode("all")).toBe("all");
    expect(parseWeatherFocusMode("hail")).toBe("hail");
    expect(parseWeatherFocusMode("wind")).toBe("wind");
    expect(parseWeatherFocusMode("tornado")).toBeUndefined();
    expect(weatherModeForKind("hail")).toBe("hail");
    expect(weatherModeForKind("wind")).toBe("wind");
    expect(weatherModeForKind("tornado")).toBeUndefined();
  });
});

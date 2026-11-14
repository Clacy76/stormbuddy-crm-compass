import { describe, expect, it } from "vitest";
import { imageryRightsFromFlags } from "./imagery-rights";

describe("imagery rights fail closed", () => {
  it("disables every Google measurement and tracing path by default", () => {
    expect(imageryRightsFromFlags({})).toEqual({ googleSolarMeasurement: false, googleTracing: false, googleAdjustments: false });
  });

  it("does not treat arbitrary values or Solar authorization as satellite tracing authorization", () => {
    expect(imageryRightsFromFlags({ GOOGLE_SOLAR_ENERGY_USE_AUTHORIZED: "yes", GOOGLE_MAPS_TRACING_AUTHORIZED: "true" }).googleTracing).toBe(false);
    expect(imageryRightsFromFlags({ GOOGLE_SOLAR_ENERGY_USE_AUTHORIZED: "verified" })).toEqual({ googleSolarMeasurement: true, googleTracing: false, googleAdjustments: false });
  });

  it("requires a separate explicit tracing verification", () => {
    expect(imageryRightsFromFlags({ GOOGLE_MAPS_TRACING_AUTHORIZED: "verified" })).toEqual({ googleSolarMeasurement: false, googleTracing: true, googleAdjustments: true });
  });
});

import { describe, expect, it } from "vitest";
import { imageryRightsFromFlags } from "./imagery-rights";

describe("imagery rights and measurement availability", () => {
  it("leaves Solar contract review unverified without disabling the separate address-measurement path", () => {
    expect(imageryRightsFromFlags({})).toEqual({ googleSolarUseReviewed: false, googleTracing: false, googleAdjustments: false });
  });

  it("does not treat arbitrary values or Solar review as satellite tracing authorization", () => {
    expect(imageryRightsFromFlags({ GOOGLE_SOLAR_ENERGY_USE_AUTHORIZED: "yes", GOOGLE_MAPS_TRACING_AUTHORIZED: "true" }).googleTracing).toBe(false);
    expect(imageryRightsFromFlags({ GOOGLE_SOLAR_ENERGY_USE_AUTHORIZED: "verified" })).toEqual({ googleSolarUseReviewed: true, googleTracing: false, googleAdjustments: false });
  });

  it("requires a separate explicit tracing verification without changing Solar review status", () => {
    expect(imageryRightsFromFlags({ GOOGLE_MAPS_TRACING_AUTHORIZED: "verified" })).toEqual({ googleSolarUseReviewed: false, googleTracing: true, googleAdjustments: true });
  });
});

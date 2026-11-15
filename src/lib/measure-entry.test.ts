import { describe, expect, it } from "vitest";
import { measurementMarketplaceRoute, measurementSelectorSearch } from "./measure-entry";

describe("measurement entry routes", () => {
  it("sends a real company to the working CRM measurement selector, never sample Buddy Scope orders", () => {
    expect(measurementMarketplaceRoute(false)).toBe("/dashboard/measurements");
  });

  it("keeps the sample ordering page isolated to partner sandboxes", () => {
    expect(measurementMarketplaceRoute(true)).toBe("/dashboard/buddyscope");
  });

  it("carries an optional address into the real lead selector without creating a measurement", () => {
    expect(measurementSelectorSearch("  2428 Windgate Dr  ")).toEqual({ q: "2428 Windgate Dr" });
    expect(measurementSelectorSearch()).toEqual({ q: "" });
  });
});

import { describe, expect, it } from "vitest";
import { jobMeasurementTarget, measurementMarketplaceRoute, measurementSelectorSearch } from "./measure-entry";

describe("measurement entry routes", () => {
  it("sends a real company to the working CRM measurement selector, never sample Buddy Scope orders", () => {
    expect(measurementMarketplaceRoute(false)).toBe("/dashboard/measurements");
  });

  it("keeps the sample ordering page isolated to partner sandboxes", () => {
    expect(measurementMarketplaceRoute(true)).toBe("/dashboard/buddyscope");
  });

  it("opens a job's matching lead measurement workspace or the internal selector", () => {
    const leads = [{ id: "L-1", address: "2428 Windgate Dr, Fort Worth, TX" }];
    expect(jobMeasurementTarget("2428 Windgate Dr, Fort Worth, TX 76123", leads)).toEqual({ kind: "lead", leadId: "L-1" });
    expect(jobMeasurementTarget("100 Other St, Dallas, TX", leads)).toEqual({ kind: "selector", query: "100 Other St, Dallas, TX" });
    expect(jobMeasurementTarget("", [...leads, { id: "L-blank", address: "" }])).toEqual({ kind: "selector", query: "" });
  });

  it("carries an optional address into the real lead selector without creating a measurement", () => {
    expect(measurementSelectorSearch("  2428 Windgate Dr  ")).toEqual({ q: "2428 Windgate Dr" });
    expect(measurementSelectorSearch()).toEqual({ q: "" });
  });
});

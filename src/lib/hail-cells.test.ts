import { describe, expect, it } from "vitest";
import { cellAt, cellBounds, cellLookup, cellRuns, largestHailNear, radarPeriodLabel } from "./hail-cells";
import { tileCells } from "./mrms";

describe("MRMS cell geometry", () => {
  it("places a decoded cell on its exact 0.01° square", () => {
    const [c] = tileCells(27, -99, new Uint8Array([60, 58, 0]));
    const b = cellBounds(c!);
    expect(b[0][0]).toBeCloseTo(27.6, 6); expect(b[1][0]).toBeCloseTo(27.61, 6);
    expect(b[0][1]).toBeCloseTo(-98.42, 6); expect(b[1][1]).toBeCloseTo(-98.41, 6);
  });
  it("merges adjacent same-size cells without covering extra ground", () => {
    const cells = [{ lat: 27.605, lng: -98.425, inches: 1.1 }, { lat: 27.605, lng: -98.415, inches: 1.2 }, { lat: 27.605, lng: -98.395, inches: 1.1 }];
    const runs = cellRuns(cells);
    expect(runs).toHaveLength(2);
    const wide = runs.find((r) => r.bounds[1][1] - r.bounds[0][1] > 0.015)!;
    expect(wide.bounds[0][1]).toBeCloseTo(-98.43, 6); expect(wide.bounds[1][1]).toBeCloseTo(-98.41, 6);
  });
  it("keeps different size bands separate", () => {
    expect(cellRuns([{ lat: 27.605, lng: -98.425, inches: 0.6 }, { lat: 27.605, lng: -98.415, inches: 1.8 }])).toHaveLength(2);
  });
  it("reads size only inside a cell, never across gaps", () => {
    const cells = [{ lat: 27.605, lng: -98.425, inches: 1.75 }, { lat: 27.605, lng: -98.405, inches: 1.75 }];
    expect(cellAt(cells, 27.606, -98.424)).toBe(1.75);
    expect(cellAt(cells, 27.605, -98.415)).toBe(0);
  });
  it("indexes hover reads without scanning or filling gaps", () => {
    const cells = [{ lat: 27.605, lng: -98.425, inches: 1.75 }, { lat: 27.605, lng: -98.405, inches: 1.25 }];
    const lookup = cellLookup(cells);
    expect(lookup(27.606, -98.424)).toBe(1.75);
    expect(lookup(27.605, -98.415)).toBe(0);
  });
  it("returns the actual largest nearby radar cell instead of substituting the property point", () => {
    const hit = largestHailNear([{ lat: 27.605, lng: -98.425, inches: 0.75 }, { lat: 27.615, lng: -98.415, inches: 1.5 }], 27.6, -98.4, 2);
    expect(hit).toMatchObject({ lat: 27.615, lng: -98.415, inches: 1.5 });
    expect(hit?.lat).not.toBe(27.6);
    expect(largestHailNear([{ lat: 30, lng: -98.4, inches: 2 }], 27.6, -98.4, 2)).toBeNull();
  });
  it("labels the observation window and staleness", () => {
    expect(radarPeriodLabel("2026-11-10T17:25:00Z", false)).toBe("Radar hail footprint (NOAA MRMS MESH) · 24 h ending 2026-11-10 17:25 UTC");
    expect(radarPeriodLabel("2026-11-10T12:00:00Z", true)).toContain("OUT OF DATE");
    expect(radarPeriodLabel(null, true)).toBe("Radar hail footprint unavailable");
  });
});

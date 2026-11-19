import { describe, expect, it } from "vitest";
import { archiveUrl, archiveValidAt, fromHex, gribReferenceTime, isExpectedMeshGrid, tileCells, toHex, tilesAround } from "./mrms";

describe("mrms", () => {
  it("loads Oklahoma storm tiles around the viewed Oklahoma location, not Washington HQ", () => {
    const oklahoma = tilesAround(36, -99, 250);
    const washington = tilesAround(38.9072, -77.0369, 250);
    expect(oklahoma).toContainEqual({ lat: 36, lon: -99 });
    expect(washington).not.toContainEqual({ lat: 36, lon: -99 });
  });
  it("uses and validates the next day's 12Z file for a convective day", () => {
    expect(archiveUrl("2025-03-29")).toContain("/20250330/MRMS_MESH_Max_1440min_00.50_20250330-120000");
    expect(archiveValidAt("2025-03-29")).toBe("2025-03-30T12:00:00.000Z");
    expect(() => archiveValidAt("2025-02-30")).toThrow("Invalid MRMS archive day");
  });
  it("accepts only the verified NOAA MESH product and grid", () => {
    const grid = { nx: 7000, ny: 3500, lat1: 54.995, lon1: -129.995, scanMode: 0, productTemplate: 0, category: 3, parameter: 34 };
    expect(isExpectedMeshGrid(grid)).toBe(true);
    expect(isExpectedMeshGrid({ ...grid, category: 1 })).toBe(false);
    expect(isExpectedMeshGrid({ ...grid, nx: 6999 })).toBe(false);
    expect(isExpectedMeshGrid({ ...grid, scanMode: 64 })).toBe(false);
  });
  it("rejects impossible points and bounds tile work at the poles", () => {
    expect(tilesAround(91, -97, 10)).toEqual([]);
    expect(tilesAround(35, -181, 10)).toEqual([]);
    expect(tilesAround(35, -97, Number.POSITIVE_INFINITY)).toEqual([]);
    expect(tilesAround(90, -97, 10).length).toBeLessThan(5000);
  });
  it("round-trips stored hail cells", () => {
    const cells = tileCells(33, -97, fromHex(toHex([9, 26, 30])));
    expect(cells[0]!.inches).toBe(1.5);
    expect(cells[0]!.lat).toBeCloseTo(33.095);
    expect(cells[0]!.lng).toBeCloseTo(-96.735);
  });
  it("reads NOAA's source reference time instead of substituting ingestion time", () => {
    const b = new Uint8Array(35);
    const dv = new DataView(b.buffer);
    dv.setUint32(0, 0x47524942); dv.setUint32(16, 21); b[20] = 1;
    dv.setUint16(28, 2026); b.set([11, 14, 18, 30, 0], 30);
    expect(gribReferenceTime(b)).toBe("2026-11-14T18:30:00.000Z");
    b[30] = 13;
    expect(gribReferenceTime(b)).toBeNull();
  });
});

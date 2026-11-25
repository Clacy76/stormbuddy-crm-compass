import { describe, expect, it } from "vitest";
import { cellsExtent, footprintEdges, tilesForBounds, viewportCells } from "@/lib/hail-cells";

const cell = (lat: number, lng: number, inches = 1) => ({ lat, lng, inches });

describe("hail swath map selection", () => {
  it("keeps the largest cells, not the first rows, when a view exceeds the cap", () => {
    const cells = [cell(40.005, -75.005, 0.5), cell(40.015, -75.005, 0.6), cell(40.025, -75.005, 2)];
    const r = viewportCells(cells, { south: 39, west: -76, north: 41, east: -74 }, 2);
    expect(r.truncated).toBe(true);
    expect(r.cells.map((c) => c.inches)).toEqual([2, 0.6]);
  });
  it("only returns cells touching the viewport", () => {
    const r = viewportCells([cell(40.005, -75.005), cell(42.005, -75.005)], { south: 39.9, west: -75.1, north: 40.1, east: -74.9 }, 10);
    expect(r.cells).toHaveLength(1);
  });
  it("reads the viewport's tiles nearest the centre first and flags clamping", () => {
    const r = tilesForBounds({ south: 39.5, west: -75.8, north: 40.4, east: -74.2 });
    expect(r.tiles).toEqual(expect.arrayContaining([{ lat: 39, lon: -76 }, { lat: 40, lon: -75 }]));
    expect(r.clamped).toBe(false);
    expect(tilesForBounds({ south: 20, west: -120, north: 50, east: -70 }, 36).clamped).toBe(true);
  });
});

describe("exact footprint outline", () => {
  it("outlines a 2×1 block with 4 merged edges and never extends past the cells", () => {
    const cells = [cell(40.005, -75.005), cell(40.005, -74.995)];
    const edges = footprintEdges(cells);
    expect(edges).toHaveLength(4);
    const pts = edges.flat();
    const [[s, w], [n, e]] = cellsExtent(cells)!;
    for (const [lat, lng] of pts) { expect(lat).toBeGreaterThanOrEqual(s - 1e-9); expect(lat).toBeLessThanOrEqual(n + 1e-9); expect(lng).toBeGreaterThanOrEqual(w - 1e-9); expect(lng).toBeLessThanOrEqual(e + 1e-9); }
  });
  it("keeps a gap between non-adjacent cells (no gap filling)", () => {
    expect(footprintEdges([cell(40.005, -75.005), cell(40.005, -74.985)])).toHaveLength(8);
  });
});

describe("framing a selected date", () => {
  it("frames the biggest swath, not a distant single cell", async () => {
    const { mainSwathExtent } = await import("@/lib/hail-cells");
    const swath = Array.from({ length: 20 }, (_, i) => cell(39.955, -75.205 + i * 0.01));
    const ext = mainSwathExtent([...swath, cell(46.005, -71.005)])!;
    expect(ext[1][0]).toBeLessThan(40);
    expect(ext[0][1]).toBeCloseTo(-75.21, 5);
  });
});

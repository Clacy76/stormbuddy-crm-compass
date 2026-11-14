import { describe, expect, it } from "vitest";
import { riseToDegrees } from "./roof-math";
import type { TraceFacet } from "./roof-trace";
import { classifyTracedEdges, edgeSignedRiseM, traceEdgeInputError, tracedEdgeTotals, type TraceEdgeKindInput } from "./roof-edges";

const square: TraceFacet = {
  path: [
    { lat: 33, lng: -96 },
    { lat: 33, lng: -95.9999 },
    { lat: 33.0001, lng: -95.9999 },
    { lat: 33.0001, lng: -96 },
  ],
  pitchDegrees: riseToDegrees(6),
  uphillAzimuthDegrees: 0,
  source: "hand-traced",
};
const northNeighbor: TraceFacet = {
  ...square,
  path: [
    { lat: 33.0001, lng: -96 },
    { lat: 33.0001, lng: -95.9999 },
    { lat: 33.0002, lng: -95.9999 },
    { lat: 33.0002, lng: -96 },
  ],
  uphillAzimuthDegrees: 180,
};
const kindsFor = (edges: ReturnType<typeof classifyTracedEdges>, sharedKind: TraceEdgeKindInput, outerKind: TraceEdgeKindInput = "eave") => Object.fromEntries(edges.map((edge) => [edge.id, edge.shared ? sharedKind : outerKind]));
const withoutDirection = (): TraceFacet => { const facet = { ...square }; delete facet.uphillAzimuthDegrees; return facet; };

describe("classified traced roof edges", () => {
  it("deduplicates a shared boundary and computes matching 3D plane length once", () => {
    const lower = { ...square, uphillAzimuthDegrees: 90 }, upper = { ...northNeighbor, uphillAzimuthDegrees: 90 };
    const initial = classifyTracedEdges([lower, upper]);
    expect(initial.filter((edge) => edge.shared)).toHaveLength(1);
    const kinds = kindsFor(initial, "hip");
    const edges = classifyTracedEdges([lower, upper], kinds);
    const shared = edges.find((edge) => edge.shared)!;
    expect(shared.status).toBe("ready");
    expect(shared.lengthMethod).toBe("3d-plane");
    expect(shared.lengthFt!).toBeGreaterThan(shared.groundLengthFt);
    expect(tracedEdgeTotals(edges).byKind.hip).toBeCloseTo(shared.lengthFt!, 8);
  });

  it("rejects adjoining planes that disagree on endpoint elevation", () => {
    const lower = { ...square, uphillAzimuthDegrees: 90 }, mismatch = { ...northNeighbor, uphillAzimuthDegrees: 270 };
    const initial = classifyTracedEdges([lower, mismatch]);
    const edges = classifyTracedEdges([lower, mismatch], kindsFor(initial, "valley"));
    expect(edges.find((edge) => edge.shared)?.status).toBe("plane_mismatch");
    expect(edges.find((edge) => edge.shared)?.lengthFt).toBeNull();
  });

  it("requires uphill direction for rakes, hips and valleys", () => {
    const noDirection = withoutDirection();
    const initial = classifyTracedEdges([noDirection]);
    const first = initial[0]!;
    const [edge] = classifyTracedEdges([noDirection], { [first.id]: "rake" });
    expect(edge?.status).toBe("needs_direction");
    expect(edge?.lengthFt).toBeNull();
  });

  it("uses ground length for a user-classified level eave and labels the assumption", () => {
    const noDirection = withoutDirection();
    const initial = classifyTracedEdges([noDirection]);
    const first = initial[0]!;
    const [edge] = classifyTracedEdges([noDirection], { [first.id]: "eave" });
    expect(edge?.status).toBe("ready");
    expect(edge?.lengthMethod).toBe("level-classification");
    expect(edge?.lengthFt).toBe(edge?.groundLengthFt);
  });

  it("uses signed uphill projection instead of applying a full pitch multiplier to every edge", () => {
    const a = square.path[0]!, east = square.path[1]!, north = square.path[3]!;
    expect(edgeSignedRiseM(a, east, square, { lat: 33, lng: -96 })).toBeCloseTo(0, 8);
    expect(edgeSignedRiseM(a, north, square, { lat: 33, lng: -96 })!).toBeGreaterThan(0);
  });

  it("keeps excluded facets and their edges out of totals", () => {
    expect(classifyTracedEdges([{ ...square, included: false }])).toEqual([]);
  });

  it("does not call an incomplete review a complete measured edge set", () => {
    const edges = classifyTracedEdges([square]);
    const totals = tracedEdgeTotals(edges);
    expect(totals.complete).toBe(false);
    expect(totals.unclassified).toBe(4);
    expect(totals.byKind).toEqual({});
  });

  it("rejects nonfinite and negative pitch directions", () => {
    expect(traceEdgeInputError([{ ...square, uphillAzimuthDegrees: Number.NaN }], {})).toMatch(/direction/);
    expect(traceEdgeInputError([{ ...square, uphillAzimuthDegrees: -1 }], {})).toMatch(/direction/);
    expect(traceEdgeInputError([{ ...square, uphillAzimuthDegrees: 360 }], {})).toMatch(/direction/);
    expect(traceEdgeInputError([square], { bad: "invented" as never })).toMatch(/classification/);
  });

  it("handles shared endpoints within the snapping tolerance without double counting", () => {
    const shifted = { ...northNeighbor, path: northNeighbor.path.map((p, i) => i < 2 ? { ...p, lat: p.lat + 0.000001 } : p) };
    const initial = classifyTracedEdges([square, shifted]);
    expect(initial.some((edge) => edge.shared)).toBe(true);
  });

  it("preserves edge and total values through the saved JSON/export round trip", () => {
    const initial = classifyTracedEdges([square]);
    const edges = classifyTracedEdges([square], kindsFor(initial, "eave"));
    const restored = JSON.parse(JSON.stringify(edges)) as typeof edges;
    const totals = tracedEdgeTotals(restored);
    expect(restored).toEqual(edges);
    expect(totals.byKind.eave).toBeCloseTo(tracedEdgeTotals(edges).byKind.eave!, 10);
    expect(Number.isFinite(totals.byKind.eave)).toBe(true);
  });
});

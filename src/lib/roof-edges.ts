import { risePer12, type LatLng } from "./roof-math";
import type { TraceFacet } from "./roof-trace";

const EARTH_RADIUS_M = 6378137;
const SHARED_ENDPOINT_TOLERANCE_M = 0.25;
const SHARED_RISE_TOLERANCE_M = 0.05;
const FEET_PER_M = 3.280839895;

export const TRACE_EDGE_KINDS = ["ridge", "hip", "valley", "eave", "rake"] as const;
export type TraceEdgeKind = (typeof TRACE_EDGE_KINDS)[number];
export type TraceEdgeKindInput = TraceEdgeKind | "unclassified";
export type TraceEdgeStatus = "unclassified" | "ready" | "needs_direction" | "plane_mismatch";

export interface TracedEdge {
  id: string;
  kind: TraceEdgeKindInput;
  a: LatLng;
  b: LatLng;
  facetIndexes: number[];
  shared: boolean;
  groundLengthM: number;
  groundLengthFt: number;
  signedRiseM: number | null;
  lengthM: number | null;
  lengthFt: number | null;
  lengthMethod: "3d-plane" | "level-classification" | null;
  status: TraceEdgeStatus;
  issue: string | null;
}

export interface TraceEdgeTotals {
  complete: boolean;
  byKind: Partial<Record<TraceEdgeKind, number>>;
  unclassified: number;
  needsReview: number;
  sharedEdges: number;
  basis: "classified_traced_geometry";
}

interface EdgeCandidate {
  a: LatLng;
  b: LatLng;
  facetIndex: number;
}

interface Point { x: number; y: number }

function originFor(facets: TraceFacet[]): LatLng {
  const points = facets.filter((f) => f.source === "hand-traced" && f.included !== false).flatMap((f) => f.path);
  if (!points.length) return { lat: 0, lng: 0 };
  return {
    lat: points.reduce((n, p) => n + p.lat, 0) / points.length,
    lng: points.reduce((n, p) => n + p.lng, 0) / points.length,
  };
}

function project(point: LatLng, origin: LatLng): Point {
  return {
    x: ((point.lng - origin.lng) * Math.PI / 180) * EARTH_RADIUS_M * Math.cos(origin.lat * Math.PI / 180),
    y: ((point.lat - origin.lat) * Math.PI / 180) * EARTH_RADIUS_M,
  };
}

function distance(a: LatLng, b: LatLng, origin: LatLng): number {
  const pa = project(a, origin), pb = project(b, origin);
  return Math.hypot(pb.x - pa.x, pb.y - pa.y);
}

function sameEdge(a: EdgeCandidate, b: EdgeCandidate, origin: LatLng): boolean {
  const direct = distance(a.a, b.a, origin) <= SHARED_ENDPOINT_TOLERANCE_M && distance(a.b, b.b, origin) <= SHARED_ENDPOINT_TOLERANCE_M;
  const reverse = distance(a.a, b.b, origin) <= SHARED_ENDPOINT_TOLERANCE_M && distance(a.b, b.a, origin) <= SHARED_ENDPOINT_TOLERANCE_M;
  return direct || reverse;
}

function canonicalId(a: LatLng, b: LatLng): string {
  const point = (p: LatLng) => `${p.lat.toFixed(8)},${p.lng.toFixed(8)}`;
  return [point(a), point(b)].sort().join("|");
}

/** Signed elevation change from a to b on a facet plane. Azimuth is explicitly uphill, clockwise from north. */
export function edgeSignedRiseM(a: LatLng, b: LatLng, facet: TraceFacet, origin: LatLng): number | null {
  if (facet.uphillAzimuthDegrees === undefined || !Number.isFinite(facet.uphillAzimuthDegrees)) return null;
  const pa = project(a, origin), pb = project(b, origin);
  const az = facet.uphillAzimuthDegrees * Math.PI / 180;
  const uphillRun = (pb.x - pa.x) * Math.sin(az) + (pb.y - pa.y) * Math.cos(az);
  const rise = uphillRun * (risePer12(facet.pitchDegrees) / 12);
  return Number.isFinite(rise) ? rise : null;
}

/**
 * Builds one edge per shared physical boundary. Lengths are recomputed from
 * latitude/longitude and facet planes; client-supplied lengths are never used.
 */
export function classifyTracedEdges(facets: TraceFacet[], kinds: Record<string, TraceEdgeKindInput> = {}): TracedEdge[] {
  const origin = originFor(facets);
  const candidates: EdgeCandidate[] = [];
  facets.forEach((facet, facetIndex) => {
    if (facet.source !== "hand-traced" || facet.included === false) return;
    facet.path.forEach((a, i) => candidates.push({ a, b: facet.path[(i + 1) % facet.path.length]!, facetIndex }));
  });

  const groups: { representative: EdgeCandidate; members: EdgeCandidate[] }[] = [];
  for (const candidate of candidates) {
    const existing = groups.find((group) => sameEdge(group.representative, candidate, origin));
    if (existing) existing.members.push(candidate);
    else groups.push({ representative: candidate, members: [candidate] });
  }

  return groups.map(({ representative, members }, index) => {
    const { a, b } = representative;
    const groundLengthM = distance(a, b, origin);
    const facetIndexes = [...new Set(members.map((m) => m.facetIndex))].sort((x, y) => x - y);
    const id = canonicalId(a, b) || `edge-${index + 1}`;
    const requested = kinds[id] ?? "unclassified";
    const kind: TraceEdgeKindInput = TRACE_EDGE_KINDS.includes(requested as TraceEdgeKind) ? requested : "unclassified";
    const base = {
      id, kind, a, b, facetIndexes, shared: facetIndexes.length > 1,
      groundLengthM, groundLengthFt: groundLengthM * FEET_PER_M,
    };

    if (!Number.isFinite(groundLengthM) || groundLengthM <= 0.01) {
      return { ...base, signedRiseM: null, lengthM: null, lengthFt: null, lengthMethod: null, status: "plane_mismatch" as const, issue: "Edge has no usable ground length" };
    }
    if (kind === "unclassified") {
      return { ...base, signedRiseM: null, lengthM: null, lengthFt: null, lengthMethod: null, status: "unclassified" as const, issue: "Choose an edge type" };
    }

    const adjacent = facetIndexes.map((i) => facets[i]!).filter(Boolean);
    const rises = adjacent.map((facet) => edgeSignedRiseM(a, b, facet, origin));
    const needsDirection = (kind === "hip" || kind === "valley" || kind === "rake") && rises.some((rise) => rise === null);
    if (needsDirection) {
      return { ...base, signedRiseM: null, lengthM: null, lengthFt: null, lengthMethod: null, status: "needs_direction" as const, issue: "Enter uphill direction for every adjoining sloped facet" };
    }

    if (rises.every((rise): rise is number => rise !== null && Number.isFinite(rise))) {
      const first = rises[0]!;
      const mismatch = rises.some((rise) => Math.abs(rise - first) > SHARED_RISE_TOLERANCE_M);
      if (mismatch) {
        return { ...base, signedRiseM: null, lengthM: null, lengthFt: null, lengthMethod: null, status: "plane_mismatch" as const, issue: "Adjoining facet planes disagree on this edge's endpoint elevations" };
      }
      const lengthM = Math.hypot(groundLengthM, first);
      return { ...base, signedRiseM: first, lengthM, lengthFt: lengthM * FEET_PER_M, lengthMethod: "3d-plane" as const, status: "ready" as const, issue: null };
    }

    if (kind === "eave" || kind === "ridge") {
      return { ...base, signedRiseM: 0, lengthM: groundLengthM, lengthFt: groundLengthM * FEET_PER_M, lengthMethod: "level-classification" as const, status: "ready" as const, issue: "Level eave/ridge classification; verify on site" };
    }
    return { ...base, signedRiseM: null, lengthM: null, lengthFt: null, lengthMethod: null, status: "needs_direction" as const, issue: "3D length needs facet pitch direction" };
  });
}

export function tracedEdgeTotals(edges: TracedEdge[]): TraceEdgeTotals {
  const byKind: TraceEdgeTotals["byKind"] = {};
  for (const edge of edges) {
    if (edge.status !== "ready" || edge.kind === "unclassified" || edge.lengthFt === null) continue;
    byKind[edge.kind] = (byKind[edge.kind] ?? 0) + edge.lengthFt;
  }
  return {
    complete: edges.length > 0 && edges.every((edge) => edge.status === "ready" && edge.kind !== "unclassified"),
    byKind,
    unclassified: edges.filter((edge) => edge.status === "unclassified").length,
    needsReview: edges.filter((edge) => edge.status === "needs_direction" || edge.status === "plane_mismatch").length,
    sharedEdges: edges.filter((edge) => edge.shared).length,
    basis: "classified_traced_geometry",
  };
}

/** Rejects malformed or non-finite classification input before geometry is calculated. */
export function traceEdgeInputError(facets: TraceFacet[], kinds: Record<string, TraceEdgeKindInput>): string | null {
  if (!kinds || typeof kinds !== "object" || Array.isArray(kinds)) return "Edge classifications are invalid";
  const entries = Object.entries(kinds);
  if (entries.length > 2400) return "Too many edge classifications";
  for (const [id, kind] of entries) {
    if (!id || id.length > 100 || (kind !== "unclassified" && !TRACE_EDGE_KINDS.includes(kind as TraceEdgeKind))) return "Unknown edge classification";
  }
  for (const facet of facets) {
    if (facet.uphillAzimuthDegrees !== undefined && (!Number.isFinite(facet.uphillAzimuthDegrees) || facet.uphillAzimuthDegrees < 0 || facet.uphillAzimuthDegrees >= 360)) return "Uphill direction must be between 0 and 359 degrees";
  }
  return null;
}

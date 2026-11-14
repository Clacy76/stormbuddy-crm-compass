import { describe, expect, it } from "vitest";
import { pitchMultiplier, riseToDegrees, sqftFromM2 } from "./roof-math";
import { compareToBenchmark, facetSlopeM2, pathBounds, polygonGroundM2, seedFacetsFromSegments, traceFacetError, traceTotals, type TraceFacet } from "./roof-trace";

// ~10 m x 10 m square at lat 33 (0.00009 deg lat, lng adjusted for cos(33°)).
const tenMeterSquare = [
  { lat: 33, lng: -96 },
  { lat: 33, lng: -96 + 0.00009 / Math.cos((33 * Math.PI) / 180) },
  { lat: 33.00009, lng: -96 + 0.00009 / Math.cos((33 * Math.PI) / 180) },
  { lat: 33.00009, lng: -96 },
];

describe("polygonGroundM2", () => {
  it("computes georeferenced area within 1% of the true ground area", () => {
    const m2 = polygonGroundM2(tenMeterSquare);
    expect(m2).toBeGreaterThan(99);
    expect(m2).toBeLessThan(101);
  });

  it("is zoom/resize invariant: area depends only on lat/lng vertices", () => {
    // Same polygon measured "at any zoom" — the function has no view parameters,
    // so repeated calls and re-ordered starting vertices must give identical area.
    const a = polygonGroundM2(tenMeterSquare);
    const b = polygonGroundM2(tenMeterSquare);
    const rotatedStart = [...tenMeterSquare.slice(1), tenMeterSquare[0]!];
    expect(a).toBe(b);
    expect(polygonGroundM2(rotatedStart)).toBeCloseTo(a, 6);
  });
});

describe("facetSlopeM2 — pitch applied exactly once", () => {
  it("slope area = ground area × pitch multiplier, never multiplier²", () => {
    const pitch = riseToDegrees(8); // 8/12
    const ground = polygonGroundM2(tenMeterSquare);
    const slope = facetSlopeM2(tenMeterSquare, pitch);
    expect(slope).toBeCloseTo(ground * pitchMultiplier(8), 6);
    expect(slope).not.toBeCloseTo(ground * pitchMultiplier(8) ** 2, 1);
  });

  it("0/12 pitch leaves slope area equal to ground area", () => {
    expect(facetSlopeM2(tenMeterSquare, 0)).toBeCloseTo(polygonGroundM2(tenMeterSquare), 9);
  });
});

describe("seedFacetsFromSegments", () => {
  const segments = [
    { pitchDegrees: riseToDegrees(8), areaM2: 120, groundAreaM2: 120 / pitchMultiplier(8), sw: { lat: 33, lng: -96 }, ne: { lat: 33.00012, lng: -95.99987 } },
    { pitchDegrees: riseToDegrees(6), areaM2: 80, groundAreaM2: 80 / pitchMultiplier(6), sw: { lat: 33.0001, lng: -96.0001 }, ne: { lat: 33.0002, lng: -95.99995 } },
  ];

  it("seeded facets reproduce the scan total within 0.5% (geometry-derived from the start)", () => {
    const facets = seedFacetsFromSegments(segments);
    expect(facets).toHaveLength(2);
    const t = traceTotals(facets, true);
    const scanSqft = sqftFromM2(200);
    expect(Math.abs(t.sqft / scanSqft - 1)).toBeLessThan(0.005);
  });

  it("keeps each facet's pitch and marks them google-seeded", () => {
    const facets = seedFacetsFromSegments(segments);
    expect(facets[0]!.source).toBe("google-seeded");
    expect(facets[0]!.pitchDegrees).toBeCloseTo(riseToDegrees(8), 6);
  });

  it("falls back to area/pitch when ground area is missing", () => {
    const [f] = seedFacetsFromSegments([{ ...segments[0]!, groundAreaM2: 0 }]);
    const t = traceTotals([f!], true);
    expect(Math.abs(t.sqft / sqftFromM2(120) - 1)).toBeLessThan(0.005);
  });
});

describe("traceTotals", () => {
  it("sums slope areas, weights pitch by area, counts flat facets", () => {
    const facets: TraceFacet[] = [
      { path: tenMeterSquare, pitchDegrees: riseToDegrees(8), source: "hand-traced" },
      { path: tenMeterSquare.map((p) => ({ lat: p.lat + 0.001, lng: p.lng })), pitchDegrees: 0, source: "hand-traced" },
    ];
    const t = traceTotals(facets);
    const ground = polygonGroundM2(tenMeterSquare);
    expect(t.sqft).toBeCloseTo(sqftFromM2(ground * pitchMultiplier(8) + ground), 4);
    // Flat share is weighted by slope area: ground / (ground×1.2017 + ground) ≈ 45%.
    expect(t.flatPct).toBe(45);
    expect(t.pitchDegrees).toBeGreaterThan(0);
  });
});

describe("traceFacetError", () => {
  const good: TraceFacet = { path: tenMeterSquare, pitchDegrees: 30, source: "hand-traced" };
  it("accepts a valid facet", () => expect(traceFacetError([good])).toBeNull());
  it("rejects fewer than 3 corners", () => expect(traceFacetError([{ ...good, path: tenMeterSquare.slice(0, 2) }])).toMatch(/3 to 40/));
  it("rejects out-of-map coordinates", () => expect(traceFacetError([{ ...good, path: [...tenMeterSquare.slice(0, 2), { lat: 90, lng: 0 }] }])).toMatch(/outside the map/));
  it("rejects pitch over 20/12", () => expect(traceFacetError([{ ...good, pitchDegrees: 61 }])).toMatch(/Pitch/));
  it("rejects unknown provenance", () => expect(traceFacetError([{ ...good, source: "guessed" as never }])).toMatch(/source/));
  it("rejects empty facet list", () => expect(traceFacetError([])).toMatch(/1 and 60/));
  it("approximate seeds are never counted or accepted as a correction", () => {
    const guides = seedFacetsFromSegments([{ pitchDegrees: 30, areaM2: 120, groundAreaM2: 100, sw: tenMeterSquare[0] ?? { lat: 33, lng: -96 }, ne: tenMeterSquare[2] ?? { lat: 33.00009, lng: -95.9999 } }]);
    expect(traceTotals(guides).sqft).toBe(0);
    expect(traceFacetError(guides)).toMatch(/approximate guides/);
  });
  it("rejects identical or partially overlapping included structures", () => {
    expect(traceFacetError([good, { ...good, structure: "Guest house" }])).toMatch(/overlap/);
    expect(traceFacetError([good, { ...good, path: good.path.map((p) => ({ lat: p.lat + 0.00003, lng: p.lng })) }])).toMatch(/overlap/);
  });
  it("shared facet edges do not count as overlapping roof area", () => {
    const second = good.path.map((p) => ({ ...p, lat: p.lat + 0.00009 }));
    expect(traceFacetError([good, { ...good, path: second }])).toBeNull();
  });
  it("excluded secondary structure does not add to combined area", () => {
    expect(traceTotals([good, { ...good, included: false, structure: "Shed" }]).sqft).toBeCloseTo(traceTotals([good]).sqft, 8);
    expect(traceFacetError([good, { ...good, included: false }])).toBeNull();
  });
  it("reopening a saved trace keeps its path, building and inclusion", () => {
    const t = traceTotals([{ ...good, structure: "Shed", included: false }]);
    const restored = seedFacetsFromSegments(t.rows);
    expect(restored[0]?.path).toEqual(good.path);
    expect(restored[0]?.structure).toBe("Shed");
    expect(restored[0]?.included).toBe(false);
  });
  it("rejects self-crossing outlines", () => {
    const p = tenMeterSquare;
    const path = [p[0], p[2], p[1], p[3]].filter((x): x is {lat:number;lng:number} => !!x);
    expect(traceFacetError([{ ...good, path }])).not.toBeNull();
  });
  it("rejects negative and nonfinite pitch instead of producing nonfinite totals", () => {
    expect(traceFacetError([{ ...good, pitchDegrees: -1 }])).toMatch(/Pitch/);
    expect(traceFacetError([{ ...good, pitchDegrees: Number.NaN }])).toMatch(/Pitch/);
    expect(traceFacetError([{ ...good, pitchDegrees: Number.POSITIVE_INFINITY }])).toMatch(/Pitch/);
  });
  it("accepts exactly 20/12 and rejects more than the UI maximum", () => {
    expect(traceFacetError([{ ...good, pitchDegrees: riseToDegrees(20) }])).toBeNull();
    expect(traceFacetError([{ ...good, pitchDegrees: riseToDegrees(20) + 0.01 }])).toMatch(/Pitch/);
  });
  it("rejects oversized submissions instead of truncating geometry", () => {
    expect(traceFacetError(Array.from({ length: 61 }, () => ({ ...good })))).toMatch(/1 and 60/);
    const path = Array.from({ length: 41 }, (_, i) => ({ lat: 33 + (i % 7) * 0.00002, lng: -96 + Math.floor(i / 7) * 0.00002 }));
    expect(traceFacetError([{ ...good, path }])).toMatch(/3 to 40/);
  });
  it("restores per-facet uphill direction for save/reopen", () => {
    const restored = seedFacetsFromSegments(traceTotals([{ ...good, uphillAzimuthDegrees: 135 }]).rows);
    expect(restored[0]?.uphillAzimuthDegrees).toBe(135);
  });
});

describe("pathBounds", () => {
  it("returns the sw/ne envelope of a polygon", () => {
    const b = pathBounds(tenMeterSquare);
    expect(b.sw.lat).toBe(33);
    expect(b.ne.lat).toBeCloseTo(33.00009, 8);
    expect(b.sw.lng).toBe(-96);
  });
});

describe("compareToBenchmark", () => {
  it("reports signed and absolute error percent", () => {
    const c = compareToBenchmark(3282, 3562);
    expect(c.signedPct).toBeCloseTo(-7.86, 1);
    expect(c.absPct).toBeCloseTo(7.86, 1);
  });
});

// GAF QuickMeasure benchmark vs raw Google Solar scan, recorded 2026-11-06.
// Reference data for the accuracy diagnosis — never used in app calculations.
describe("GAF benchmark diagnosis (recorded reference)", () => {
  const rows = [
    { address: "2428 Windgate Dr, Frisco", gaf: 3440, raw: 3325, err: -3.4 },
    { address: "1715 Anchorage Dr, Princeton", gaf: 3562, raw: 3282, err: -7.9 },
    { address: "3002 Meadowbend Cir, Richmond", gaf: 5987, raw: 5243, err: -12.4 },
    { address: "10339 Jennifer Cir, Forney", gaf: 4297, raw: 3052, err: -29.0 },
  ];
  it("every raw scan undercounts vs GAF without proving the cause", () => {
    for (const r of rows) {
      const c = compareToBenchmark(r.raw, r.gaf);
      expect(c.signedPct).toBeLessThan(0);
      expect(c.signedPct).toBeCloseTo(r.err, 0);
    }
  });
});

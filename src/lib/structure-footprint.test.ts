import { describe, it, expect } from "vitest";
import { structureFootprints } from "./structure-footprint";

// ~10 m square split into two facets sharing an edge.
const lat = 35, lng = -97, dLat = 10 / 111320, dLng = 10 / (111320 * Math.cos((lat * Math.PI) / 180));
const left = [{ lat, lng }, { lat: lat + dLat, lng }, { lat: lat + dLat, lng: lng + dLng / 2 }, { lat, lng: lng + dLng / 2 }];
const right = [{ lat, lng: lng + dLng / 2 }, { lat: lat + dLat, lng: lng + dLng / 2 }, { lat: lat + dLat, lng: lng + dLng }, { lat, lng: lng + dLng }];

describe("structureFootprints", () => {
  it("shared facet edges are not counted as wall length", () => {
    const [s] = structureFootprints([{ path: left, pitchDegrees: 26.565, areaM2: 55, groundAreaM2: 50 }, { path: right, pitchDegrees: 26.565, areaM2: 55, groundAreaM2: 50 }], null, null);
    expect(s!.perimeterFt).toBeCloseTo(40 / 0.3048, 0);
    expect(s!.groundSqft).toBeCloseTo(100 * 10.7639, -1);
    expect(s!.basis).toBe("traced");
  });
  it("keeps detached structures separate", () => {
    const r = structureFootprints([{ path: left, structure: "Main house", pitchDegrees: 20, areaM2: 1, groundAreaM2: 1 }, { path: right, structure: "Detached garage", pitchDegrees: 20, areaM2: 1, groundAreaM2: 1 }], null, null);
    expect(r.map((x) => x.structure)).toEqual(["Main house", "Detached garage"]);
  });
  it("returns nothing when there is no footprint data", () => {
    expect(structureFootprints([], null, null)).toEqual([]);
  });
  it("untraced report is marked estimated", () => {
    expect(structureFootprints([], 1500, 26.565)[0]!.basis).toBe("estimated");
  });
});

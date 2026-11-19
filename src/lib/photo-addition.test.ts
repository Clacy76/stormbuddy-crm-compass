import { describe, expect, it } from "vitest";
import { buildAddition, removeAddition, updateAddition, MAX_POST_SPACING } from "./photo-addition";
import { normalizePlanDocument, summarizePlan, type PlanDocument } from "./concept-plan";

// Fictional 40 x 30 house, front = bottom edge.
const house: PlanDocument = normalizePlanDocument({ nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 40, y: 0 }, { id: "c", x: 40, y: 30 }, { id: "d", x: 0, y: 30 }], walls: [{ id: "w1", a: "a", b: "b", kind: "existing" }, { id: "w2", a: "b", b: "c", kind: "existing" }, { id: "w3", a: "c", b: "d", kind: "existing" }, { id: "w4", a: "d", b: "a", kind: "existing" }], openings: [], underlay: null, gridInches: 3, orthogonalSnap: true, front: "bottom" });
const ok = <T,>(r: T | { error: string }) => { if (r && typeof r === "object" && "error" in r) throw new Error(r.error); return r as T; };

describe("photo-to-concept additions", () => {
  it("12x16 pergola is open: posts only, no walls, no closed area", () => {
    const r = ok(buildAddition(house, { type: "pergola", attachment: "detached", side: "back", widthFt: 12, depthFt: 16, gapFt: 6 }, "P1"));
    const a = r.document.additions![0]!;
    expect(a.footprint).toEqual({ x: 14, y: 36, w: 12, h: 16 });
    expect(r.document.walls).toHaveLength(4);
    expect(a.posts.length).toBe(8); // 12 ft and 16 ft spans → 2 bays each; 3x3 perimeter, open centre
    const xs = [...new Set(a.posts.map((p) => p.x))].sort((m, n) => m - n);
    for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeLessThanOrEqual(MAX_POST_SPACING);
    expect(summarizePlan(r.document).addedAreaSqft).toBe(0);
  });
  it("10x12 shed is detached with 4 walls, a door, and 120 sq ft closed area", () => {
    const r = ok(buildAddition(house, { type: "shed", attachment: "detached", side: "back", widthFt: 10, depthFt: 12, gapFt: 10 }, "S1"));
    const a = r.document.additions![0]!;
    expect(a.footprint.y).toBe(40); // 30 ft house back + 10 ft gap — not touching
    expect(a.wallIds).toHaveLength(4);
    expect(r.document.openings.filter((o) => a.openingIds.includes(o.id)).map((o) => o.kind)).toEqual(["door"]);
    expect(summarizePlan(r.document).addedAreaSqft).toBeCloseTo(120, 2);
    expect(buildAddition(house, { type: "shed", attachment: "attached", side: "back", widthFt: 10, depthFt: 12 })).toHaveProperty("error");
  });
  it("attached garage gets an editable garage door and survives save/reload", () => {
    const r = ok(buildAddition(house, { type: "garage", attachment: "attached", side: "left", widthFt: 24, depthFt: 22 }, "G1"));
    const reloaded = normalizePlanDocument(JSON.parse(JSON.stringify(r.document)));
    expect(reloaded.additions).toEqual(r.document.additions);
    expect(reloaded.openings.find((o) => o.kind === "garage")?.lengthFt).toBe(16);
    expect(reloaded.additions![0]!.dimensionSource).toBe("user_confirmed");
  });
  it("rejects overlap, missing front, and attached without a house", () => {
    const first = ok(buildAddition(house, { type: "shed", attachment: "detached", side: "back", widthFt: 10, depthFt: 12 }, "S1"));
    expect(buildAddition(first.document, { type: "pergola", attachment: "detached", side: "back", widthFt: 12, depthFt: 16 })).toHaveProperty("error");
    expect(buildAddition({ ...house, front: null }, { type: "room", attachment: "attached", side: "back", widthFt: 12, depthFt: 12 })).toHaveProperty("error");
    expect(buildAddition(normalizePlanDocument({}), { type: "room", attachment: "attached", side: "back", widthFt: 12, depthFt: 12 })).toHaveProperty("error");
  });
  it("update and remove touch only the addition's own geometry", () => {
    const r = ok(buildAddition(house, { type: "room", attachment: "attached", side: "back", widthFt: 16, depthFt: 14 }, "R1"));
    const u = ok(updateAddition(r.document, "R1", { type: "room", attachment: "attached", side: "back", widthFt: 20, depthFt: 14 }));
    expect(u.document.additions![0]!.widthFt).toBe(20);
    expect(u.document.walls).toHaveLength(8);
    const removed = removeAddition(u.document, "R1");
    expect(removed.walls.map((w) => w.id)).toEqual(["w1", "w2", "w3", "w4"]);
    expect(removed.openings).toHaveLength(0);
  });
});

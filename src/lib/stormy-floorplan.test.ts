import { describe, expect, it } from "vitest";
import { normalizePlanDocument, summarizePlan } from "./concept-plan";
import { applyEdits, buildConceptDocument, findRoom, layoutProgram, programFromCreate, wouldReplaceManualWork, type CreateIntent } from "./stormy-floorplan";

const base = { gridInches: 3, orthogonalSnap: true };
const create = (over: Partial<CreateIntent> = {}): CreateIntent => ({ kind: "create", bedrooms: 3, fullBaths: 2, halfBaths: 0, targetLivingSqft: 3000, garageCars: 2, extras: [], unsupported: [], reply: "", ...over });

describe("Draft with Stormy floor plans", () => {
  it("builds a three-bedroom ~3,000 sq ft one-story concept with a valid layout", () => {
    const program = programFromCreate(create());
    const { document, check } = buildConceptDocument(program, base);
    expect(check.errors).toEqual([]);
    expect(program.rooms.filter((r) => r.kind === "primary_bedroom" || r.kind === "bedroom")).toHaveLength(3);
    expect(Math.abs(check.livingSqft - 3000)).toBeLessThan(30);
    expect(check.garageSqft).toBe(22 * 22);
    expect(document.labels?.some((l) => l.text === "Primary bedroom")).toBe(true);
    // Garage is excluded from living area; total enclosed area = living + garage.
    expect(summarizePlan(document).addedAreaSqft).toBeCloseTo(check.livingSqft + check.garageSqft, 1);
  });

  it("keeps every room reachable and every door anchored after save/reload normalization", () => {
    const { document, layout } = buildConceptDocument(programFromCreate(create({ bedrooms: 4, extras: ["office"] })), base);
    const reloaded = normalizePlanDocument(JSON.parse(JSON.stringify(document)));
    expect(reloaded.openings).toHaveLength(document.openings.length);
    expect(reloaded.labels).toHaveLength(layout.rects.length);
    expect(wouldReplaceManualWork(reloaded)).toBe(false);
  });

  it("moves the primary bedroom to the back and enlarges the pantry", () => {
    let program = programFromCreate(create());
    program = applyEdits(program, [{ op: "move_room", room: "primary bedroom", to: "front" }]).program;
    expect(findRoom(program, "primary")?.zone).toBe("front");
    const moved = applyEdits(program, [{ op: "move_room", room: "the master bedroom", to: "back" }]);
    expect(findRoom(moved.program, "primary bedroom")?.zone).toBe("back");
    const before = layoutProgram(moved.program).rects.find((r) => r.id === "pantry")!;
    const bigger = applyEdits(moved.program, [{ op: "resize_room", room: "pantry", factor: 1.5 }]);
    const after = layoutProgram(bigger.program).rects.find((r) => r.id === "pantry")!;
    expect(after.w * after.h).toBeGreaterThan(before.w * before.h);
    expect(buildConceptDocument(bigger.program, base).check.errors).toEqual([]);
  });

  it("reports unknown rooms instead of guessing", () => {
    const result = applyEdits(programFromCreate(create()), [{ op: "resize_room", room: "wine cellar", factor: 2 }]);
    expect(result.applied).toEqual([]);
    expect(result.problems[0]).toMatch(/couldn't tell/);
  });

  it("flags hand edits so a new draft never silently overwrites them", () => {
    const { document } = buildConceptDocument(programFromCreate(create()), base);
    const edited = { ...document, nodes: document.nodes.map((n, i) => i === 0 ? { ...n, x: n.x - 1 } : n) };
    expect(wouldReplaceManualWork(edited)).toBe(true);
    expect(wouldReplaceManualWork({ ...document, concept: null })).toBe(true);
  });

  it("stays valid across sizes, bedroom counts and garages", () => {
    for (const target of [1600, 2000, 3000, 4500]) for (const bedrooms of [2, 3, 4]) for (const garageCars of [0, 1, 2, 3] as const) {
      const { check } = buildConceptDocument(programFromCreate(create({ targetLivingSqft: target, bedrooms, garageCars })), base);
      expect(check.errors, `${target}/${bedrooms}/${garageCars}`).toEqual([]);
      expect(Math.abs(check.differencePct)).toBeLessThan(2);
    }
  });

  it("refuses an impossible program honestly instead of overlapping rooms", () => {
    expect(() => buildConceptDocument(programFromCreate(create({ targetLivingSqft: 900, bedrooms: 5 })), base)).toThrow(/Too many rooms|shallower/);
  });
});

import { frontElevation, placeWindows, resolveFront, conceptual3D, CORNER_CLEARANCE } from "./plan-views";
import { applyEdits as applyEdits2, buildConceptDocument as build2, programFromCreate as fromCreate2 } from "./stormy-floorplan";
import { openingOnWall, normalizePlanDocument as norm2 } from "./concept-plan";

describe("French windows and front views", () => {
  const program = fromCreate2({ kind: "create", bedrooms: 3, fullBaths: 2, halfBaths: 0, targetLivingSqft: 3000, garageCars: 2, extras: [], unsupported: [], reply: "" });
  it("places French windows only on front exterior walls, clear of corners, doors and garage", () => {
    const withFrench = applyEdits2(program, [{ op: "add_windows", side: "front", style: "french", count: 0 }]).program;
    const { document, check, windowNotes } = build2(withFrench, { gridInches: 3, orthogonalSnap: true });
    expect(check.errors).toEqual([]);
    const french = document.openings.filter((o) => o.style === "french");
    expect(french.length).toBeGreaterThan(0);
    expect(windowNotes.some((n) => /Symmetric pair/.test(n))).toBe(true);
    for (const o of french) {
      const wall = document.walls.find((w) => w.id === o.wallId)!;
      const p = openingOnWall(o, wall, document.nodes)!;
      expect(p.start.y).toBe(0); expect(p.end.y).toBe(0); // front edge
      expect(o.offsetFt).toBeGreaterThanOrEqual(CORNER_CLEARANCE);
      expect(o.offsetFt + o.lengthFt).toBeLessThanOrEqual(p.wallLength - CORNER_CLEARANCE + 1e-6);
      for (const other of document.openings.filter((x) => x.wallId === o.wallId && x.id !== o.id)) {
        expect(o.offsetFt + o.lengthFt <= other.offsetFt || other.offsetFt + other.lengthFt <= o.offsetFt).toBe(true);
      }
      expect(document.openings.some((x) => x.wallId === o.wallId && x.kind === "garage")).toBe(false);
    }
    const reloaded = norm2(JSON.parse(JSON.stringify(document)));
    expect(reloaded.openings.filter((o) => o.style === "french")).toHaveLength(french.length);
    expect(reloaded.front).toBe("bottom");
    const elevation = frontElevation(reloaded, "bottom");
    expect(elevation.openings.filter((o) => o.style === "french")).toHaveLength(french.length);
    expect(conceptual3D(reloaded, 30).faces.filter((f) => f.french).length).toBe(french.length);
  });
  it("asks for the front when the entry is ambiguous and derives it when unambiguous", () => {
    const { document } = build2(program, { gridInches: 3, orthogonalSnap: true });
    const noFront = { ...document, front: null };
    expect(resolveFront(noFront).edge).toBe("bottom"); // entry + garage door are both on the bottom
    const ambiguous = { ...noFront, openings: [...noFront.openings, { id: "x", wallId: document.walls.find((w) => { const a = document.nodes.find((n) => n.id === w.a)!, b = document.nodes.find((n) => n.id === w.b)!; return a.y === b.y && a.y > 30; })!.id, offsetFt: 2, lengthFt: 3, kind: "door" as const }] };
    expect(resolveFront(ambiguous).edge).toBeNull();
    expect(placeWindows(ambiguous, "front", "french").error).toMatch(/front of the house/);
  });
  it("old revisions without style or front still load", () => {
    const old = norm2({ nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 10, y: 0 }], walls: [{ id: "w", a: "a", b: "b", kind: "proposed" }], openings: [{ id: "o", wallId: "w", offsetFt: 2, lengthFt: 3, kind: "window" }] });
    expect(old.openings[0]).toEqual({ id: "o", wallId: "w", offsetFt: 2, lengthFt: 3, kind: "window" });
    expect(old.front).toBeNull();
  });
});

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

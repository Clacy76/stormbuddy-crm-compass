import { describe, expect, it } from "vitest";
import type { PlanDocument } from "./concept-plan";
import { normalizePlanDocument, summarizePlan } from "./concept-plan";
import { addFloorAtLevel, addStairLink, duplicateTypicalFloors, normalizePlanProject, removeStairLink, serializePlanProject, singleFloorProject, stairIssues, summarizeProject, updateFloorDocument, updateStairMarker, verifyFloorScale } from "./plan-floors";

function rectangle(width = 12, depth = 20): PlanDocument {
  return {
    nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: width, y: 0 }, { id: "c", x: width, y: depth }, { id: "d", x: 0, y: depth }],
    walls: [{ id: "ab", a: "a", b: "b", kind: "proposed" }, { id: "bc", a: "b", b: "c", kind: "proposed" }, { id: "cd", a: "c", b: "d", kind: "proposed" }, { id: "da", a: "d", b: "a", kind: "proposed" }],
    openings: [{ id: "window", wallId: "bc", offsetFt: 5, lengthFt: 3, kind: "window" }], underlay: null, gridInches: 3, orthogonalSnap: true,
    labels: [{ id: "room", x: width / 2, y: depth / 2, text: "Typical room", detail: `${width * depth} sq ft` }],
    additions: [], trades: { visible: { plumbing: true, electrical: true, hvac: true }, items: [{ id: "sink", trade: "plumbing", kind: "sink", x: 1, y: 1, label: "Sink", anchor: { wallId: "ab", offsetFt: 1, side: 1 }, source: "manual" }], routes: [], beams: [], reviews: { plumbing: { status: "not_started", checks: {}, note: "", updatedAt: null, reviewer: "", revision: null, fingerprint: "" }, electrical: { status: "not_started", checks: {}, note: "", updatedAt: null, reviewer: "", revision: null, fingerprint: "" }, hvac: { status: "not_started", checks: {}, note: "", updatedAt: null, reviewer: "", revision: null, fingerprint: "" } } },
  };
}

describe("multi-floor plan projects", () => {
  it("loads every legacy single-floor document as Ground Floor and serializes it back unchanged", () => {
    const old = rectangle(), normalized = normalizePlanDocument(old), project = normalizePlanProject(old);
    expect(project.floors).toHaveLength(1);
    expect(project.floors[0]).toMatchObject({ level: 0, name: "Ground Floor", elevationFt: 0, heightFt: 9 });
    expect(project.floors[0]!.document).toEqual(normalized);
    expect(serializePlanProject(project)).toEqual(normalized);
  });

  it("supports arbitrary project story counts and isolates edits by floor", () => {
    let project = singleFloorProject(rectangle());
    for (let level = 1; level < 12; level++) {
      const result = addFloorAtLevel(project, level);
      expect(result.error).toBeUndefined(); project = result.project;
    }
    expect(project.floors).toHaveLength(12);
    const second = project.floors[1]!;
    project = updateFloorDocument(project, second.id, rectangle(8, 10));
    expect(summarizePlan(project.floors[0]!.document).addedAreaSqft).toBe(240);
    expect(summarizePlan(project.floors[1]!.document).addedAreaSqft).toBe(80);
    expect(summarizeProject(project).totalAreaSqft).toBe(320);
    const reloaded = normalizePlanProject(JSON.parse(JSON.stringify(serializePlanProject(project))));
    expect(reloaded.floors).toHaveLength(12);
    expect(summarizePlan(reloaded.floors[1]!.document).addedAreaSqft).toBe(80);
  });

  it("duplicates typical floors independently with remapped native and trade IDs", () => {
    const project = singleFloorProject(rectangle());
    const result = duplicateTypicalFloors(project, project.floors[0]!.id, [1, 2, 3]);
    expect(result.errors).toEqual([]); expect(result.added).toHaveLength(3);
    const source = result.project.floors[0]!, copy = result.project.floors[1]!;
    expect(copy.document.walls[0]!.id).not.toBe(source.document.walls[0]!.id);
    expect(copy.document.trades?.items[0]?.anchor?.wallId).toBe(copy.document.walls[0]!.id);
    const shortened = rectangle(6, 10);
    const changed = updateFloorDocument(result.project, copy.id, shortened);
    expect(summarizePlan(changed.floors[0]!.document).addedAreaSqft).toBe(240);
    expect(summarizePlan(changed.floors[1]!.document).addedAreaSqft).toBe(60);
    expect(summarizePlan(changed.floors[2]!.document).addedAreaSqft).toBe(240);
  });

  it("never overwrites an existing typical target floor", () => {
    let project = addFloorAtLevel(singleFloorProject(rectangle()), 1).project;
    const before = project.floors[1]!.document;
    const result = duplicateTypicalFloors(project, project.floors[0]!.id, [1]);
    expect(result.errors[0]).toMatch(/already exists/);
    expect(result.project.floors[1]!.document).toEqual(before);
    project = result.project;
  });

  it("validates adjacent paired stair markers and updates only one floor's marker", () => {
    let project = addFloorAtLevel(singleFloorProject(rectangle()), 1).project;
    const added = addStairLink(project, project.floors[0]!.id, project.floors[1]!.id, { x: 4, y: 5 });
    expect(added.error).toBeUndefined(); project = added.project;
    expect(stairIssues(project)).toEqual([]);
    expect(addStairLink(project, project.floors[0]!.id, project.floors[1]!.id).error).toMatch(/already links/);
    project = updateStairMarker(project, project.stairs[0]!.id, project.floors[1]!.id, { x: 9, angleDeg: 90 });
    expect(project.stairs[0]).toMatchObject({ lower: { x: 4, y: 5 }, upper: { x: 9, y: 5, angleDeg: 90 } });
    const reopened = normalizePlanProject(JSON.parse(JSON.stringify(serializePlanProject(project))));
    expect(reopened.stairs[0]).toEqual(project.stairs[0]);
    expect(stairIssues(removeStairLink(project, project.stairs[0]!.id))).toEqual([]);
  });

  it("verifies a known 12 ft wall and reports mismatches instead of changing geometry", () => {
    const project = singleFloorProject(rectangle());
    const match = verifyFloorScale(project, project.floors[0]!.id, "ab", 12, "2026-11-22T00:00:00Z");
    expect(match.check).toMatchObject({ drawnLengthFt: 12, differenceFt: 0, status: "match" });
    const mismatch = verifyFloorScale(project, project.floors[0]!.id, "ab", 10);
    expect(mismatch.check?.status).toBe("mismatch");
    expect(mismatch.project.floors[0]!.document).toEqual(project.floors[0]!.document);
  });
});

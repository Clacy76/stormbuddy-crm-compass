import { describe, expect, it } from "vitest";
import type { PlanDocument } from "./concept-plan";
import { normalizePlanDocument, summarizePlan } from "./concept-plan";
import { addFloorAtLevel, addStairLink, duplicateTypicalFloors, normalizePlanProject, planSaveErrorMessage, removeStairLink, serializePlanProject, singleFloorProject, stairIssues, summarizeProject, updateFloorDocument, updateStairMarker, verifyFloorScale } from "./plan-floors";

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

  it("supports a 50-story project, isolates floors 2/3/50 and preserves totals after reload", () => {
    let project = singleFloorProject(rectangle());
    const copies = duplicateTypicalFloors(project, project.floors[0]!.id, Array.from({ length: 49 }, (_, index) => index + 1));
    expect(copies.errors).toEqual([]); project = copies.project;
    expect(project.floors).toHaveLength(50);
    project = updateFloorDocument(project, project.floors[1]!.id, rectangle(8, 10));
    project = updateFloorDocument(project, project.floors[2]!.id, rectangle(6, 10));
    project = updateFloorDocument(project, project.floors[49]!.id, rectangle(10, 10));
    expect(summarizeProject(project).totalAreaSqft).toBe(11520);
    const reloaded = normalizePlanProject(JSON.parse(JSON.stringify(serializePlanProject(project))));
    expect(reloaded.floors).toHaveLength(50);
    expect(reloaded.floors.map((floor) => summarizePlan(floor.document).addedAreaSqft)).toEqual([240, 80, 60, ...Array(46).fill(240), 100]);
    expect(summarizeProject(reloaded).totalAreaSqft).toBe(11520);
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

  it("duplicates geometry without cloning private photo additions or file underlays", () => {
    const sourceDocument: PlanDocument = { ...rectangle(), underlay: { fileId: "private-underlay", name: "Private.pdf", x: 0, y: 0, widthFt: 20, aspectRatio: 1.3, opacity: 0.35, calibrated: true }, additions: [{ id: "private-addition", type: "room", attachment: "attached", side: "back", widthFt: 12, depthFt: 12, heightFt: 9, offsetFt: 0, gapFt: 0, dimensionSource: "user_confirmed", footprint: { x: 0, y: 20, w: 12, h: 12 }, nodeIds: [], wallIds: [], openingIds: [], posts: [], request: "Private job photo", photoFileIds: ["private-photo"], conceptFileId: "private-concept", createdAt: "2026-11-22T00:00:00Z" }] };
    const source = singleFloorProject(sourceDocument);
    const result = duplicateTypicalFloors(source, source.floors[0]!.id, [1]);
    expect(result.project.floors[0]!.document.underlay?.fileId).toBe("private-underlay");
    expect(result.project.floors[0]!.document.additions?.[0]?.photoFileIds).toEqual(["private-photo"]);
    expect(result.project.floors[1]!.document.underlay).toBeNull();
    expect(result.project.floors[1]!.document.additions).toEqual([]);
  });

  it("keeps adjacent stairs valid on floor 50 and rejects non-adjacent tower links", () => {
    const ground = singleFloorProject(rectangle());
    let project = duplicateTypicalFloors(ground, ground.floors[0]!.id, Array.from({ length: 49 }, (_, index) => index + 1)).project;
    const top = addStairLink(project, project.floors[48]!.id, project.floors[49]!.id);
    expect(top.error).toBeUndefined(); project = top.project;
    expect(stairIssues(project)).toEqual([]);
    expect(addStairLink(project, project.floors[47]!.id, project.floors[49]!.id).error).toMatch(/adjacent/);
  });

  it("explains storage/request limits without presenting them as a story cap", () => {
    expect(planSaveErrorMessage(new Error("413 payload too large"))).toMatch(/not a story-count cap/);
    expect(planSaveErrorMessage(new Error("413 payload too large"))).toMatch(/edits remain open/);
    expect(planSaveErrorMessage(new Error("Permission denied"))).toBe("Permission denied");
  });

  describe("scale check follows the reference wall", () => {
    const at = "2026-11-22T00:00:00Z";
    const verified = () => verifyFloorScale(singleFloorProject(rectangle()), "floor-ground", "ab", 12, at).project;
    const resized = (width: number) => { const d = rectangle(); return { ...d, nodes: d.nodes.map((n) => n.id === "b" ? { ...n, x: width } : n) }; };

    it("keeps a valid check through unrelated edits, save and reopen", () => {
      const project = verified(), doc = project.floors[0]!.document;
      const edited = updateFloorDocument(project, "floor-ground", { ...doc, nodes: doc.nodes.map((n) => n.id === "c" || n.id === "d" ? { ...n, y: 24 } : n), openings: [] });
      expect(edited.floors[0]!.scaleCheck).toMatchObject({ wallId: "ab", drawnLengthFt: 12, knownLengthFt: 12, status: "match", checkedAt: at });
      const reopened = normalizePlanProject(JSON.parse(JSON.stringify(serializePlanProject(edited))));
      expect(reopened.floors[0]!.scaleCheck).toEqual(edited.floors[0]!.scaleCheck);
    });

    it("clears a matching 12 ft check when the wall becomes 15 ft", () => {
      const edited = updateFloorDocument(verified(), "floor-ground", resized(15));
      expect(edited.floors[0]!.scaleCheck).toBeUndefined();
      expect(normalizePlanProject(JSON.parse(JSON.stringify(serializePlanProject(edited)))).floors[0]!.scaleCheck).toBeUndefined();
      const again = verifyFloorScale(edited, "floor-ground", "ab", 12);
      expect(again.check).toMatchObject({ drawnLengthFt: 15, differenceFt: 3, status: "mismatch" });
    });

    it("clears the check when the wall is moved without changing length, re-pointed or deleted", () => {
      const project = verified(), doc = project.floors[0]!.document;
      const moved = { ...doc, nodes: doc.nodes.map((n) => n.id === "a" || n.id === "b" ? { ...n, y: -2 } : n) };
      expect(updateFloorDocument(project, "floor-ground", moved).floors[0]!.scaleCheck).toBeUndefined();
      const repointed = { ...doc, walls: doc.walls.map((w) => w.id === "ab" ? { ...w, b: "c" } : w) };
      expect(updateFloorDocument(project, "floor-ground", repointed).floors[0]!.scaleCheck).toBeUndefined();
      const deleted = { ...doc, walls: doc.walls.filter((w) => w.id !== "ab"), openings: [] };
      expect(updateFloorDocument(project, "floor-ground", deleted).floors[0]!.scaleCheck).toBeUndefined();
      const replaced = { ...deleted, walls: [...deleted.walls, { id: "ab", a: "a", b: "c", kind: "proposed" as const }] };
      expect(updateFloorDocument(project, "floor-ground", replaced).floors[0]!.scaleCheck).toBeUndefined();
    });

    it("does not trust a legacy saved 'match' whose wall has since changed, and leaves the saved record alone", () => {
      const saved = { version: 2, stairs: [], floors: [{ ...singleFloorProject(resized(15)).floors[0]!, scaleCheck: { wallId: "ab", knownLengthFt: 12, drawnLengthFt: 12, differenceFt: 0, status: "match", checkedAt: at } }] };
      const frozen = JSON.stringify(saved);
      expect(normalizePlanProject(saved).floors[0]!.scaleCheck).toBeUndefined();
      expect(JSON.stringify(saved)).toBe(frozen);
      const missing = { ...saved, floors: [{ ...saved.floors[0]!, scaleCheck: { ...saved.floors[0]!.scaleCheck, wallId: "gone" } }] };
      expect(normalizePlanProject(missing).floors[0]!.scaleCheck).toBeUndefined();
    });

    it("recomputes status from current geometry instead of the stored status", () => {
      const forged = { version: 2, stairs: [], floors: [{ ...singleFloorProject(rectangle()).floors[0]!, scaleCheck: { wallId: "ab", knownLengthFt: 10, drawnLengthFt: 12, differenceFt: 0, status: "match", checkedAt: at } }] };
      expect(normalizePlanProject(forged).floors[0]!.scaleCheck).toMatchObject({ drawnLengthFt: 12, knownLengthFt: 10, differenceFt: 2, status: "mismatch" });
      const bad = { ...forged, floors: [{ ...forged.floors[0]!, scaleCheck: { ...forged.floors[0]!.scaleCheck, knownLengthFt: Number.NaN } }] };
      expect(normalizePlanProject(bad).floors[0]!.scaleCheck).toBeUndefined();
      expect(verifyFloorScale(singleFloorProject(rectangle()), "floor-ground", "ab", Number.POSITIVE_INFINITY).error).toBeTruthy();
    });

    it("editing one floor never clears or changes another floor's check", () => {
      const added = addFloorAtLevel(singleFloorProject(rectangle()), 1);
      const upperId = added.floor!.id;
      let project = verifyFloorScale(updateFloorDocument(added.project, upperId, rectangle()), "floor-ground", "ab", 12, at).project;
      project = verifyFloorScale(project, upperId, "ab", 12, at).project;
      const edited = normalizePlanProject(updateFloorDocument(project, upperId, resized(15)));
      expect(edited.floors.find((f) => f.id === upperId)!.scaleCheck).toBeUndefined();
      expect(edited.floors[0]!.scaleCheck).toMatchObject({ wallId: "ab", drawnLengthFt: 12, status: "match", checkedAt: at });
    });
  });
});

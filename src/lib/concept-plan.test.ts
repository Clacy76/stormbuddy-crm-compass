import { describe, expect, it } from "vitest";
import { closedPlanFaces, formatFeetInches, nearestWall, normalizePlanDocument, openingOnWall, planBounds, snapPlanPoint, summarizePlan, type PlanDocument } from "./concept-plan";
import { planPdfLayout, exportConceptPlanPdf, exportPlanProjectPdf } from "./concept-plan-pdf";
import { addFloorAtLevel, singleFloorProject, updateFloorDocument } from "./plan-floors";

export function rectanglePlan(width = 12, depth = 20): PlanDocument {
  return {
    nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: width, y: 0 }, { id: "c", x: width, y: depth }, { id: "d", x: 0, y: depth }],
    walls: [{ id: "ab", a: "a", b: "b", kind: "proposed" }, { id: "bc", a: "b", b: "c", kind: "proposed" }, { id: "cd", a: "c", b: "d", kind: "proposed" }, { id: "da", a: "d", b: "a", kind: "proposed" }],
    openings: [{ id: "garage", wallId: "ab", offsetFt: 2, lengthFt: 8, kind: "garage" }, { id: "window", wallId: "bc", offsetFt: 5, lengthFt: 3, kind: "window" }],
    underlay: null, gridInches: 3, orthogonalSnap: true,
  };
}

describe("concept plan geometry", () => {
  it("computes a known 12 x 20 ft garage addition as exactly 240 sq ft", () => {
    const plan = rectanglePlan(); const faces = closedPlanFaces(plan);
    expect(faces).toHaveLength(1); expect(faces[0]!.areaSqft).toBe(240);
    expect(summarizePlan(plan)).toMatchObject({ addedAreaSqft: 240, closedAreaCount: 1, proposedWallFt: 64, doors: 0, windows: 1, garageOpenings: 1 });
  });

  it("counts adjacent enclosed rooms once and excludes the exterior face", () => {
    const plan = rectanglePlan();
    plan.nodes.push({ id: "e", x: 24, y: 0 }, { id: "f", x: 24, y: 20 });
    plan.walls.push({ id: "be", a: "b", b: "e", kind: "proposed" }, { id: "ef", a: "e", b: "f", kind: "proposed" }, { id: "fc", a: "f", b: "c", kind: "proposed" });
    expect(closedPlanFaces(plan).map((face) => face.areaSqft).sort((a, b) => a - b)).toEqual([240, 240]);
    expect(summarizePlan(plan).addedAreaSqft).toBe(480);
  });

  it("keeps openings attached within wall endpoints", () => {
    const plan = rectanglePlan(); const opening = plan.openings[0]!;
    const placed = openingOnWall(opening, plan.walls[0]!, plan.nodes)!;
    expect(placed.start).toEqual({ x: 2, y: 0 }); expect(placed.end).toEqual({ x: 10, y: 0 });
    const normalized = normalizePlanDocument({ ...plan, openings: [{ ...opening, offsetFt: 11, lengthFt: 8 }] });
    expect(normalized.openings[0]).toMatchObject({ offsetFt: 4, lengthFt: 8 });
    expect(nearestWall({ x: 3, y: 0.1 }, plan)).toMatchObject({ wall: { id: "ab" }, offsetFt: 3 });
  });

  it("snaps to endpoints, inches, and orthogonal walls", () => {
    const plan = rectanglePlan();
    expect(snapPlanPoint({ x: 0.1, y: 0.1 }, plan.nodes)).toMatchObject({ x: 0, y: 0, nodeId: "a" });
    expect(snapPlanPoint({ x: 8.7, y: 5.4 }, plan.nodes, 3, { x: 0, y: 0 }, true)).toMatchObject({ x: 8.75, y: 0 });
    expect(formatFeetInches(12.5)).toBe("12'-6\"");
  });

  it("rejects missing nodes and clamps unsafe revision values", () => {
    const normalized = normalizePlanDocument({ nodes: [{ id: "a", x: Infinity, y: 0 }], walls: [{ id: "bad", a: "a", b: "missing" }], openings: [], gridInches: 99 });
    expect(normalized.nodes[0]!.x).toBe(0); expect(normalized.walls).toEqual([]); expect(normalized.gridInches).toBe(3);
  });
});

describe("scaled concept-plan PDF", () => {
  it("lays out 12 x 20 ft at 1/4 inch per foot without exceeding the page", async () => {
    const plan = rectanglePlan(), layout = planPdfLayout(plan, 4);
    expect(layout.pointsPerFoot).toBe(18); expect(layout.bounds.width).toBe(12); expect(layout.bounds.height).toBe(20);
    expect(12 * layout.pointsPerFoot).toBe(216); expect(20 * layout.pointsPerFoot).toBe(360);
    const blob = await exportConceptPlanPdf(plan, { title: "Test garage", revision: 1, company: "Sandbox" }, 4);
    expect(blob.size).toBeGreaterThan(1000); expect(new TextDecoder().decode((await new Response(blob).arrayBuffer()).slice(0, 5))).toBe("%PDF-");
  });

  it("includes the full calibrated underlay in scaled PDF bounds", () => {
    const plan = rectanglePlan();
    plan.underlay = { fileId: "file", name: "fictional-grid", x: -10, y: -5, widthFt: 50, aspectRatio: 2, opacity: 0.35, calibrated: true };
    const layout = planPdfLayout(plan, 8);
    expect(layout.bounds).toMatchObject({ minX: -10, minY: -5, maxX: 40, maxY: 20, width: 50, height: 25 });
  });

  it("fails visibly when a plan cannot fit the selected page scale", () => {
    expect(() => planPdfLayout(rectanglePlan(100, 100), 4)).toThrow("Choose a smaller drawing scale");
    expect(planBounds(rectanglePlan())).toMatchObject({ width: 12, height: 20 });
  });

  it("exports one labeled page per selected floor and preserves exact 1/4-inch scale", async () => {
    let project = singleFloorProject(rectanglePlan());
    project = addFloorAtLevel(project, 1).project;
    project = updateFloorDocument(project, project.floors[1]!.id, rectanglePlan(8, 10));
    const blob = await exportPlanProjectPdf(project, { title: "Three-story fictional project", revision: 2, company: "Sandbox" }, 4, project.floors.map((floor) => floor.id));
    expect(blob.size).toBeGreaterThan(2000);
    const text = new TextDecoder().decode(await blob.arrayBuffer());
    expect(text).toContain("/Count 2");
    expect(planPdfLayout(project.floors[0]!.document, 4).pointsPerFoot).toBe(18);
  });
});

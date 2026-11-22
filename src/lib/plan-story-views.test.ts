import { describe, expect, it } from "vitest";
import { addFloorAtLevel, duplicateTypicalFloors, singleFloorProject, updateFloorDocument } from "./plan-floors";
import { stackedConceptual3D, stackedFrontElevation } from "./plan-story-views";
import type { PlanDocument } from "./concept-plan";

const rectangle = (): PlanDocument => ({ nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 12, y: 0 }, { id: "c", x: 12, y: 20 }, { id: "d", x: 0, y: 20 }], walls: [{ id: "ab", a: "a", b: "b", kind: "proposed" }, { id: "bc", a: "b", b: "c", kind: "proposed" }, { id: "cd", a: "c", b: "d", kind: "proposed" }, { id: "da", a: "d", b: "a", kind: "proposed" }], openings: [{ id: "w", wallId: "ab", offsetFt: 2, lengthFt: 3, kind: "window", heightFt: 4, sillFt: 3 }], underlay: null, gridInches: 3, orthogonalSnap: true, front: "bottom" });

describe("stacked multi-story views", () => {
  it("stacks three editable story elevations and shifts each opening to its own floor", () => {
    let project = singleFloorProject(rectangle());
    for (const level of [1, 2]) project = addFloorAtLevel(project, level).project;
    for (const floor of project.floors) project = updateFloorDocument(project, floor.id, rectangle());
    const elevation = stackedFrontElevation(project, "bottom");
    expect(elevation.floors).toHaveLength(3);
    expect(elevation.totalHeight).toBe(27);
    expect(elevation.floors.map((floor) => floor.baseElevationFt)).toEqual([0, 9, 18]);
    expect(elevation.floors.map((floor) => floor.openings[0]!.bottom)).toEqual([3, 12, 21]);
    expect(elevation.ridgeHeight).toBeGreaterThan(27);
  });

  it("simplifies a 50-story tower while retaining active-floor openings", () => {
    const ground = singleFloorProject(rectangle());
    const project = duplicateTypicalFloors(ground, ground.floors[0]!.id, Array.from({ length: 49 }, (_, index) => index + 1)).project;
    const active = project.floors[49]!;
    const model = stackedConceptual3D(project, -30, 28, "bottom", { simplified: true, activeFloorId: active.id });
    expect(model.floorIds).toHaveLength(50);
    expect(model.simplified).toBe(true);
    expect(model.faces.filter((face) => face.kind === "window")).toHaveLength(1);
    expect(model.faces.filter((face) => face.kind === "wall")).toHaveLength(200);
  });

  it("uses a shared origin and puts a roof only on the top occupied story", () => {
    let project = singleFloorProject(rectangle());
    project = addFloorAtLevel(project, 1).project;
    for (const floor of project.floors) project = updateFloorDocument(project, floor.id, rectangle());
    const model = stackedConceptual3D(project, -30, 28);
    const roof = model.faces.filter((face) => face.kind === "roof");
    expect(roof.length).toBeGreaterThan(0);
    expect(Math.min(...roof.flatMap((face) => face.pts.map((point) => point[2])))).toBe(18);
    expect(model.faces.filter((face) => face.kind === "wall").length).toBe(8);
    expect(model.faces.filter((face) => face.kind === "window").map((face) => Math.min(...face.pts.map((point) => point[2]))).sort((a, b) => a - b)).toEqual([3, 12]);
  });
});

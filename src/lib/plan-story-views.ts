import { planBounds, type PlanEdge } from "./concept-plan";
import type { PlanFloor, PlanProject } from "./plan-floors";
import { conceptual3D, frontElevation, type ElevationModel, type ElevationOpening } from "./plan-views";

export type StackedElevationFloor = Omit<ElevationModel, "openings" | "ridgeHeight"> & { floorId: string; name: string; level: number; baseElevationFt: number; openings: ElevationOpening[] };
export type StackedElevation = { edge: PlanEdge; width: number; totalHeight: number; ridgeHeight: number; roofInset: number; floors: StackedElevationFloor[] };

/** All stories share the drawing origin; openings are lifted by each story's editable elevation. */
export function stackedFrontElevation(project: PlanProject, edge: PlanEdge): StackedElevation {
  const floors = project.floors.filter((floor) => floor.document.walls.length).map((floor) => {
    const model = frontElevation(floor.document, edge, floor.heightFt);
    return {
      edge, width: model.width, wallHeight: model.wallHeight, roofInset: model.roofInset, segments: model.segments,
      floorId: floor.id, name: floor.name, level: floor.level, baseElevationFt: floor.elevationFt,
      openings: model.openings.map((opening) => ({ ...opening, id: `${floor.id}-${opening.id}`, bottom: opening.bottom + floor.elevationFt, top: opening.top + floor.elevationFt })),
    };
  });
  const width = Math.max(1, ...floors.map((floor) => floor.width));
  const top = floors.at(-1);
  const roofInset = top?.roofInset ?? 0;
  const ridgeHeight = top ? top.baseElevationFt + top.wallHeight + roofInset * 0.5 : 0;
  return { edge, width, totalHeight: top ? top.baseElevationFt + top.wallHeight : 0, ridgeHeight, roofInset, floors };
}

/** Stacked conceptual massing from the same native floor documents; only the top story receives a roof. */
export function stackedConceptual3D(project: PlanProject, yawDeg: number, tiltDeg = 30, front: PlanEdge = "bottom", options: { simplified?: boolean; activeFloorId?: string } = {}) {
  const occupied = project.floors.filter((floor) => floor.document.walls.length);
  const bounds = occupied.length ? occupied.map((floor) => planBounds(floor.document)).reduce((all, b) => {
    const minX = Math.min(all.minX, b.minX), minY = Math.min(all.minY, b.minY), maxX = Math.max(all.maxX, b.maxX), maxY = Math.max(all.maxY, b.maxY);
    return { minX, minY, maxX, maxY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
  }) : planBounds(project.floors[0]?.document ?? { nodes: [], walls: [], openings: [], underlay: null, gridInches: 3, orthogonalSnap: true });
  const topId = occupied.at(-1)?.id;
  const models = occupied.map((floor) => conceptual3D(floor.document, yawDeg, tiltDeg, front, { wallHeightFt: floor.heightFt, baseElevationFt: floor.elevationFt, includeRoof: floor.id === topId, includeOpenings: !options.simplified || floor.id === options.activeFloorId, bounds }));
  const faces = models.flatMap((model) => model.faces).sort((a, b) => b.depth - a.depth);
  return { faces, ridgeHeight: Math.max(0, ...models.map((model) => model.ridgeHeight)), floorIds: occupied.map((floor) => floor.id), simplified: options.simplified === true };
}

export function viewFrontFloor(project: PlanProject): PlanFloor | undefined {
  return project.floors.find((floor) => floor.document.front) ?? project.floors.find((floor) => floor.document.walls.length);
}

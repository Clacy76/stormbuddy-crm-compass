import { EMPTY_PLAN, normalizePlanDocument, summarizePlan, type PlanDocument, type PlanSummary } from "./concept-plan";
import type { PlanTrades } from "./plan-trades-model";

/** Multi-story project envelope. Each floor owns a complete legacy PlanDocument. No product floor-count cap. */
export const DEFAULT_FLOOR_HEIGHT_FT = 9;
export const GROUND_FLOOR_ID = "floor-ground";
export const PLAN_PROJECT_VERSION = 2 as const;

export type FloorScaleCheck = {
  wallId: string;
  knownLengthFt: number;
  drawnLengthFt: number;
  differenceFt: number;
  status: "match" | "mismatch";
  checkedAt: string;
};
export type PlanFloor = {
  id: string;
  level: number;
  name: string;
  elevationFt: number;
  heightFt: number;
  showBelow: boolean;
  document: PlanDocument;
  scaleCheck?: FloorScaleCheck;
};
export type StairMarker = { x: number; y: number; angleDeg: number; widthFt: number; lengthFt: number };
export type PlanStairLink = { id: string; lowerFloorId: string; upperFloorId: string; lower: StairMarker; upper: StairMarker };
export type PlanProject = { version: typeof PLAN_PROJECT_VERSION; floors: PlanFloor[]; stairs: PlanStairLink[] };
export type SerializedPlanProject = { version: typeof PLAN_PROJECT_VERSION; floors: (Omit<PlanFloor, "document"> & { document: PlanDocument })[]; stairs: PlanStairLink[] };

const finite = (value: unknown, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const round = (value: number) => Math.round(value * 100) / 100;
const safeId = (value: unknown, fallback = "") => String(value ?? "").replace(/[^A-Za-z0-9_.:-]/g, "").slice(0, 100) || fallback;
const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const SCALE_MATCH_TOLERANCE_FT = 0.01;
function referenceWall(document: PlanDocument, wallId: string) {
  const wall = document.walls.find((item) => item.id === wallId);
  const a = wall && document.nodes.find((node) => node.id === wall.a), b = wall && document.nodes.find((node) => node.id === wall.b);
  return wall && a && b ? { wall, a, b, lengthFt: Math.hypot(b.x - a.x, b.y - a.y) } : null;
}
/**
 * A saved scale check is never trusted as stored: the drawn length, difference and status are always
 * recomputed from the wall as it is now. A check whose recorded drawn length no longer describes its
 * reference wall (edited, replaced or removed, including older saved revisions) is dropped so the floor
 * reads as not verified until it is checked again. Reading never rewrites the stored revision.
 */
function currentScaleCheck(document: PlanDocument, input: unknown): FloorScaleCheck | undefined {
  if (!input || typeof input !== "object") return undefined;
  const check = input as Partial<FloorScaleCheck>, wallId = safeId(check.wallId), reference = wallId ? referenceWall(document, wallId) : null;
  const knownLengthFt = Number(check.knownLengthFt), recordedFt = Number(check.drawnLengthFt);
  if (!reference || !Number.isFinite(knownLengthFt) || !(knownLengthFt > 0) || knownLengthFt > 10000 || !Number.isFinite(recordedFt)) return undefined;
  if (Math.abs(recordedFt - reference.lengthFt) > 0.0051) return undefined;
  const differenceFt = reference.lengthFt - knownLengthFt;
  return {
    wallId, knownLengthFt: round(knownLengthFt), drawnLengthFt: round(reference.lengthFt), differenceFt: round(differenceFt),
    status: Math.abs(differenceFt) <= SCALE_MATCH_TOLERANCE_FT ? "match" : "mismatch", checkedAt: String(check.checkedAt ?? "").slice(0, 40),
  };
}
/** True when the reference wall is the same wall, on the same two endpoints, at the same coordinates. */
function sameReferenceGeometry(before: PlanDocument, after: PlanDocument, wallId: string) {
  const was = referenceWall(before, wallId), now = referenceWall(after, wallId), near = (m: number, n: number) => Math.abs(m - n) <= 1e-6;
  return !!was && !!now && was.wall.a === now.wall.a && was.wall.b === now.wall.b && near(was.a.x, now.a.x) && near(was.a.y, now.a.y) && near(was.b.x, now.b.x) && near(was.b.y, now.b.y);
}

export function ordinalFloorName(level: number) {
  if (level === 0) return "Ground Floor";
  const n = level + 1;
  const mod100 = n % 100;
  const suffix = mod100 >= 11 && mod100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${suffix} Floor`;
}

export function groundFloor(document: PlanDocument = EMPTY_PLAN): PlanFloor {
  return { id: GROUND_FLOOR_ID, level: 0, name: "Ground Floor", elevationFt: 0, heightFt: DEFAULT_FLOOR_HEIGHT_FT, showBelow: false, document };
}
export function singleFloorProject(document: PlanDocument = EMPTY_PLAN): PlanProject {
  return { version: PLAN_PROJECT_VERSION, floors: [groundFloor(document)], stairs: [] };
}

function normalizeMarker(input: unknown): StairMarker {
  const value = (input && typeof input === "object" ? input : {}) as Partial<StairMarker>;
  return {
    x: round(clamp(finite(value.x), -10000, 10000)), y: round(clamp(finite(value.y), -10000, 10000)),
    angleDeg: round(clamp(finite(value.angleDeg), -360, 360)),
    widthFt: round(clamp(finite(value.widthFt, 3), 1, 20)), lengthFt: round(clamp(finite(value.lengthFt, 10), 2, 60)),
  };
}

/** Accepts both old PlanDocument revisions and the version-2 multi-floor envelope. */
export function normalizePlanProject(input: unknown): PlanProject {
  const value = (input && typeof input === "object" ? input : {}) as { version?: unknown; floors?: unknown; stairs?: unknown };
  if (value.version !== PLAN_PROJECT_VERSION || !Array.isArray(value.floors)) return singleFloorProject(normalizePlanDocument(input));
  const floors: PlanFloor[] = [];
  const ids = new Set<string>(), levels = new Set<number>();
  for (const raw of value.floors) {
    if (!raw || typeof raw !== "object") continue;
    const candidate = raw as Partial<PlanFloor>;
    const level = Math.floor(finite(candidate.level, -1));
    if (!Number.isSafeInteger(level) || level < 0 || levels.has(level)) continue;
    let id = safeId(candidate.id, `floor-${level}`);
    while (ids.has(id)) id = `${id}-x`.slice(0, 100);
    const previous = floors.at(-1);
    const elevationFt = round(clamp(finite(candidate.elevationFt, previous ? previous.elevationFt + previous.heightFt : 0), 0, 100000));
    const heightFt = round(clamp(finite(candidate.heightFt, DEFAULT_FLOOR_HEIGHT_FT), 1, 100));
    const floor: PlanFloor = {
      id, level, name: String(candidate.name ?? ordinalFloorName(level)).trim().slice(0, 80) || ordinalFloorName(level),
      elevationFt, heightFt, showBelow: candidate.showBelow === true,
      document: normalizePlanDocument(candidate.document),
    };
    const check = currentScaleCheck(floor.document, candidate.scaleCheck);
    if (check) floor.scaleCheck = check;
    floors.push(floor); ids.add(id); levels.add(level);
  }
  if (!levels.has(0)) floors.unshift(groundFloor());
  floors.sort((a, b) => a.level - b.level);
  const byId = new Map(floors.map((floor) => [floor.id, floor]));
  const stairIds = new Set<string>(), pairs = new Set<string>(), stairs: PlanStairLink[] = [];
  for (const raw of (Array.isArray(value.stairs) ? value.stairs : [])) {
    if (!raw || typeof raw !== "object") continue;
    const candidate = raw as Partial<PlanStairLink>;
    const lowerFloorId = safeId(candidate.lowerFloorId), upperFloorId = safeId(candidate.upperFloorId);
    const lower = byId.get(lowerFloorId), upper = byId.get(upperFloorId), id = safeId(candidate.id, `ST-${lowerFloorId}-${upperFloorId}`);
    if (!lower || !upper || upper.level - lower.level !== 1 || stairIds.has(id) || pairs.has(lowerFloorId)) continue;
    stairs.push({ id, lowerFloorId, upperFloorId, lower: normalizeMarker(candidate.lower), upper: normalizeMarker(candidate.upper) });
    stairIds.add(id); pairs.add(lowerFloorId);
  }
  return { version: PLAN_PROJECT_VERSION, floors, stairs };
}

/** Keep old single-floor revisions byte-shape compatible unless project metadata requires the envelope. */
export function serializePlanProject(project: PlanProject): PlanDocument | SerializedPlanProject {
  const normalized = normalizePlanProject(project);
  const floor = normalized.floors[0]!;
  if (normalized.floors.length === 1 && !normalized.stairs.length && floor.level === 0 && floor.id === GROUND_FLOOR_ID && floor.name === "Ground Floor" && floor.elevationFt === 0 && floor.heightFt === DEFAULT_FLOOR_HEIGHT_FT && !floor.showBelow && !floor.scaleCheck) return floor.document;
  return normalized as SerializedPlanProject;
}

export function planSaveErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error || "Could not save plan");
  if (/413|payload|request entity|row size|statement size|storage (?:limit|quota)|too large/i.test(message)) return `This project reached a backend request or storage limit, not a story-count cap. Reduce per-floor complexity or split the concept into separate plans. Your edits remain open. Provider detail: ${message}`;
  return message;
}

export function projectFloor(project: PlanProject, floorId: string) {
  return project.floors.find((floor) => floor.id === floorId) ?? project.floors[0]!;
}
export function projectFloorByLevel(project: PlanProject, level: number) {
  return project.floors.find((floor) => floor.level === level);
}
export function updateFloorDocument(project: PlanProject, floorId: string, document: PlanDocument): PlanProject {
  return { ...project, floors: project.floors.map((floor) => {
    if (floor.id !== floorId) return floor;
    if (!floor.scaleCheck || sameReferenceGeometry(floor.document, document, floor.scaleCheck.wallId)) return { ...floor, document };
    // The verified wall was moved, resized, re-pointed or removed: the earlier verification no longer applies.
    const { scaleCheck: _stale, ...rest } = floor;
    return { ...rest, document };
  }) };
}
export function updateFloor(project: PlanProject, floorId: string, patch: Partial<Pick<PlanFloor, "name" | "elevationFt" | "heightFt" | "showBelow">>): PlanProject {
  return { ...project, floors: project.floors.map((floor) => floor.id === floorId ? {
    ...floor,
    ...(patch.name !== undefined ? { name: patch.name.trim().slice(0, 80) || ordinalFloorName(floor.level) } : {}),
    ...(patch.elevationFt !== undefined && Number.isFinite(patch.elevationFt) ? { elevationFt: round(clamp(patch.elevationFt, 0, 100000)) } : {}),
    ...(patch.heightFt !== undefined && Number.isFinite(patch.heightFt) ? { heightFt: round(clamp(patch.heightFt, 1, 100)) } : {}),
    ...(patch.showBelow !== undefined ? { showBelow: patch.showBelow } : {}),
  } : floor) };
}

function remapDocument(document: PlanDocument, floorId: string): PlanDocument {
  const prefix = safeId(floorId).slice(0, 30), next = copy(document);
  const nodeIds = new Map(next.nodes.map((node) => [node.id, `${prefix}-N-${node.id}`.slice(0, 100)]));
  const wallIds = new Map(next.walls.map((wall) => [wall.id, `${prefix}-W-${wall.id}`.slice(0, 100)]));
  const openingIds = new Map(next.openings.map((opening) => [opening.id, `${prefix}-O-${opening.id}`.slice(0, 100)]));
  next.nodes = next.nodes.map((node) => ({ ...node, id: nodeIds.get(node.id)! }));
  next.walls = next.walls.map((wall) => ({ ...wall, id: wallIds.get(wall.id)!, a: nodeIds.get(wall.a)!, b: nodeIds.get(wall.b)! }));
  next.openings = next.openings.map((opening) => ({ ...opening, id: openingIds.get(opening.id)!, wallId: wallIds.get(opening.wallId)! }));
  next.labels = (next.labels ?? []).map((label) => ({ ...label, id: `${prefix}-L-${label.id}`.slice(0, 100) }));
  // Typical copies share geometry only: private photo additions and plan-file underlays stay on their source floor.
  next.additions = [];
  next.underlay = null;
  if (next.concept) next.concept = { ...next.concept, fingerprint: "" };
  if (next.trades) {
    const trades: PlanTrades = copy(next.trades), itemIds = new Map(trades.items.map((item) => [item.id, `${prefix}-TI-${item.id}`.slice(0, 80)]));
    trades.items = trades.items.map((item) => ({ ...item, id: itemIds.get(item.id)!, anchor: item.anchor ? { ...item.anchor, wallId: wallIds.get(item.anchor.wallId) ?? item.anchor.wallId } : null }));
    trades.routes = trades.routes.map((route) => ({ ...route, id: `${prefix}-TR-${route.id}`.slice(0, 80), fromId: itemIds.get(route.fromId)!, toId: itemIds.get(route.toId)! }));
    trades.beams = trades.beams.map((beam) => ({ ...beam, id: `${prefix}-TB-${beam.id}`.slice(0, 80) }));
    next.trades = trades;
  }
  return normalizePlanDocument(next);
}

export function addFloorAtLevel(project: PlanProject, level: number, duplicateSourceId?: string, id = `floor-${level}`): { project: PlanProject; floor?: PlanFloor; error?: string } {
  if (!Number.isSafeInteger(level) || level < 1) return { project, error: "Enter a valid story number of 2 or higher." };
  if (project.floors.some((floor) => floor.level === level || floor.id === id)) return { project, error: `${ordinalFloorName(level)} already exists; select it instead of replacing it.` };
  const maxLevel = Math.max(...project.floors.map((floor) => floor.level));
  if (level > maxLevel + 1) return { project, error: `Add ${ordinalFloorName(maxLevel + 1)} first so floor elevations stay continuous.` };
  const below = projectFloorByLevel(project, level - 1);
  if (!below) return { project, error: "The floor below is missing." };
  const source = duplicateSourceId ? project.floors.find((floor) => floor.id === duplicateSourceId) : undefined;
  if (duplicateSourceId && !source) return { project, error: "The typical source floor is no longer available." };
  const floor: PlanFloor = {
    id: safeId(id, `floor-${level}`), level, name: ordinalFloorName(level), elevationFt: round(below.elevationFt + below.heightFt), heightFt: source?.heightFt ?? below.heightFt,
    showBelow: true, document: source ? remapDocument(source.document, id) : normalizePlanDocument(EMPTY_PLAN),
  };
  return { project: normalizePlanProject({ ...project, floors: [...project.floors, floor] }), floor };
}

/** Explicit typical-floor repetition. Existing target floors are never overwritten. */
export function duplicateTypicalFloors(project: PlanProject, sourceFloorId: string, targetLevels: number[]): { project: PlanProject; added: PlanFloor[]; errors: string[] } {
  let next = project; const added: PlanFloor[] = [], errors: string[] = [];
  for (const level of [...new Set(targetLevels)].sort((a, b) => a - b)) {
    const result = addFloorAtLevel(next, level, sourceFloorId, `floor-${level}-${sourceFloorId.replace(/[^A-Za-z0-9]/g, "").slice(0, 20)}`);
    if (result.error || !result.floor) errors.push(result.error ?? `Could not add ${ordinalFloorName(level)}.`);
    else { next = result.project; added.push(result.floor); }
  }
  return { project: next, added, errors };
}

export function summarizeProject(project: PlanProject): PlanSummary & { totalAreaSqft: number; floors: { floorId: string; name: string; level: number; areaSqft: number }[] } {
  const floors = project.floors.map((floor) => ({ floorId: floor.id, name: floor.name, level: floor.level, areaSqft: summarizePlan(floor.document).addedAreaSqft }));
  const summaries = project.floors.map((floor) => summarizePlan(floor.document));
  const totalAreaSqft = round(floors.reduce((sum, floor) => sum + floor.areaSqft, 0));
  return {
    addedAreaSqft: totalAreaSqft, totalAreaSqft, floors,
    closedAreaCount: summaries.reduce((sum, item) => sum + item.closedAreaCount, 0),
    proposedWallFt: round(summaries.reduce((sum, item) => sum + item.proposedWallFt, 0)), existingWallFt: round(summaries.reduce((sum, item) => sum + item.existingWallFt, 0)),
    doors: summaries.reduce((sum, item) => sum + item.doors, 0), windows: summaries.reduce((sum, item) => sum + item.windows, 0), garageOpenings: summaries.reduce((sum, item) => sum + item.garageOpenings, 0),
  };
}

export function verifyFloorScale(project: PlanProject, floorId: string, wallId: string, knownLengthFt: number, checkedAt = new Date().toISOString()): { project: PlanProject; check?: FloorScaleCheck; error?: string } {
  const floor = project.floors.find((item) => item.id === floorId), wall = floor?.document.walls.find((item) => item.id === wallId);
  if (!floor || !wall) return { project, error: "Choose a wall on this floor first." };
  if (!(knownLengthFt > 0) || knownLengthFt > 10000) return { project, error: "Enter a known wall length greater than zero." };
  if (!Number.isFinite(knownLengthFt)) return { project, error: "Enter a known wall length greater than zero." };
  const reference = referenceWall(floor.document, wallId);
  if (!reference) return { project, error: "That wall no longer has two endpoints." };
  const drawnLengthFt = reference.lengthFt, differenceFt = drawnLengthFt - knownLengthFt;
  const check: FloorScaleCheck = { wallId, knownLengthFt: round(knownLengthFt), drawnLengthFt: round(drawnLengthFt), differenceFt: round(differenceFt), status: Math.abs(differenceFt) <= SCALE_MATCH_TOLERANCE_FT ? "match" : "mismatch", checkedAt };
  return { project: { ...project, floors: project.floors.map((item) => item.id === floorId ? { ...item, scaleCheck: check } : item) }, check };
}

export function stairIssues(project: PlanProject): string[] {
  const issues: string[] = [], pairs = new Set<string>(), ids = new Set<string>();
  for (const stair of project.stairs) {
    const lower = project.floors.find((floor) => floor.id === stair.lowerFloorId), upper = project.floors.find((floor) => floor.id === stair.upperFloorId);
    if (!lower || !upper) { issues.push(`Stair ${stair.id} has a missing floor marker partner.`); continue; }
    if (upper.level - lower.level !== 1) issues.push(`${stair.id}: stairs must join adjacent stories.`);
    if (pairs.has(stair.lowerFloorId)) issues.push(`${stair.id}: duplicate stair link for ${lower.name} and ${upper.name}.`);
    if (ids.has(stair.id)) issues.push(`${stair.id}: duplicate stair identifier.`);
    if (!stair.lower || !stair.upper) issues.push(`${stair.id}: paired upper and lower markers are required.`);
    pairs.add(stair.lowerFloorId); ids.add(stair.id);
  }
  return issues;
}

export function addStairLink(project: PlanProject, lowerFloorId: string, upperFloorId: string, at = { x: 0, y: 0 }): { project: PlanProject; stair?: PlanStairLink; error?: string } {
  const lower = project.floors.find((floor) => floor.id === lowerFloorId), upper = project.floors.find((floor) => floor.id === upperFloorId);
  if (!lower || !upper || upper.level - lower.level !== 1) return { project, error: "Choose two existing adjacent floors, lower first." };
  if (project.stairs.some((stair) => stair.lowerFloorId === lowerFloorId && stair.upperFloorId === upperFloorId)) return { project, error: `A stair already links ${lower.name} and ${upper.name}.` };
  const marker: StairMarker = { x: round(at.x), y: round(at.y), angleDeg: 0, widthFt: 3, lengthFt: 10 };
  const stair: PlanStairLink = { id: safeId(`ST-${lowerFloorId}-${upperFloorId}`), lowerFloorId, upperFloorId, lower: { ...marker }, upper: { ...marker } };
  return { project: { ...project, stairs: [...project.stairs, stair] }, stair };
}
export function updateStairMarker(project: PlanProject, stairId: string, floorId: string, patch: Partial<StairMarker>): PlanProject {
  return { ...project, stairs: project.stairs.map((stair) => {
    if (stair.id !== stairId) return stair;
    const key = stair.lowerFloorId === floorId ? "lower" : stair.upperFloorId === floorId ? "upper" : null;
    return key ? { ...stair, [key]: normalizeMarker({ ...stair[key], ...patch }) } : stair;
  }) };
}
export function removeStairLink(project: PlanProject, stairId: string): PlanProject {
  return { ...project, stairs: project.stairs.filter((stair) => stair.id !== stairId) };
}

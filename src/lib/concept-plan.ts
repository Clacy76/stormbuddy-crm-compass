import { normalizeTrades, type PlanTrades } from "./plan-trades-model";
import type { PlanAddition } from "./photo-addition";
export type PlanPoint = { x: number; y: number };
export type PlanNode = PlanPoint & { id: string };
export type WallKind = "existing" | "proposed";
export type PlanWall = { id: string; a: string; b: string; kind: WallKind };
export type OpeningKind = "door" | "window" | "garage";
export type OpeningStyle = "standard" | "french";
/** style/heightFt/sillFt are optional so revisions saved before they existed still load unchanged. */
export type PlanOpening = { id: string; wallId: string; offsetFt: number; lengthFt: number; kind: OpeningKind; style?: OpeningStyle; heightFt?: number; sillFt?: number };
export type PlanEdge = "bottom" | "right" | "top" | "left";
export type PlanUnderlay = { fileId: string; name: string; x: number; y: number; widthFt: number; aspectRatio: number; opacity: number; calibrated: boolean };
export type PlanLabel = { id: string; x: number; y: number; text: string; detail: string };
/** Provenance of a Draft-with-Stormy concept sketch (see stormy-floorplan.ts). */
export type ConceptRoomKind = "living" | "kitchen" | "dining" | "pantry" | "laundry" | "office" | "primary_bedroom" | "bedroom" | "primary_bath" | "bath" | "half_bath" | "other";
export type ConceptRoom = { id: string; name: string; kind: ConceptRoomKind; zone: "front" | "back"; weight: number; order: number };
export type ConceptWindowRequest = { side: "front" | "back" | "left" | "right"; style: OpeningStyle; count: number };
export type ConceptProgram = { version: 1; stories: 1; targetLivingSqft: number; garageCars: 0 | 1 | 2 | 3; rooms: ConceptRoom[]; windows?: ConceptWindowRequest[] };
export type PlanConcept = { source: "stormy"; program: ConceptProgram; assumptions: string[]; fingerprint: string; computedLivingSqft: number; garageSqft: number; generatedAt: string };
export type PlanDocument = {
  nodes: PlanNode[];
  walls: PlanWall[];
  openings: PlanOpening[];
  underlay: PlanUnderlay | null;
  gridInches: number;
  orthogonalSnap: boolean;
  labels?: PlanLabel[];
  concept?: PlanConcept | null;
  /** Which outside edge of the drawing faces the street. Unset = not yet chosen. */
  front?: PlanEdge | null;
  /** Photo-to-concept additions (confirmed dimensions, geometry ids, posts, photo refs). */
  additions?: PlanAddition[];
  /** Residential trade coordination layers (conceptual; optional so older revisions load unchanged). */
  trades?: PlanTrades;
};
export type PlanFace = { nodeIds: string[]; wallIds: string[]; areaSqft: number; perimeterFt: number; hasProposed: boolean; centroid: PlanPoint };
export type PlanSummary = {
  addedAreaSqft: number; closedAreaCount: number; proposedWallFt: number; existingWallFt: number;
  doors: number; windows: number; garageOpenings: number;
};

export const EMPTY_PLAN: PlanDocument = { nodes: [], walls: [], openings: [], underlay: null, gridInches: 3, orthogonalSnap: true };
const TAU = Math.PI * 2;
const finite = (value: unknown, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const safeId = (value: unknown) => String(value ?? "").replace(/[^A-Za-z0-9_.:-]/g, "").slice(0, 100);
export const roundInches = (feet: number, inches = 1) => Math.round(feet * 12 / inches) * inches / 12;
export const wallLength = (wall: Pick<PlanWall, "a" | "b">, nodes: PlanNode[]) => {
  const a = nodes.find((node) => node.id === wall.a), b = nodes.find((node) => node.id === wall.b);
  return a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 0;
};
export function formatFeetInches(value: number) {
  const total = Math.max(0, Math.round(value * 12));
  return `${Math.floor(total / 12)}'-${total % 12}"`;
}
export function feetInchesToFeet(feet: number, inches: number) { return Math.max(0, finite(feet)) + clamp(finite(inches), 0, 11.999) / 12; }

export function snapPlanPoint(point: PlanPoint, nodes: PlanNode[], gridInches = 3, start?: PlanPoint, orthogonal = true) {
  let next = { x: roundInches(point.x, gridInches), y: roundInches(point.y, gridInches) };
  if (start && orthogonal) {
    if (Math.abs(point.x - start.x) >= Math.abs(point.y - start.y)) next.y = start.y;
    else next.x = start.x;
  }
  let nearest: PlanNode | undefined; let distance = 0.4;
  for (const node of nodes) {
    const d = Math.hypot(node.x - point.x, node.y - point.y);
    if (d < distance) { nearest = node; distance = d; }
  }
  return nearest ? { x: nearest.x, y: nearest.y, nodeId: nearest.id } : { ...next, nodeId: null };
}

export function openingOnWall(opening: PlanOpening, wall: PlanWall, nodes: PlanNode[]) {
  const a = nodes.find((node) => node.id === wall.a), b = nodes.find((node) => node.id === wall.b);
  const length = wallLength(wall, nodes);
  if (!a || !b || length <= 0) return null;
  const offset = clamp(opening.offsetFt, 0, Math.max(0, length - opening.lengthFt));
  const width = Math.min(opening.lengthFt, length - offset);
  const ratio = (distance: number) => ({ x: a.x + (b.x - a.x) * distance / length, y: a.y + (b.y - a.y) * distance / length });
  return { start: ratio(offset), end: ratio(offset + width), midpoint: ratio(offset + width / 2), wallLength: length };
}

export function nearestWall(point: PlanPoint, document: PlanDocument) {
  let best: { wall: PlanWall; offsetFt: number; distance: number } | null = null;
  for (const wall of document.walls) {
    const a = document.nodes.find((node) => node.id === wall.a), b = document.nodes.find((node) => node.id === wall.b);
    if (!a || !b) continue;
    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
    if (!length) continue;
    const ratio = clamp(((point.x - a.x) * dx + (point.y - a.y) * dy) / (length * length), 0, 1);
    const projected = { x: a.x + dx * ratio, y: a.y + dy * ratio };
    const distance = Math.hypot(point.x - projected.x, point.y - projected.y);
    if (!best || distance < best.distance) best = { wall, offsetFt: ratio * length, distance };
  }
  return best;
}

/** Traces planar faces using directed half-edges. Positive faces are enclosed rooms; the outside face is negative. */
export function closedPlanFaces(document: PlanDocument): PlanFace[] {
  const nodes = new Map(document.nodes.map((node) => [node.id, node]));
  const adjacency = new Map<string, { to: string; wallId: string; angle: number }[]>();
  const add = (from: string, to: string, wallId: string) => {
    const a = nodes.get(from), b = nodes.get(to); if (!a || !b) return;
    const list = adjacency.get(from) ?? [];
    list.push({ to, wallId, angle: Math.atan2(b.y - a.y, b.x - a.x) }); adjacency.set(from, list);
  };
  for (const wall of document.walls) { add(wall.a, wall.b, wall.id); add(wall.b, wall.a, wall.id); }
  const visited = new Set<string>(); const faces: PlanFace[] = [];
  for (const wall of document.walls) {
    for (const [a, b] of [[wall.a, wall.b], [wall.b, wall.a]] as const) {
      const startKey = `${a}>${b}`; if (visited.has(startKey)) continue;
      let current = { a, b }; const vertexIds: string[] = [], wallIds: string[] = []; let closed = false;
      for (let step = 0; step < document.walls.length * 2 + 2; step++) {
        const key = `${current.a}>${current.b}`; if (visited.has(key)) break;
        visited.add(key); vertexIds.push(current.a);
        const edge = document.walls.find((item) => item.id === (adjacency.get(current.a)?.find((candidate) => candidate.to === current.b)?.wallId));
        if (edge) wallIds.push(edge.id);
        const origin = nodes.get(current.a), at = nodes.get(current.b); if (!origin || !at) break;
        const reverseAngle = Math.atan2(origin.y - at.y, origin.x - at.x);
        const candidates = adjacency.get(current.b) ?? [];
        const ranked = candidates.map((candidate) => ({ candidate, delta: (reverseAngle - candidate.angle + TAU) % TAU })).sort((x, y) => x.delta - y.delta);
        const nonReverse = ranked.filter(({ candidate }) => !(candidate.to === current.a && candidates.length > 1));
        const next = nonReverse[0]?.candidate ?? ranked[0]?.candidate; if (!next) break;
        current = { a: current.b, b: next.to };
        if (`${current.a}>${current.b}` === startKey) { closed = true; break; }
      }
      if (!closed || vertexIds.length < 3) continue;
      const points = vertexIds.map((id) => nodes.get(id)!).filter(Boolean);
      let twiceArea = 0, perimeterFt = 0, cx = 0, cy = 0;
      for (let i = 0; i < points.length; i++) {
        const p = points[i]!, q = points[(i + 1) % points.length]!;
        const cross = p.x * q.y - q.x * p.y; twiceArea += cross; perimeterFt += Math.hypot(q.x - p.x, q.y - p.y);
        cx += (p.x + q.x) * cross; cy += (p.y + q.y) * cross;
      }
      const signedArea = twiceArea / 2;
      if (signedArea <= 0.005) continue;
      const divisor = 6 * signedArea;
      faces.push({ nodeIds: vertexIds, wallIds, areaSqft: signedArea, perimeterFt, hasProposed: wallIds.some((id) => document.walls.find((wall) => wall.id === id)?.kind === "proposed"), centroid: { x: cx / divisor, y: cy / divisor } });
    }
  }
  return faces;
}

export function summarizePlan(document: PlanDocument): PlanSummary {
  const faces = closedPlanFaces(document).filter((face) => face.hasProposed);
  let proposedWallFt = 0, existingWallFt = 0;
  for (const wall of document.walls) {
    const length = wallLength(wall, document.nodes);
    if (wall.kind === "proposed") proposedWallFt += length; else existingWallFt += length;
  }
  return {
    addedAreaSqft: Math.round(faces.reduce((sum, face) => sum + face.areaSqft, 0) * 100) / 100,
    closedAreaCount: faces.length, proposedWallFt: Math.round(proposedWallFt * 100) / 100, existingWallFt: Math.round(existingWallFt * 100) / 100,
    doors: document.openings.filter((opening) => opening.kind === "door").length,
    windows: document.openings.filter((opening) => opening.kind === "window").length,
    garageOpenings: document.openings.filter((opening) => opening.kind === "garage").length,
  };
}

/** Validates and bounds untrusted revision JSON before it reaches the server or canvas. */
export const UNDERLAY_MIN_WIDTH_FT = 0.1;
export const UNDERLAY_MAX_WIDTH_FT = 2000;
const underlayWidthValid = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= UNDERLAY_MIN_WIDTH_FT && value <= UNDERLAY_MAX_WIDTH_FT;

/**
 * Two-point underlay calibration: width × known ÷ drawn. It resizes only the reference image, never walls.
 * Anything that cannot be applied exactly (bad points, zero span, non-finite or out-of-range result) is
 * rejected with a reason and the underlay is returned untouched; nothing is clipped into range.
 */
export function calibrateUnderlay(underlay: PlanUnderlay | null | undefined, points: readonly PlanPoint[], knownFt: number): { underlay: PlanUnderlay; error?: undefined } | { underlay?: undefined; error: string } {
  if (!underlay) return { error: "Add a reference underlay before calibrating." };
  const [a, b] = points;
  if (points.length !== 2 || !a || !b || ![a.x, a.y, b.x, b.y].every(Number.isFinite)) return { error: "Click two points on the reference underlay, then apply again." };
  if (!underlayWidthValid(underlay.widthFt) || !Number.isFinite(underlay.aspectRatio) || !(underlay.aspectRatio > 0)) return { error: "This underlay has an unusable size. Remove it and add the reference again before calibrating." };
  const height = underlay.widthFt / underlay.aspectRatio, slack = 1e-6;
  const inside = (p: PlanPoint) => p.x >= underlay.x - slack && p.x <= underlay.x + underlay.widthFt + slack && p.y >= underlay.y - slack && p.y <= underlay.y + height + slack;
  if (!inside(a) || !inside(b)) return { error: "Both calibration points must be on the reference underlay. Click the two points again." };
  if (typeof knownFt !== "number" || !Number.isFinite(knownFt) || !(knownFt > 0)) return { error: "Enter the real distance between the two points as a number of feet greater than zero." };
  const span = Math.hypot(b.x - a.x, b.y - a.y);
  if (!Number.isFinite(span) || span < 0.01) return { error: "The two points are on top of each other. Click two points that are farther apart." };
  const widthFt = underlay.widthFt * (knownFt / span);
  if (!Number.isFinite(widthFt) || widthFt < UNDERLAY_MIN_WIDTH_FT || widthFt > UNDERLAY_MAX_WIDTH_FT) {
    const shown = Number.isFinite(widthFt) ? `${widthFt.toLocaleString("en-US", { maximumFractionDigits: 2 })} ft` : "an unusable width";
    return { error: `Not applied: this would make the reference ${shown} wide (allowed ${UNDERLAY_MIN_WIDTH_FT}–${UNDERLAY_MAX_WIDTH_FT.toLocaleString("en-US")} ft). Check the known distance, or pick two points farther apart. The earlier scale is unchanged.` };
  }
  return { underlay: { ...underlay, widthFt, calibrated: true } };
}

export function normalizePlanDocument(input: unknown): PlanDocument {
  const value = (input && typeof input === "object" ? input : {}) as Partial<PlanDocument>;
  const rawNodes = Array.isArray(value.nodes) ? value.nodes.slice(0, 600) : [];
  const nodes = rawNodes.map((node) => ({ id: safeId(node?.id), x: roundInches(clamp(finite(node?.x), -10000, 10000), 0.01), y: roundInches(clamp(finite(node?.y), -10000, 10000), 0.01) })).filter((node) => node.id);
  const ids = new Set(nodes.map((node) => node.id));
  const walls = (Array.isArray(value.walls) ? value.walls.slice(0, 500) : []).map((wall) => ({ id: safeId(wall?.id), a: safeId(wall?.a), b: safeId(wall?.b), kind: wall?.kind === "existing" ? "existing" as const : "proposed" as const })).filter((wall) => wall.id && ids.has(wall.a) && ids.has(wall.b) && wall.a !== wall.b && wallLength(wall, nodes) >= 1 / 12);
  const wallIds = new Set(walls.map((wall) => wall.id));
  const openings = (Array.isArray(value.openings) ? value.openings.slice(0, 400) : []).flatMap((opening) => {
    const wall = walls.find((item) => item.id === safeId(opening?.wallId)); if (!wall) return [];
    const length = wallLength(wall, nodes), width = roundInches(clamp(finite(opening?.lengthFt, 3), 1 / 12, length), 0.01);
    const offset = roundInches(clamp(finite(opening?.offsetFt), 0, Math.max(0, length - width)), 0.01);
    return [{ id: safeId(opening.id), wallId: wall.id, offsetFt: offset, lengthFt: width, kind: (["door", "window", "garage"] as const).includes(opening.kind) ? opening.kind : "door" as const,
      ...(opening.style === "french" || opening.style === "standard" ? { style: opening.style } : {}),
      ...(Number.isFinite(Number(opening.heightFt)) && opening.heightFt ? { heightFt: roundInches(clamp(finite(opening.heightFt), 1, 12), 0.01) } : {}),
      ...(Number.isFinite(Number(opening.sillFt)) && opening.sillFt != null ? { sillFt: roundInches(clamp(finite(opening.sillFt), 0, 8), 0.01) } : {}) }];
  }).filter((opening) => opening.id && wallIds.has(opening.wallId));
  const rawUnderlay = value.underlay;
  const underlay = rawUnderlay && safeId(rawUnderlay.fileId) ? {
    fileId: safeId(rawUnderlay.fileId), name: String(rawUnderlay.name ?? "Reference").slice(0, 200), x: finite(rawUnderlay.x), y: finite(rawUnderlay.y),
    widthFt: clamp(finite(rawUnderlay.widthFt, 40), UNDERLAY_MIN_WIDTH_FT, UNDERLAY_MAX_WIDTH_FT), aspectRatio: clamp(finite(rawUnderlay.aspectRatio, 1.4), 0.05, 20), opacity: clamp(finite(rawUnderlay.opacity, 0.35), 0.05, 1),
    // A width that had to be defaulted or clipped is not the width that was calibrated, so it cannot stay verified.
    calibrated: rawUnderlay.calibrated === true && underlayWidthValid(rawUnderlay.widthFt),
  } : null;
  const labels = (Array.isArray(value.labels) ? value.labels.slice(0, 60) : []).map((label) => ({ id: safeId(label?.id), x: roundInches(clamp(finite(label?.x), -10000, 10000), 0.01), y: roundInches(clamp(finite(label?.y), -10000, 10000), 0.01), text: String(label?.text ?? "").slice(0, 60), detail: String(label?.detail ?? "").slice(0, 80) })).filter((label) => label.id && label.text);
  const rawConcept = value.concept as Partial<PlanConcept> | null | undefined;
  const programJson = rawConcept?.program && typeof rawConcept.program === "object" ? JSON.stringify(rawConcept.program) : "";
  const concept: PlanConcept | null = rawConcept && rawConcept.source === "stormy" && programJson && programJson.length < 20000 ? {
    source: "stormy", program: JSON.parse(programJson), assumptions: (Array.isArray(rawConcept.assumptions) ? rawConcept.assumptions : []).slice(0, 20).map((item) => String(item).slice(0, 240)),
    fingerprint: String(rawConcept.fingerprint ?? "").slice(0, 40), computedLivingSqft: finite(rawConcept.computedLivingSqft), garageSqft: finite(rawConcept.garageSqft), generatedAt: String(rawConcept.generatedAt ?? "").slice(0, 40),
  } : null;
  const front = (["bottom", "right", "top", "left"] as const).find((edge) => edge === value.front) ?? null;
  const additions = normalizeAdditions(value.additions, wallIds, new Set(openings.map((o) => o.id)), ids);
  const trades = normalizeTrades(value.trades);
  return { nodes, walls, openings, underlay, labels, concept, front, additions, ...(trades ? { trades } : {}), gridInches: [1, 3, 6, 12].includes(Number(value.gridInches)) ? Number(value.gridInches) : 3, orthogonalSnap: value.orthogonalSnap !== false };
}

export function planBounds(document: PlanDocument) {
  if (!document.nodes.length) return { minX: 0, minY: 0, maxX: 40, maxY: 30, width: 40, height: 30 };
  const xs = document.nodes.map((node) => node.x), ys = document.nodes.map((node) => node.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  return { minX, minY, maxX, maxY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
}

function normalizeAdditions(input: unknown, wallIds: Set<string>, openingIds: Set<string>, nodeIds: Set<string>): PlanAddition[] {
  if (!Array.isArray(input)) return [];
  const types = ["garage", "room", "pergola", "shed"] as const, sides = ["front", "back", "left", "right"] as const;
  return input.slice(0, 30).flatMap((raw): PlanAddition[] => {
    const a = (raw && typeof raw === "object" ? raw : {}) as Partial<PlanAddition>;
    const type = types.find((t) => t === a.type), side = sides.find((t) => t === a.side), id = safeId(a.id);
    const f = a.footprint; if (!type || !side || !id || !f) return [];
    const num = (v: unknown, lo: number, hi: number, d = 0) => roundInches(clamp(finite(v, d), lo, hi), 0.01);
    const strs = (v: unknown, keep: Set<string> | null) => (Array.isArray(v) ? v : []).slice(0, 40).map(safeId).filter((x) => x && (!keep || keep.has(x)));
    return [{ id, type, side, attachment: a.attachment === "attached" ? "attached" : "detached", widthFt: num(a.widthFt, 1, 200), depthFt: num(a.depthFt, 1, 200), heightFt: a.heightFt == null ? null : num(a.heightFt, 1, 40), offsetFt: num(a.offsetFt, -10000, 10000), gapFt: num(a.gapFt, 0, 500), dimensionSource: "user_confirmed",
      footprint: { x: num(f.x, -10000, 10000), y: num(f.y, -10000, 10000), w: num(f.w, 0, 500), h: num(f.h, 0, 500) },
      nodeIds: strs(a.nodeIds, nodeIds), wallIds: strs(a.wallIds, wallIds), openingIds: strs(a.openingIds, openingIds),
      posts: (Array.isArray(a.posts) ? a.posts : []).slice(0, 60).map((p) => ({ id: safeId(p?.id), x: num(p?.x, -10000, 10000), y: num(p?.y, -10000, 10000) })).filter((p) => p.id),
      request: String(a.request ?? "").slice(0, 400), photoFileIds: strs(a.photoFileIds, null).slice(0, 8), conceptFileId: a.conceptFileId ? safeId(a.conceptFileId) || null : null, createdAt: String(a.createdAt ?? "").slice(0, 40) }];
  });
}

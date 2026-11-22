/**
 * Orientation, exterior-window placement and derived views (front elevation, conceptual 3D)
 * for Plan Builder documents. Pure functions; all views are computed from the same plan
 * walls/openings so they stay in sync with every edit. Tested in plan-views.test.ts.
 */
import { closedPlanFaces, formatFeetInches, openingOnWall, planBounds, wallLength, type OpeningStyle, type PlanDocument, type PlanEdge, type PlanOpening, type PlanWall } from "./concept-plan";

export type RelativeSide = "front" | "back" | "left" | "right";
const EDGES: PlanEdge[] = ["bottom", "right", "top", "left"];
const EPS = 1e-6;

/** Assumptions shared by the elevation and 3D views (shown to users). */
export const VIEW_ASSUMPTIONS = { wallHeightFt: 9, roofPitch: 6 / 12, overhangFt: 1, doorHeightFt: 6 + 8 / 12, garageDoorHeightFt: 7, windowSillFt: 3, windowHeightFt: 4, frenchSillFt: 1.5, frenchHeightFt: 6 };

/** Maps a side seen from the street ("left" = the viewer's left) to a drawing edge. */
export function edgeFor(front: PlanEdge, side: RelativeSide): PlanEdge {
  const f = EDGES.indexOf(front);
  return EDGES[(f + { front: 0, right: 1, back: 2, left: 3 }[side]) % 4]!;
}

/** Walls lying on the outermost line of one edge of the drawing. */
export function edgeWalls(document: PlanDocument, edge: PlanEdge): PlanWall[] {
  const b = planBounds(document); const nodes = new Map(document.nodes.map((n) => [n.id, n]));
  return document.walls.filter((w) => {
    const a = nodes.get(w.a), c = nodes.get(w.b); if (!a || !c) return false;
    if (edge === "bottom") return Math.abs(a.y - b.minY) < EPS && Math.abs(c.y - b.minY) < EPS;
    if (edge === "top") return Math.abs(a.y - b.maxY) < EPS && Math.abs(c.y - b.maxY) < EPS;
    if (edge === "left") return Math.abs(a.x - b.minX) < EPS && Math.abs(c.x - b.minX) < EPS;
    return Math.abs(a.x - b.maxX) < EPS && Math.abs(c.x - b.maxX) < EPS;
  });
}

/**
 * Front of house: an explicit choice wins. Otherwise use the marked entry only when it is
 * unambiguous — exactly one edge carries outside doors. Returns null when the user must choose.
 */
export function resolveFront(document: PlanDocument): { edge: PlanEdge | null; source: "chosen" | "entry" | "unknown"; reason?: string } {
  if (document.front) return { edge: document.front, source: "chosen" };
  if (!document.walls.length) return { edge: null, source: "unknown", reason: "Draw the outside walls first." };
  const withDoor = EDGES.filter((edge) => { const ids = new Set(edgeWalls(document, edge).map((w) => w.id)); return document.openings.some((o) => o.kind === "door" && ids.has(o.wallId)); });
  if (withDoor.length === 1) return { edge: withDoor[0]!, source: "entry" };
  return { edge: null, source: "unknown", reason: withDoor.length ? "Outside doors sit on more than one side, so the front is ambiguous." : "No outside entry door is marked." };
}

export const WINDOW_SPEC: Record<OpeningStyle, { width: number; height: number; sill: number; label: string }> = {
  french: { width: 5, height: VIEW_ASSUMPTIONS.frenchHeightFt, sill: VIEW_ASSUMPTIONS.frenchSillFt, label: "French window" },
  standard: { width: 3, height: VIEW_ASSUMPTIONS.windowHeightFt, sill: VIEW_ASSUMPTIONS.windowSillFt, label: "Window" },
};
export const CORNER_CLEARANCE = 1.5, OPENING_CLEARANCE = 1;

export type WindowPlacement = { added: PlanOpening[]; placed: string[]; skipped: string[] };

/**
 * Places windows on the exterior wall segments of one side. Each segment gets a symmetric
 * pair about its centre when both fit, otherwise one centred window, always clear of corners,
 * doors and existing openings. Garage fronts are skipped. Never moves existing openings.
 */
export function placeWindows(document: PlanDocument, side: RelativeSide, style: OpeningStyle, count = 0, roomName?: (wall: PlanWall) => string | null): WindowPlacement & { error?: string } {
  const front = resolveFront(document);
  if (!front.edge) return { added: [], placed: [], skipped: [], error: `Mark which side is the front of the house first. ${front.reason ?? ""}`.trim() };
  const edge = edgeFor(front.edge, side), spec = WINDOW_SPEC[style];
  const max = count > 0 ? Math.min(count, 12) : 12;
  const added: PlanOpening[] = [], placed: string[] = [], skipped: string[] = [];
  const walls = edgeWalls(document, edge).sort((a, b) => wallLength(b, document.nodes) - wallLength(a, document.nodes));
  const centreOut: { wall: PlanWall; offsets: number[]; name: string }[] = [];
  for (const wall of walls) {
    const len = wallLength(wall, document.nodes), name = roomName?.(wall) ?? `${formatFeetInches(len)} ${side} wall`;
    const existing = document.openings.filter((o) => o.wallId === wall.id);
    if (existing.some((o) => o.kind === "garage")) { skipped.push(`${name}: garage front`); continue; }
    const blocked = existing.map((o) => [o.offsetFt - OPENING_CLEARANCE, o.offsetFt + o.lengthFt + OPENING_CLEARANCE] as const);
    const fits = (start: number) => start >= CORNER_CLEARANCE - EPS && start + spec.width <= len - CORNER_CLEARANCE + EPS && !blocked.some(([lo, hi]) => start < hi - EPS && start + spec.width > lo + EPS);
    const mid = len / 2, gap = 2;
    const pair = [mid - gap / 2 - spec.width, mid + gap / 2];
    // A front door gets a matching window on each side; otherwise a centred pair on long walls.
    const doors = existing.filter((o) => o.kind === "door");
    if (doors.length === 1) { const d = doors[0]!; const flank = [d.offsetFt - OPENING_CLEARANCE - 0.5 - spec.width, d.offsetFt + d.lengthFt + OPENING_CLEARANCE + 0.5]; if (flank.every(fits)) { centreOut.push({ wall, offsets: flank, name }); continue; } }
    if (pair.every(fits) && len >= 2 * spec.width + gap + 2 * CORNER_CLEARANCE + 4) { centreOut.push({ wall, offsets: pair, name }); continue; }
    if (fits(mid - spec.width / 2)) { centreOut.push({ wall, offsets: [mid - spec.width / 2], name }); continue; }
    // Slide to the widest free stretch rather than overlapping a door.
    let best: number | null = null;
    for (let s = CORNER_CLEARANCE; s + spec.width <= len - CORNER_CLEARANCE + EPS; s += 0.25) if (fits(s) && (best === null || Math.abs(s + spec.width / 2 - mid) < Math.abs(best + spec.width / 2 - mid))) best = s;
    if (best !== null) centreOut.push({ wall, offsets: [best], name }); else skipped.push(`${name}: no clear ${formatFeetInches(spec.width)} space away from corners and doors`);
  }
  const existing = (wall: PlanWall) => document.openings.filter((o) => o.wallId === wall.id);
  for (const { wall, offsets, name } of centreOut) {
    if (added.length + offsets.length > max) { if (added.length < max && offsets.length === 2) offsets.splice(1); else { skipped.push(`${name}: over the requested count`); continue; } }
    offsets.forEach((offset, i) => {
      const q = Math.round(offset * 4) / 4;
      added.push({ id: `WN-${style}-${wall.id}-${i}`.slice(0, 100), wallId: wall.id, offsetFt: q, lengthFt: spec.width, kind: "window", style, heightFt: spec.height, sillFt: spec.sill });
    });
    placed.push(`${offsets.length === 2 ? (existing(wall).some((o) => o.kind === "door") ? "Symmetric pair (flanking the door) of " : "Symmetric pair of ") : ""}${spec.label}${offsets.length === 2 ? "s" : ""} ${formatFeetInches(spec.width)} wide on ${name}`);
  }
  return { added, placed, skipped };
}

// ---------- Front elevation ----------
export type ElevationOpening = { id: string; kind: PlanOpening["kind"]; style: OpeningStyle; u1: number; u2: number; bottom: number; top: number };
export type ElevationModel = { edge: PlanEdge; width: number; wallHeight: number; ridgeHeight: number; roofInset: number; segments: { u1: number; u2: number }[]; openings: ElevationOpening[] };

export function openingHeights(o: PlanOpening, wallHeightFt = VIEW_ASSUMPTIONS.wallHeightFt) {
  const A = VIEW_ASSUMPTIONS;
  if (o.kind === "door") return { bottom: 0, top: A.doorHeightFt };
  if (o.kind === "garage") return { bottom: 0, top: A.garageDoorHeightFt };
  const spec = WINDOW_SPEC[o.style ?? "standard"];
  const sill = o.sillFt ?? spec.sill; return { bottom: sill, top: Math.min(wallHeightFt - 0.5, sill + (o.heightFt ?? spec.height)) };
}

/** Front elevation projected along the front edge, viewer's left at u = 0. */
export function frontElevation(document: PlanDocument, edge: PlanEdge, wallHeightFt = VIEW_ASSUMPTIONS.wallHeightFt): ElevationModel {
  const b = planBounds(document); const A = VIEW_ASSUMPTIONS;
  const horizontal = edge === "bottom" || edge === "top";
  const reverse = edge === "top" || edge === "right"; // viewer's left is the max coordinate on these edges
  const lo = horizontal ? b.minX : b.minY, hi = horizontal ? b.maxX : b.maxY, width = hi - lo;
  const proj = (p: { x: number; y: number }) => { const v = (horizontal ? p.x : p.y) - lo; return reverse ? width - v : v; };
  const walls = edgeWalls(document, edge); const nodes = new Map(document.nodes.map((n) => [n.id, n]));
  const segments = walls.map((w) => { const a = proj(nodes.get(w.a)!), c = proj(nodes.get(w.b)!); return { u1: Math.min(a, c), u2: Math.max(a, c) }; });
  const openings: ElevationOpening[] = [];
  for (const o of document.openings) {
    const wall = walls.find((w) => w.id === o.wallId); if (!wall) continue;
    const placed = openingOnWall(o, wall, document.nodes); if (!placed) continue;
    const a = proj(placed.start), c = proj(placed.end);
    openings.push({ id: o.id, kind: o.kind, style: o.style ?? "standard", u1: Math.min(a, c), u2: Math.max(a, c), ...openingHeights(o, wallHeightFt) });
  }
  const depth = horizontal ? b.height : b.width;
  // Hip roof assumption: ridge rises half the shorter plan dimension × pitch.
  const ridgeHeight = wallHeightFt + Math.min(depth, width) / 2 * A.roofPitch;
  return { edge, width, wallHeight: wallHeightFt, ridgeHeight, roofInset: Math.min(depth, width) / 2, segments, openings };
}

// ---------- Conceptual 3D ----------
export type Face3D = { pts: [number, number, number][]; kind: "wall" | "roof" | "door" | "window" | "garage"; french?: boolean; depth: number; shade: number };

/** Builds wall prisms, opening panels and a hip roof, rotated by yaw/pitch degrees and projected orthographically. */
export function conceptual3D(document: PlanDocument, yawDeg: number, tiltDeg = 30, front: PlanEdge = "bottom", options: { wallHeightFt?: number; baseElevationFt?: number; includeRoof?: boolean; includeOpenings?: boolean; bounds?: ReturnType<typeof planBounds> } = {}) {
  const A = VIEW_ASSUMPTIONS; const b = options.bounds ?? planBounds(document);
  const wallHeight = options.wallHeightFt ?? A.wallHeightFt, base = options.baseElevationFt ?? 0;
  const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
  const frontAngle = { bottom: 0, right: 90, top: 180, left: 270 }[front];
  const yaw = (yawDeg + frontAngle) * Math.PI / 180, tilt = tiltDeg * Math.PI / 180;
  const project = ([x, y, z]: [number, number, number]) => {
    const dx = x - cx, dy = y - cy;
    const rx = dx * Math.cos(yaw) + dy * Math.sin(yaw), ry = -dx * Math.sin(yaw) + dy * Math.cos(yaw); // ry: depth away from viewer
    return { x: rx, y: -(z * Math.cos(tilt) + ry * Math.sin(tilt)), depth: ry * Math.cos(tilt) - z * Math.sin(tilt) };
  };
  const faces: Face3D[] = []; const nodes = new Map(document.nodes.map((n) => [n.id, n]));
  const push = (pts: [number, number, number][], kind: Face3D["kind"], extra: Partial<Face3D> = {}) => {
    const pr = pts.map(project); const depth = pr.reduce((s, p) => s + p.depth, 0) / pr.length;
    faces.push({ pts, kind, depth, shade: 0, ...extra });
  };
  // Only exterior walls (bordering one closed room) are drawn; interior walls sit under the roof.
  const uses = new Map<string, number>(); for (const f of closedPlanFaces(document)) for (const id of f.wallIds) uses.set(id, (uses.get(id) ?? 0) + 1);
  const exterior = document.walls.filter((w) => (uses.get(w.id) ?? 0) <= 1);
  for (const w of exterior) {
    const a = nodes.get(w.a), c = nodes.get(w.b); if (!a || !c) continue;
    const len = Math.hypot(c.x - a.x, c.y - a.y); const nx = -(c.y - a.y) / len, ny = (c.x - a.x) / len;
    const shade = Math.abs(nx * Math.sin(yaw) - ny * Math.cos(yaw));
    push([[a.x, a.y, base], [c.x, c.y, base], [c.x, c.y, base + wallHeight], [a.x, a.y, base + wallHeight]], "wall", { shade });
    const wallDepth = faces[faces.length - 1]!.depth;
    for (const o of options.includeOpenings === false ? [] : document.openings.filter((item) => item.wallId === w.id)) {
      const placed = openingOnWall(o, w, document.nodes); if (!placed) continue; const rawHeight = openingHeights(o, wallHeight), h = { bottom: rawHeight.bottom + base, top: rawHeight.top + base };
      // Nudge panels just outside the wall plane so they draw on top of it.
      const off = 0.06, sx = placed.start.x, sy = placed.start.y, ex = placed.end.x, ey = placed.end.y;
      const mx = (sx + ex) / 2, my = (sy + ey) / 2; const sgn = (mx - cx) * nx + (my - cy) * ny >= 0 ? 1 : -1; // outward face only
      push([[sx + nx * off * sgn, sy + ny * off * sgn, h.bottom], [ex + nx * off * sgn, ey + ny * off * sgn, h.bottom], [ex + nx * off * sgn, ey + ny * off * sgn, h.top], [sx + nx * off * sgn, sy + ny * off * sgn, h.top]], o.kind, { french: o.style === "french" });
      faces[faces.length - 1]!.depth = wallDepth - 1e-4; // always painted right after its own wall
    }
  }
  // Hip roof over the drawing's bounding rectangle (concept assumption).
  const o = A.overhangFt, z = base + wallHeight, run = Math.min(b.width, b.height) / 2, rz = z + run * A.roofPitch;
  const x0 = b.minX - o, x1 = b.maxX + o, y0 = b.minY - o, y1 = b.maxY + o;
  const r1: [number, number, number] = b.width >= b.height ? [b.minX + run, cy, rz] : [cx, b.minY + run, rz];
  const r2: [number, number, number] = b.width >= b.height ? [b.maxX - run, cy, rz] : [cx, b.maxY - run, rz];
  if (options.includeRoof !== false && b.width >= b.height) {
    push([[x0, y0, z], [x1, y0, z], r2, r1], "roof", { shade: 0.85 }); push([[x1, y1, z], [x0, y1, z], r1, r2], "roof", { shade: 0.6 });
    push([[x0, y1, z], [x0, y0, z], r1], "roof", { shade: 0.7 }); push([[x1, y0, z], [x1, y1, z], r2], "roof", { shade: 0.75 });
  } else if (options.includeRoof !== false) {
    push([[x0, y0, z], [x1, y0, z], r1], "roof", { shade: 0.85 }); push([[x1, y1, z], [x0, y1, z], r2], "roof", { shade: 0.6 });
    push([[x0, y1, z], [x0, y0, z], r1, r2], "roof", { shade: 0.7 }); push([[x1, y0, z], [x1, y1, z], r2, r1], "roof", { shade: 0.75 });
  }
  faces.sort((p, q) => q.depth - p.depth);
  return { faces: faces.map((f) => ({ ...f, projected: f.pts.map(project) })), ridgeHeight: rz };
}

/** Names a wall after the nearest room label (Draft with Stormy plans), or null for unlabeled drawings. */
export function labelRoomName(document: PlanDocument) {
  const nodes = new Map(document.nodes.map((n) => [n.id, n]));
  return (wall: PlanWall) => {
    const a = nodes.get(wall.a), b = nodes.get(wall.b); if (!a || !b || !document.labels?.length) return null;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const horizontal = Math.abs(a.y - b.y) < EPS;
    const within = document.labels.filter((l) => horizontal ? l.x > Math.min(a.x, b.x) && l.x < Math.max(a.x, b.x) : l.y > Math.min(a.y, b.y) && l.y < Math.max(a.y, b.y));
    const best = within.sort((p, q) => Math.hypot(p.x - mx, p.y - my) - Math.hypot(q.x - mx, q.y - my))[0];
    return best ? `${best.text} wall` : null;
  };
}

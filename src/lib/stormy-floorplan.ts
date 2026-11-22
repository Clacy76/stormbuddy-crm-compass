/**
 * Draft with Stormy — deterministic one-story concept floor plans.
 *
 * The AI only produces a typed intent (bedrooms, target area, room moves…). Every wall,
 * door and label is computed here, so the same program always yields the same geometry
 * and every result is checked for overlaps, door anchors and connectivity before it can
 * reach the editor. Pure functions; covered by stormy-floorplan.test.ts.
 */
import { placeWindows } from "./plan-views";
import { closedPlanFaces, formatFeetInches, wallLength, type ConceptProgram, type ConceptRoom, type PlanConcept, type PlanDocument, type PlanLabel, type PlanNode, type PlanOpening, type PlanWall } from "./concept-plan";

export const ROOM_KINDS = ["living", "kitchen", "dining", "pantry", "laundry", "office", "primary_bedroom", "bedroom", "primary_bath", "bath", "half_bath", "other"] as const;
export type RoomKind = (typeof ROOM_KINDS)[number];
export type Zone = "front" | "back";
export type { ConceptRoom, ConceptProgram };
export type ConceptMeta = PlanConcept;

export type CreateIntent = { kind: "create"; bedrooms: number; fullBaths: number; halfBaths: number; targetLivingSqft: number; garageCars: 0 | 1 | 2 | 3; extras: ("office" | "dining" | "pantry" | "laundry")[]; unsupported: string[]; reply: string; floor?: number };
export type EditOp =
  | { op: "move_room"; room: string; to: "front" | "back" | "left" | "right" }
  | { op: "resize_room"; room: string; factor: number }
  | { op: "add_room"; roomKind: RoomKind; name: string }
  | { op: "remove_room"; room: string }
  | { op: "rename_room"; room: string; name: string }
  | { op: "set_target"; sqft: number }
  | { op: "set_garage"; cars: 0 | 1 | 2 | 3 }
  | { op: "add_windows"; side: "front" | "back" | "left" | "right"; style: "french" | "standard"; count: number };
export type EditIntent = { kind: "edit"; ops: EditOp[]; unsupported: string[]; reply: string; floor?: number };
export type FloorIntent = { kind: "floor"; action: "add"; floor?: number; duplicate: boolean; unsupported: string[]; reply: string };
export type UnsupportedIntent = { kind: "unsupported"; unsupported: string[]; reply: string };
export type PlanIntent = CreateIntent | EditIntent | FloorIntent | UnsupportedIntent;

export const HALL_DEPTH = 4;
export const MIN_TARGET = 600, MAX_TARGET = 6000;
const BASE: Record<RoomKind, number> = { living: 380, kitchen: 220, dining: 170, pantry: 40, laundry: 60, office: 130, primary_bedroom: 240, bedroom: 150, primary_bath: 110, bath: 55, half_bath: 30, other: 120 };
const MIN_WIDTH: Record<RoomKind, number> = { living: 12, kitchen: 10, dining: 10, pantry: 5, laundry: 6, office: 9, primary_bedroom: 12, bedroom: 10, primary_bath: 7, bath: 5, half_bath: 4, other: 8 };
const FRONT_ORDER: RoomKind[] = ["laundry", "kitchen", "pantry", "dining", "living", "office", "half_bath", "other"];
const BACK_ORDER: RoomKind[] = ["bedroom", "bath", "primary_bath", "primary_bedroom"];
export const LABEL: Record<RoomKind, string> = { living: "Living room", kitchen: "Kitchen", dining: "Dining", pantry: "Pantry", laundry: "Laundry / mudroom", office: "Office", primary_bedroom: "Primary bedroom", bedroom: "Bedroom", primary_bath: "Primary bath", bath: "Bath", half_bath: "Half bath", other: "Room" };

const q = (v: number) => Math.round(v * 4) / 4; // quarter-foot (3") grid
const clampInt = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number.isFinite(v) ? v : lo)));
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function programFromCreate(intent: CreateIntent): ConceptProgram {
  const bedrooms = clampInt(intent.bedrooms, 1, 6), full = clampInt(intent.fullBaths, 1, 5), half = clampInt(intent.halfBaths, 0, 2);
  const rooms: Omit<ConceptRoom, "order">[] = [
    { id: "living", name: LABEL.living, kind: "living", zone: "front", weight: BASE.living },
    { id: "kitchen", name: LABEL.kitchen, kind: "kitchen", zone: "front", weight: BASE.kitchen },
  ];
  const extras = new Set(intent.extras);
  for (const k of ["dining", "pantry", "laundry", "office"] as const) if (extras.has(k) || (k !== "office")) rooms.push({ id: k, name: LABEL[k], kind: k, zone: "front", weight: BASE[k] });
  rooms.push({ id: "primary_bedroom", name: LABEL.primary_bedroom, kind: "primary_bedroom", zone: "back", weight: BASE.primary_bedroom });
  rooms.push({ id: "primary_bath", name: LABEL.primary_bath, kind: "primary_bath", zone: "back", weight: BASE.primary_bath });
  for (let i = 2; i <= bedrooms; i++) rooms.push({ id: `bedroom_${i}`, name: `Bedroom ${i}`, kind: "bedroom", zone: "back", weight: BASE.bedroom });
  for (let i = 2; i <= full; i++) rooms.push({ id: `bath_${i}`, name: full > 2 ? `Bath ${i}` : "Bath", kind: "bath", zone: "back", weight: BASE.bath });
  for (let i = 1; i <= half; i++) rooms.push({ id: `half_bath_${i}`, name: "Half bath", kind: "half_bath", zone: "front", weight: BASE.half_bath });
  return orderRooms({ version: 1, stories: 1, targetLivingSqft: clampInt(intent.targetLivingSqft, MIN_TARGET, MAX_TARGET), garageCars: clampInt(intent.garageCars, 0, 3) as 0 | 1 | 2 | 3, rooms: rooms.map((r) => ({ ...r, order: 0 })) });
}

function orderRooms(program: ConceptProgram): ConceptProgram {
  const rank = (r: ConceptRoom) => { const list = r.zone === "front" ? FRONT_ORDER : BACK_ORDER; const i = list.indexOf(r.kind); return i < 0 ? list.length : i; };
  const rooms = [...program.rooms];
  for (const zone of ["front", "back"] as const) {
    rooms.filter((r) => r.zone === zone).sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id)).forEach((r, i) => { r.order = i; });
  }
  return { ...program, rooms };
}

/** Resolves a spoken room reference ("the primary", "pantry", "bedroom 3") to one room, or null. */
export function findRoom(program: ConceptProgram, ref: string): ConceptRoom | null {
  const n = norm(ref).replace(/\b(the|room)\b/g, "").replace(/\bmaster\b/g, "primary").replace(/\s+/g, " ").trim();
  if (!n) return null;
  const exact = program.rooms.filter((r) => norm(r.name) === n || norm(r.id) === n || norm(r.kind) === n);
  if (exact.length === 1) return exact[0]!;
  const partial = program.rooms.filter((r) => norm(r.name).includes(n) || n.includes(norm(r.name)));
  if (partial.length === 1) return partial[0]!;
  if (/primary (bed|suite)?$/.test(n) || n === "primary") return program.rooms.find((r) => r.kind === "primary_bedroom") ?? null;
  return null;
}

/** Applies edits deterministically. Anything it cannot honour is returned as a plain-language problem, never guessed. */
export function applyEdits(program: ConceptProgram, ops: EditOp[]): { program: ConceptProgram; applied: string[]; problems: string[] } {
  let next: ConceptProgram = { ...program, rooms: program.rooms.map((r) => ({ ...r })) };
  const applied: string[] = [], problems: string[] = [];
  for (const op of ops.slice(0, 12)) {
    if (op.op === "set_target") { const v = clampInt(op.sqft, MIN_TARGET, MAX_TARGET); if (v !== Math.round(op.sqft)) problems.push(`Target area must be ${MIN_TARGET}–${MAX_TARGET} sq ft for a one-story concept; used ${v}.`); next.targetLivingSqft = v; applied.push(`Target living area set to ${v} sq ft`); continue; }
    if (op.op === "set_garage") { next.garageCars = clampInt(op.cars, 0, 3) as 0 | 1 | 2 | 3; applied.push(next.garageCars ? `${next.garageCars}-car garage` : "Garage removed"); continue; }
    if (op.op === "add_windows") {
      const count = clampInt(Number(op.count), 0, 12);
      next.windows = [...(next.windows ?? []).filter((w) => !(w.side === op.side && w.style === op.style)), { side: op.side, style: op.style === "french" ? "french" : "standard", count }];
      applied.push(`${op.style === "french" ? "French windows" : "Windows"} requested on the ${op.side}`); continue;
    }
    if (op.op === "add_room") {
      if (next.rooms.length >= 16) { problems.push("A concept sketch holds at most 16 rooms."); continue; }
      const kind = (ROOM_KINDS as readonly string[]).includes(op.roomKind) ? op.roomKind : "other";
      const zone: Zone = ["primary_bedroom", "bedroom", "primary_bath", "bath"].includes(kind) ? "back" : "front";
      let id = kind as string, i = 2; while (next.rooms.some((r) => r.id === id)) id = `${kind}_${i++}`;
      const name = (op.name || LABEL[kind]).trim().slice(0, 40) || LABEL[kind];
      next.rooms.push({ id, name, kind, zone, weight: BASE[kind], order: 999 }); next = orderRooms(next); applied.push(`Added ${name}`); continue;
    }
    const room = findRoom(next, op.room);
    if (!room) { problems.push(`I couldn't tell which room "${op.room}" means. Rooms: ${next.rooms.map((r) => r.name).join(", ")}.`); continue; }
    if (op.op === "remove_room") {
      if (["living", "kitchen"].includes(room.kind)) { problems.push(`${room.name} stays in every concept house.`); continue; }
      next.rooms = next.rooms.filter((r) => r.id !== room.id); next = orderRooms(next); applied.push(`Removed ${room.name}`); continue;
    }
    if (op.op === "rename_room") { const name = op.name.trim().slice(0, 40); if (!name) { problems.push("A room needs a name."); continue; } applied.push(`Renamed ${room.name} to ${name}`); room.name = name; continue; }
    if (op.op === "resize_room") {
      const f = Number(op.factor);
      if (!Number.isFinite(f) || f <= 0) { problems.push(`Size change for ${room.name} was unclear.`); continue; }
      const factor = Math.max(0.5, Math.min(2.5, f)); if (factor !== f) problems.push(`Size changes are limited to 50%–250% per step; ${room.name} used ${Math.round(factor * 100)}%.`);
      room.weight = Math.round(room.weight * factor); applied.push(`${room.name} ${factor >= 1 ? "enlarged" : "reduced"} (other rooms rebalance to keep the target area)`); continue;
    }
    if (op.op === "move_room") {
      const zoneRooms = () => next.rooms.filter((r) => r.zone === room.zone).sort((a, b) => a.order - b.order);
      if (op.to === "front" || op.to === "back") {
        if (room.zone === op.to) { problems.push(`${room.name} is already at the ${op.to}; nothing to move.`); continue; }
        room.zone = op.to; room.order = op.to === "back" ? 999 : -1;
        zoneRooms().forEach((r, i) => { r.order = i; }); next.rooms.filter((r) => r.zone !== op.to).sort((a, b) => a.order - b.order).forEach((r, i) => { r.order = i; });
        applied.push(`Moved ${room.name} to the ${op.to} of the house`); continue;
      }
      const list = zoneRooms(); const without = list.filter((r) => r.id !== room.id);
      const ordered = op.to === "left" ? [room, ...without] : [...without, room]; ordered.forEach((r, i) => { r.order = i; });
      applied.push(`Moved ${room.name} to the ${op.to} side`); continue;
    }
  }
  if (!next.rooms.some((r) => r.zone === "front") || !next.rooms.some((r) => r.zone === "back")) {
    return { program, applied: [], problems: [...problems, "This layout keeps rooms on both sides of the central hall; that change would leave one side empty, so nothing was changed."] };
  }
  return { program: next, applied, problems };
}

export type Rect = { id: string; name: string; kind: RoomKind | "hall" | "garage"; x: number; y: number; w: number; h: number };
export type ConceptLayout = { rects: Rect[]; width: number; depth: number; livingSqft: number; garageSqft: number; assumptions: string[] };

function splitRow(rooms: ConceptRoom[], width: number, totalWeight: number): number[] {
  const mins = rooms.map((r) => MIN_WIDTH[r.kind]); const minSum = mins.reduce((a, b) => a + b, 0);
  if (minSum > width) throw new Error(`Too many rooms on one side for a ${formatFeetInches(width)} wide house. Remove a room or raise the target area.`);
  let widths = rooms.map((r) => width * r.weight / totalWeight);
  for (let pass = 0; pass < rooms.length; pass++) {
    const fixed = widths.map((w, i) => w < mins[i]!);
    if (!fixed.some(Boolean)) break;
    const fixedSum = widths.reduce((s, w, i) => s + (fixed[i] ? mins[i]! : 0), 0);
    const freeWeight = rooms.reduce((s, r, i) => s + (fixed[i] ? 0 : r.weight), 0);
    widths = rooms.map((r, i) => fixed[i] ? mins[i]! : (width - fixedSum) * r.weight / freeWeight);
  }
  const rounded = widths.map(q); rounded[rounded.length - 1] = q(width - rounded.slice(0, -1).reduce((a, b) => a + b, 0));
  return rounded;
}

/** Packs the program into front rooms · central hall · back rooms, with an attached garage on the left. */
export function layoutProgram(program: ConceptProgram): ConceptLayout {
  const target = program.targetLivingSqft;
  const front = program.rooms.filter((r) => r.zone === "front").sort((a, b) => a.order - b.order);
  const back = program.rooms.filter((r) => r.zone === "back").sort((a, b) => a.order - b.order);
  const minRow = (rooms: ConceptRoom[]) => rooms.reduce((s, r) => s + MIN_WIDTH[r.kind], 0);
  // Widen a narrow house just enough to fit each side's minimum room widths.
  const width = q(Math.max(Math.sqrt(target * 1.8), minRow(front), minRow(back)));
  const totalWeight = program.rooms.reduce((s, r) => s + r.weight, 0);
  const roomArea = target - width * HALL_DEPTH;
  const fw = front.reduce((s, r) => s + r.weight, 0), bw = back.reduce((s, r) => s + r.weight, 0);
  const frontDepth = q(roomArea * fw / totalWeight / width), backDepth = q(roomArea * bw / totalWeight / width);
  if (frontDepth < 8 || backDepth < 8) throw new Error("One side of the house would be shallower than 8 ft. Rebalance the rooms or change the target area.");
  const rects: Rect[] = [];
  let x = 0; splitRow(front, width, fw).forEach((w, i) => { const r = front[i]!; rects.push({ id: r.id, name: r.name, kind: r.kind, x, y: 0, w, h: frontDepth }); x = q(x + w); });
  rects.push({ id: "hall", name: "Hall", kind: "hall", x: 0, y: frontDepth, w: width, h: HALL_DEPTH });
  x = 0; splitRow(back, width, bw).forEach((w, i) => { const r = back[i]!; rects.push({ id: r.id, name: r.name, kind: r.kind, x, y: q(frontDepth + HALL_DEPTH), w, h: backDepth }); x = q(x + w); });
  const depth = q(frontDepth + HALL_DEPTH + backDepth), livingSqft = Math.round(width * depth * 100) / 100;
  let garageSqft = 0;
  if (program.garageCars) {
    const gw = [0, 12, 22, 32][program.garageCars]!, gd = program.garageCars === 3 ? 24 : 22;
    rects.push({ id: "garage", name: `${program.garageCars}-car garage`, kind: "garage", x: -gw, y: 0, w: gw, h: gd }); garageSqft = gw * gd;
  }
  const assumptions = [
    `One-story concept · target ${target.toLocaleString()} sq ft heated living area`,
    `Computed living area ${livingSqft.toLocaleString()} sq ft (${formatFeetInches(width)} × ${formatFeetInches(depth)} outside wall lines, includes the ${HALL_DEPTH} ft hall)`,
    program.garageCars ? `Attached ${program.garageCars}-car garage counted separately: ${garageSqft} sq ft, not living area` : "No garage",
    "Dining, pantry and laundry are included by default; office only when asked",
    "Front of house is the bottom edge of the canvas (street side); bedrooms default to the back",
    "Wall thickness is not modeled — dimensions run along wall center lines",
    "Room sizes are proportional allowances, not code-checked; verify egress, structure and setbacks",
  ];
  return { rects, width, depth, livingSqft, garageSqft, assumptions };
}

// ---------- geometry ----------
const nodeId = (x: number, y: number) => `S${Math.round(x * 4)}_${Math.round(y * 4)}`;
type Seg = { a: string; b: string; ax: number; ay: number; bx: number; by: number; id: string };

function buildWalls(rects: Rect[]) {
  const points = new Map<string, PlanNode>();
  const addPoint = (x: number, y: number) => { const id = nodeId(x, y); if (!points.has(id)) points.set(id, { id, x, y }); };
  for (const r of rects) { addPoint(r.x, r.y); addPoint(r.x + r.w, r.y); addPoint(r.x + r.w, r.y + r.h); addPoint(r.x, r.y + r.h); }
  const segs = new Map<string, Seg>();
  const edges = (r: Rect) => [[r.x, r.y, r.x + r.w, r.y], [r.x + r.w, r.y, r.x + r.w, r.y + r.h], [r.x, r.y + r.h, r.x + r.w, r.y + r.h], [r.x, r.y, r.x, r.y + r.h]] as const;
  for (const r of rects) for (const [x1, y1, x2, y2] of edges(r)) {
    const horizontal = y1 === y2;
    const on = [...points.values()].filter((p) => horizontal ? Math.abs(p.y - y1) < 1e-6 && p.x >= x1 - 1e-6 && p.x <= x2 + 1e-6 : Math.abs(p.x - x1) < 1e-6 && p.y >= y1 - 1e-6 && p.y <= y2 + 1e-6)
      .sort((p, s) => horizontal ? p.x - s.x : p.y - s.y);
    for (let i = 0; i + 1 < on.length; i++) {
      const p = on[i]!, s = on[i + 1]!; const id = `W${p.id}-${s.id}`;
      if (!segs.has(id)) segs.set(id, { a: p.id, b: s.id, ax: p.x, ay: p.y, bx: s.x, by: s.y, id });
    }
  }
  return { nodes: [...points.values()], segs: [...segs.values()] };
}

/** Places an opening of `width` on the line between (from,to) along a fixed axis coordinate, inside wall segments. */
function placeOnLine(segs: Seg[], horizontal: boolean, at: number, from: number, to: number, width: number, prefer: number, kind: PlanOpening["kind"], id: string): PlanOpening | null {
  const candidates = segs.filter((s) => horizontal ? s.ay === at && s.by === at : s.ax === at && s.bx === at)
    .map((s) => ({ s, lo: Math.max(from, horizontal ? s.ax : s.ay), hi: Math.min(to, horizontal ? s.bx : s.by), start: horizontal ? s.ax : s.ay }))
    .filter((c) => c.hi - c.lo >= width + 0.5);
  if (!candidates.length) return null;
  const pick = candidates.find((c) => prefer - width / 2 >= c.lo + 0.25 && prefer + width / 2 <= c.hi - 0.25) ?? candidates.sort((a, b) => (b.hi - b.lo) - (a.hi - a.lo))[0]!;
  const center = Math.max(pick.lo + 0.25 + width / 2, Math.min(pick.hi - 0.25 - width / 2, prefer));
  return { id, wallId: pick.s.id, offsetFt: q(center - width / 2 - pick.start), lengthFt: width, kind };
}

const overlapLen = (a1: number, a2: number, b1: number, b2: number) => Math.min(a2, b2) - Math.max(a1, b1);

export type ConceptCheck = { ok: boolean; errors: string[]; livingSqft: number; garageSqft: number; targetSqft: number; differencePct: number; rooms: number; doors: number };

export function buildConceptDocument(program: ConceptProgram, base: Pick<PlanDocument, "gridInches" | "orthogonalSnap">, generatedAt = new Date().toISOString()): { document: PlanDocument; layout: ConceptLayout; check: ConceptCheck; windowNotes: string[] } {
  const layout = layoutProgram(program);
  const { nodes, segs } = buildWalls(layout.rects);
  const walls: PlanWall[] = segs.map((s) => ({ id: s.id, a: s.a, b: s.b, kind: "proposed" }));
  const openings: PlanOpening[] = []; const problems: string[] = [];
  const hall = layout.rects.find((r) => r.kind === "hall")!;
  const byId = new Map(layout.rects.map((r) => [r.id, r]));
  const neighbour = (r: Rect, kind: RoomKind) => layout.rects.find((o) => o.kind === kind && o.y === r.y && (Math.abs(o.x + o.w - r.x) < 1e-6 || Math.abs(r.x + r.w - o.x) < 1e-6));
  for (const r of layout.rects) {
    if (r.kind === "hall" || r.kind === "garage") continue;
    const width = r.kind === "pantry" || r.kind === "half_bath" ? 2.5 : 3;
    // En-suite / walk-in: open from the paired room when it sits directly beside it.
    const pair = r.kind === "primary_bath" ? neighbour(r, "primary_bedroom") : r.kind === "pantry" ? neighbour(r, "kitchen") : undefined;
    let door: PlanOpening | null = null;
    if (pair) { const sx = Math.abs(pair.x + pair.w - r.x) < 1e-6 ? r.x : r.x + r.w; door = placeOnLine(segs, false, sx, r.y, r.y + r.h, width, r.y + r.h / 2, "door", `D-${r.id}`); }
    if (!door) { const hy = r.y === 0 ? hall.y : hall.y + hall.h; door = placeOnLine(segs, true, hy, r.x, r.x + r.w, width, r.x + r.w / 2, "door", `D-${r.id}`); }
    if (door) openings.push(door); else problems.push(`${r.name} is too narrow for a door anchor.`);
  }
  const living = layout.rects.find((r) => r.kind === "living");
  if (living) { const d = placeOnLine(segs, true, 0, living.x, living.x + living.w, 3, living.x + living.w / 2, "door", "D-entry"); if (d) openings.push(d); else problems.push("No front entry door could be anchored on the living room."); }
  const garage = byId.get("garage");
  if (garage) {
    const gw = program.garageCars === 1 ? 9 : 16;
    const overhead = placeOnLine(segs, true, 0, garage.x, garage.x + garage.w, gw, garage.x + (program.garageCars === 3 ? gw / 2 + 0.75 : garage.w / 2), "garage", "G-overhead"); if (overhead) openings.push(overhead);
    if (program.garageCars === 3) { const second = placeOnLine(segs, true, 0, garage.x + 18, garage.x + garage.w, 9, garage.x + garage.w - 5.5, "garage", "G-overhead-2"); if (second) openings.push(second); }
    const top = Math.min(garage.y + garage.h, layout.depth);
    const hallFits = hall.y + hall.h <= top;
    const into = hallFits ? hall : layout.rects.filter((r) => r.x === 0 && r.y === 0 && r.kind !== "garage")[0];
    const d = into ? placeOnLine(segs, false, 0, into.y, Math.min(into.y + into.h, top), 3, into.y + Math.min(into.h, top - into.y) / 2, "door", "D-garage") : null;
    if (d) openings.push(d); else problems.push("No door could be anchored between the garage and the house.");
  }
  const labels: PlanLabel[] = layout.rects.map((r) => ({ id: `L-${r.id}`, x: q(r.x + r.w / 2), y: q(r.y + r.h / 2), text: r.name, detail: r.kind === "hall" ? "" : `${formatFeetInches(r.w)} × ${formatFeetInches(r.h)} · ${Math.round(r.w * r.h)} sq ft` }));
  const windowNotes: string[] = [];
  const roomName = (wall: PlanWall) => {
    const seg = segs.find((x) => x.id === wall.id); if (!seg) return null;
    const mx = (seg.ax + seg.bx) / 2, my = (seg.ay + seg.by) / 2;
    const r = layout.rects.find((rect) => mx > rect.x - 1e-6 && mx < rect.x + rect.w + 1e-6 && my > rect.y - 1e-6 && my < rect.y + rect.h + 1e-6);
    return r ? `${r.name} wall` : null;
  };
  for (const request of program.windows ?? []) {
    const current: PlanDocument = { nodes, walls, openings, underlay: null, gridInches: base.gridInches, orthogonalSnap: base.orthogonalSnap, front: "bottom" };
    const result = placeWindows(current, request.side, request.style, request.count, roomName);
    openings.push(...result.added); windowNotes.push(...result.placed);
    if (!result.added.length) windowNotes.push(`No ${request.style === "french" ? "French windows" : "windows"} fit on the ${request.side}${result.skipped.length ? ` (${result.skipped.join("; ")})` : ""}.`);
  }
  const draft: PlanDocument = { nodes, walls, openings, underlay: null, gridInches: base.gridInches, orthogonalSnap: base.orthogonalSnap, labels, concept: null, front: "bottom" };
  const check = checkConcept(draft, layout, program.targetLivingSqft);
  check.errors.unshift(...problems); check.ok = check.errors.length === 0;
  const concept: ConceptMeta = { source: "stormy", program, assumptions: layout.assumptions, fingerprint: geometryFingerprint(draft), computedLivingSqft: layout.livingSqft, garageSqft: layout.garageSqft, generatedAt };
  return { document: { ...draft, concept }, layout, check, windowNotes };
}

/** Independent verification of a generated concept: no overlaps, anchored doors, every room reachable from outside. */
export function checkConcept(document: PlanDocument, layout: ConceptLayout, targetSqft: number): ConceptCheck {
  const errors: string[] = []; const rects = layout.rects;
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const a = rects[i]!, b = rects[j]!;
    if (overlapLen(a.x, a.x + a.w, b.x, b.x + b.w) > 1e-6 && overlapLen(a.y, a.y + a.h, b.y, b.y + b.h) > 1e-6) errors.push(`${a.name} overlaps ${b.name}.`);
  }
  const nodes = new Map(document.nodes.map((n) => [n.id, n]));
  const parent = new Map<string, string>(); const find = (k: string): string => { const p = parent.get(k) ?? k; if (p === k) return k; const r = find(p); parent.set(k, r); return r; };
  const union = (a: string, b: string) => parent.set(find(a), find(b));
  for (const o of document.openings) {
    const wall = document.walls.find((w) => w.id === o.wallId);
    if (!wall) { errors.push(`Opening ${o.id} has no wall.`); continue; }
    const len = wallLength(wall, document.nodes);
    if (o.offsetFt < -1e-6 || o.offsetFt + o.lengthFt > len + 1e-6) { errors.push(`Opening ${o.id} runs past its wall.`); continue; }
    if (o.kind === "window") continue; // windows never count as a way in
    const a = nodes.get(wall.a)!, b = nodes.get(wall.b)!; const horizontal = a.y === b.y;
    const touching = rects.filter((r) => horizontal
      ? (Math.abs(r.y - a.y) < 1e-6 || Math.abs(r.y + r.h - a.y) < 1e-6) && overlapLen(r.x, r.x + r.w, a.x, b.x) > 1e-6
      : (Math.abs(r.x - a.x) < 1e-6 || Math.abs(r.x + r.w - a.x) < 1e-6) && overlapLen(r.y, r.y + r.h, a.y, b.y) > 1e-6);
    if (touching.length === 1) union(touching[0]!.id, "outside"); else if (touching.length === 2) union(touching[0]!.id, touching[1]!.id);
  }
  for (const r of rects) if (find(r.id) !== find("outside")) errors.push(`${r.name} cannot be reached through a door.`);
  const faces = closedPlanFaces(document).length;
  if (faces !== rects.length) errors.push(`Expected ${rects.length} closed rooms but traced ${faces}.`);
  const livingSqft = Math.round(rects.filter((r) => r.kind !== "garage").reduce((s, r) => s + r.w * r.h, 0) * 100) / 100;
  const garageSqft = rects.filter((r) => r.kind === "garage").reduce((s, r) => s + r.w * r.h, 0);
  return { ok: errors.length === 0, errors, livingSqft, garageSqft, targetSqft, differencePct: Math.round((livingSqft - targetSqft) / targetSqft * 1000) / 10, rooms: rects.length, doors: document.openings.filter((o) => o.kind === "door").length };
}

/** Stable fingerprint of walls + openings; differs as soon as anyone edits the sketch by hand. */
export function geometryFingerprint(document: Pick<PlanDocument, "nodes" | "walls" | "openings">) {
  const nodes = new Map(document.nodes.map((n) => [n.id, n]));
  const walls = document.walls.map((w) => { const a = nodes.get(w.a), b = nodes.get(w.b); return a && b ? `${w.kind}:${a.x},${a.y}-${b.x},${b.y}` : ""; }).sort();
  const openings = document.openings.map((o) => `${o.kind}:${o.wallId}:${o.offsetFt}:${o.lengthFt}`).sort();
  let h = 2166136261; for (const ch of [...walls, "|", ...openings].join(";")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

/** True when applying a Stormy result would replace drawing the user made or changed by hand. */
export function wouldReplaceManualWork(document: PlanDocument) {
  if (!document.walls.length && !document.openings.length) return false;
  if (!document.concept) return true;
  return geometryFingerprint(document) !== document.concept.fingerprint;
}

export function normalizeProgram(input: unknown): ConceptProgram | null {
  const v = (input && typeof input === "object" ? input : null) as Partial<ConceptProgram> | null;
  if (!v || !Array.isArray(v.rooms)) return null;
  const rooms = v.rooms.slice(0, 16).flatMap((r, i) => {
    if (!r || typeof r !== "object") return [];
    const kind = (ROOM_KINDS as readonly string[]).includes(r.kind) ? r.kind : "other";
    const id = String(r.id ?? "").replace(/[^a-z0-9_]/gi, "").slice(0, 40); if (!id) return [];
    return [{ id, name: String(r.name ?? LABEL[kind]).slice(0, 40), kind, zone: r.zone === "back" ? "back" as const : "front" as const, weight: clampInt(Number(r.weight), 10, 2000), order: clampInt(Number(r.order ?? i), 0, 99) }];
  });
  if (!rooms.length) return null;
  const windows = (Array.isArray(v.windows) ? v.windows.slice(0, 8) : []).flatMap((w) => w && ["front", "back", "left", "right"].includes(w.side) ? [{ side: w.side, style: w.style === "french" ? "french" as const : "standard" as const, count: clampInt(Number(w.count), 0, 12) }] : []);
  return { version: 1, stories: 1, targetLivingSqft: clampInt(Number(v.targetLivingSqft), MIN_TARGET, MAX_TARGET), garageCars: clampInt(Number(v.garageCars), 0, 3) as 0 | 1 | 2 | 3, rooms, ...(windows.length ? { windows } : {}) };
}

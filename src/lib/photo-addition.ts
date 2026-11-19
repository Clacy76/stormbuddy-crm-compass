/**
 * Photo-to-concept additions for Plan Builder. Pure geometry only: a concept image from a
 * photo never produces geometry; walls/openings/posts come solely from the location, width
 * and depth the user confirms here. Tested in photo-addition.test.ts.
 */
import { planBounds, roundInches, type PlanDocument, type PlanEdge, type PlanOpening, type PlanWall } from "./concept-plan";
import { edgeFor, resolveFront, type RelativeSide } from "./plan-views";

export type AdditionType = "garage" | "room" | "pergola" | "shed" | "other";
export type Attachment = "attached" | "detached";
export type PlanPost = { id: string; x: number; y: number };
export type PlanAddition = {
  id: string; type: Exclude<AdditionType, "other">; attachment: Attachment; side: RelativeSide;
  widthFt: number; depthFt: number; heightFt: number | null; offsetFt: number; gapFt: number;
  /** Dimensions are always the user's typed confirmation — never read from a photo. */
  dimensionSource: "user_confirmed";
  footprint: { x: number; y: number; w: number; h: number };
  nodeIds: string[]; wallIds: string[]; openingIds: string[]; posts: PlanPost[];
  request: string; photoFileIds: string[]; conceptFileId: string | null; createdAt: string;
};
export type AdditionSpec = {
  type: Exclude<AdditionType, "other">; attachment: Attachment; side: RelativeSide;
  widthFt: number; depthFt: number; heightFt?: number | null; offsetFt?: number | null; gapFt?: number | null;
  request?: string; photoFileIds?: string[]; conceptFileId?: string | null;
};

export const ADDITION_LABEL: Record<AdditionType, string> = { garage: "Garage", room: "Room addition", pergola: "Pergola (open)", shed: "Shed (detached)", other: "Other concept" };
/** Starting sizes shown as ESTIMATES until the user confirms; never presented as measured. */
export const ESTIMATE_DEFAULTS: Record<Exclude<AdditionType, "other">, { widthFt: number; depthFt: number; heightFt: number; attachment: Attachment }> = {
  garage: { widthFt: 24, depthFt: 24, heightFt: 9, attachment: "attached" },
  room: { widthFt: 16, depthFt: 14, heightFt: 9, attachment: "attached" },
  pergola: { widthFt: 12, depthFt: 16, heightFt: 9, attachment: "detached" },
  shed: { widthFt: 10, depthFt: 12, heightFt: 8, attachment: "detached" },
};
export const SUPPORTED_GEOMETRY: AdditionType[] = ["garage", "room", "pergola", "shed"];
export const MAX_POST_SPACING = 10;
const LIMITS = { min: 4, max: 80 };

export type AdditionResult = { document: PlanDocument; addition: PlanAddition; summary: string[] } | { error: string };

function rectFor(edge: PlanEdge, b: ReturnType<typeof planBounds>, width: number, depth: number, offset: number, gap: number) {
  if (edge === "bottom") return { x: b.minX + offset, y: b.minY - gap - depth, w: width, h: depth };
  if (edge === "top") return { x: b.minX + offset, y: b.maxY + gap, w: width, h: depth };
  if (edge === "left") return { x: b.minX - gap - depth, y: b.minY + offset, w: depth, h: width };
  return { x: b.maxX + gap, y: b.minY + offset, w: depth, h: width };
}
const overlaps = (a: PlanAddition["footprint"], c: PlanAddition["footprint"]) => a.x < c.x + c.w - 1e-6 && c.x < a.x + a.w - 1e-6 && a.y < c.y + c.h - 1e-6 && c.y < a.y + a.h - 1e-6;

/** Posts at every corner plus evenly spaced intermediates so no span exceeds MAX_POST_SPACING. */
export function pergolaPosts(f: PlanAddition["footprint"], id: string): PlanPost[] {
  const nx = Math.max(1, Math.ceil(f.w / MAX_POST_SPACING)), ny = Math.max(1, Math.ceil(f.h / MAX_POST_SPACING));
  const posts: PlanPost[] = [];
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
    if (i !== 0 && i !== nx && j !== 0 && j !== ny) continue; // perimeter only — open interior
    posts.push({ id: `${id}-P${i}-${j}`, x: roundInches(f.x + (f.w * i) / nx, 0.01), y: roundInches(f.y + (f.h * j) / ny, 0.01) });
  }
  return posts;
}

/** Builds native editable geometry for a confirmed addition; returns a new document (one undo step). */
export function buildAddition(document: PlanDocument, spec: AdditionSpec, id = `ADD-${Math.random().toString(36).slice(2, 10)}`, now = new Date().toISOString()): AdditionResult {
  const width = roundInches(Number(spec.widthFt), 0.01), depth = roundInches(Number(spec.depthFt), 0.01);
  if (!(width >= LIMITS.min && width <= LIMITS.max && depth >= LIMITS.min && depth <= LIMITS.max)) return { error: `Confirm a width and depth between ${LIMITS.min} and ${LIMITS.max} ft.` };
  if (spec.type === "shed" && spec.attachment !== "detached") return { error: "A shed is placed detached. Choose a room addition for attached space." };
  const height = spec.heightFt == null || spec.heightFt === 0 ? null : Number(spec.heightFt);
  if (height != null && !(height >= 6 && height <= 20)) return { error: "Height must be between 6 and 20 ft, or left blank." };
  // Position relative to the house only — earlier additions must not push the reference edge out.
  const added = new Set((document.additions ?? []).flatMap((a) => a.wallIds)), addedNodes = new Set((document.additions ?? []).flatMap((a) => a.nodeIds));
  const houseDoc: PlanDocument = { ...document, walls: document.walls.filter((w) => !added.has(w.id)), nodes: document.nodes.filter((n) => !addedNodes.has(n.id)), openings: document.openings.filter((o) => !added.has(o.wallId)) };
  const hasHouse = houseDoc.walls.length > 0;
  let edge: PlanEdge = "bottom";
  if (hasHouse) {
    const front = resolveFront(houseDoc);
    if (!front.edge) return { error: `Mark which side is the front of the house first so "${spec.side}" is unambiguous. ${front.reason ?? ""}`.trim() };
    edge = edgeFor(front.edge, spec.side);
  } else if (spec.attachment === "attached") return { error: "There is no house drawn to attach to. Draw or draft the house first, or choose detached." };
  const b = planBounds(houseDoc);
  const along = edge === "bottom" || edge === "top" ? b.width : b.height;
  const gap = spec.attachment === "attached" ? 0 : Math.max(3, roundInches(Number(spec.gapFt ?? 10), 0.01));
  const offset = spec.offsetFt == null ? roundInches(Math.max(0, (along - width) / 2), 0.01) : roundInches(Number(spec.offsetFt), 0.01);
  if (!Number.isFinite(offset) || offset < -LIMITS.max || offset > along + LIMITS.max) return { error: "That position is too far from the house." };
  if (spec.attachment === "attached" && (offset < 0 || offset + width > along + 1e-6)) return { error: `An attached ${ADDITION_LABEL[spec.type].toLowerCase()} must sit within the ${formatEdgeLength(along)} house side. Shorten it or change the position.` };
  const f = rectFor(edge, hasHouse ? b : { minX: 0, minY: 0, maxX: width, maxY: 0, width, height: 0 }, width, depth, hasHouse ? offset : 0, hasHouse ? gap : 0);
  const clash = (document.additions ?? []).find((a) => overlaps(a.footprint, f));
  if (clash) return { error: `That footprint overlaps the existing ${ADDITION_LABEL[clash.type].toLowerCase()}. Move it or change its size.` };

  const out: PlanDocument = { ...document, nodes: [...document.nodes], walls: [...document.walls], openings: [...document.openings], labels: [...(document.labels ?? [])], additions: [...(document.additions ?? [])] };
  const addition: PlanAddition = { id, type: spec.type, attachment: spec.attachment, side: spec.side, widthFt: width, depthFt: depth, heightFt: height, offsetFt: offset, gapFt: gap, dimensionSource: "user_confirmed", footprint: f, nodeIds: [], wallIds: [], openingIds: [], posts: [], request: String(spec.request ?? "").slice(0, 400), photoFileIds: (spec.photoFileIds ?? []).slice(0, 8), conceptFileId: spec.conceptFileId ?? null, createdAt: now };
  const summary: string[] = [`${ADDITION_LABEL[spec.type]} ${fmt(width)} wide × ${fmt(depth)} deep${height ? ` × ${fmt(height)} high` : ""}, ${spec.attachment} on the ${spec.side}${gap ? ` (${fmt(gap)} away)` : ""} — dimensions as you confirmed them.`];

  if (spec.type === "pergola") {
    addition.posts = pergolaPosts(f, id);
    summary.push(`Open structure: ${addition.posts.length} posts, no walls; footprint ${Math.round(width * depth)} sq ft is not counted as closed living area.`);
  } else {
    // Corners counter-clockwise; side index 0 = edge-facing (near the house) wall.
    const c = [{ x: f.x, y: f.y }, { x: f.x + f.w, y: f.y }, { x: f.x + f.w, y: f.y + f.h }, { x: f.x, y: f.y + f.h }];
    const nodeIds = c.map((_, i) => `${id}-N${i}`);
    c.forEach((p, i) => out.nodes.push({ id: nodeIds[i]!, x: roundInches(p.x, 0.01), y: roundInches(p.y, 0.01) }));
    const walls: PlanWall[] = [0, 1, 2, 3].map((i) => ({ id: `${id}-W${i}`, a: nodeIds[i]!, b: nodeIds[(i + 1) % 4]!, kind: "proposed" }));
    out.walls.push(...walls); addition.nodeIds = nodeIds; addition.wallIds = walls.map((w) => w.id);
    // Map drawing sides of the rectangle: wall0 bottom, wall1 right, wall2 top, wall3 left.
    const houseSide = { bottom: 2, top: 0, left: 1, right: 3 }[edge], outward = (houseSide + 2) % 4;
    const lenOf = (i: number) => (i % 2 === 0 ? f.w : f.h);
    const lateral = [(houseSide + 1) % 4, (houseSide + 3) % 4];
    const add = (wallIndex: number, kind: PlanOpening["kind"], length: number, extra: Partial<PlanOpening> = {}) => {
      const L = lenOf(wallIndex); if (L < length + 2) return false;
      const o: PlanOpening = { id: `${id}-O${out.openings.length}`, wallId: walls[wallIndex]!.id, offsetFt: roundInches((L - length) / 2, 0.01), lengthFt: length, kind, ...extra };
      out.openings.push(o); addition.openingIds.push(o.id); return true;
    };
    if (spec.type === "garage") {
      const door = lenOf(outward) >= 20 ? 16 : 9;
      if (add(outward, "garage", door)) summary.push(`${door} ft garage door on the outside wall (editable).`); else summary.push("Outside wall too short for a garage door — add one manually.");
      if (spec.attachment === "attached" && add(houseSide, "door", 3)) summary.push("3 ft entry door into the house on the shared side.");
      else if (spec.attachment === "detached" && add(lateral[0]!, "door", 3)) summary.push("3 ft side entry door.");
    } else if (spec.type === "room") {
      if (spec.attachment === "attached" && add(houseSide, "door", 3)) summary.push("3 ft door connecting to the house.");
      else if (spec.attachment === "detached" && add(outward, "door", 3)) summary.push("3 ft entry door.");
      const w = [outward, ...lateral].filter((i) => !(spec.attachment === "detached" && i === outward)).filter((i) => add(i, "window", 3, { style: "standard" })).length;
      if (w) summary.push(`${w} standard window${w > 1 ? "s" : ""} on outside walls (editable).`);
    } else if (spec.type === "shed") {
      if (add(hasHouse ? houseSide : 0, "door", 4)) summary.push("4 ft shed door facing the house.");
    }
    if (spec.attachment === "attached") summary.push("The house-side wall is drawn as its own proposed wall; a shared/structural connection is not assumed or verified.");
  }
  out.labels!.push({ id: `${id}-L`, x: roundInches(f.x + f.w / 2, 0.01), y: roundInches(f.y + f.h / 2, 0.01), text: ADDITION_LABEL[spec.type].toUpperCase(), detail: `${fmt(width)} × ${fmt(depth)} · confirmed by user · concept` });
  out.additions!.push(addition);
  return { document: out, addition, summary };
}

/** Removes everything an addition created; hand edits elsewhere are untouched. */
export function removeAddition(document: PlanDocument, id: string): PlanDocument {
  const a = (document.additions ?? []).find((item) => item.id === id); if (!a) return document;
  const walls = new Set(a.wallIds), nodes = new Set(a.nodeIds);
  const stillUsed = new Set(document.walls.filter((w) => !walls.has(w.id)).flatMap((w) => [w.a, w.b]));
  return { ...document, walls: document.walls.filter((w) => !walls.has(w.id)), openings: document.openings.filter((o) => !walls.has(o.wallId)), nodes: document.nodes.filter((n) => !nodes.has(n.id) || stillUsed.has(n.id)), labels: (document.labels ?? []).filter((l) => l.id !== `${id}-L`), additions: (document.additions ?? []).filter((item) => item.id !== id) };
}

/** Re-sizes/moves an addition as one change: remove its generated geometry, rebuild with the same id. */
export function updateAddition(document: PlanDocument, id: string, spec: AdditionSpec): AdditionResult {
  const prior = (document.additions ?? []).find((item) => item.id === id); if (!prior) return { error: "Addition not found." };
  return buildAddition(removeAddition(document, id), { ...spec, photoFileIds: prior.photoFileIds, conceptFileId: prior.conceptFileId, request: prior.request }, id, prior.createdAt);
}

export function concept_prompt(type: AdditionType, attachment: Attachment, side: RelativeSide, request: string, estimate?: { widthFt: number; depthFt: number }) {
  const what = type === "other" ? "the requested addition" : type === "pergola" ? "an open pergola (posts and open roof slats, no walls)" : type === "shed" ? "a detached shed" : type === "garage" ? `${attachment === "attached" ? "an attached" : "a detached"} garage` : `${attachment === "attached" ? "an attached" : "a detached"} room addition`;
  return [`Edit this photo of a real property to show ${what} on the ${side} side.`, request ? `Customer request: ${request.slice(0, 400)}` : "", estimate ? `Approximate size ${Math.round(estimate.widthFt)} by ${Math.round(estimate.depthFt)} feet (rough estimate only).` : "",
    "Preserve the existing house, roofline, colors, yard, trees, fences and surroundings exactly; change only the area needed for the addition. Photorealistic, same camera angle and lighting. No text, labels or watermarks."].filter(Boolean).join(" ");
}

const fmt = (v: number) => `${Number.isInteger(v) ? v : v.toFixed(1)} ft`;
const formatEdgeLength = (v: number) => fmt(roundInches(v, 0.01));

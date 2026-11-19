/** Pure trade-coordination geometry, checks, Stormy op application and scope summaries. Conceptual only: no sizing, loads, penetrations or code approval. */
import { closedPlanFaces, nearestWall, type PlanDocument, type PlanFace } from "./concept-plan";
import { CHECKLIST, ROUTE_NOUN, SYMBOLS, TRADES, TRADE_LABEL, emptyTrades, symbolFor, type PlanTrades, type Trade, type TradeAnchor, type TradeItem, type TradeRoute, type XY } from "./plan-trades-model";

export const COORDINATION_LABEL = "COORDINATION DRAWING · CONCEPTUAL ROUTING · NO SIZING, LOADS, PENETRATIONS OR CODE APPROVAL";
export const INSET_FT = 0.5;
const MOVE_TOLERANCE_FT = 0.25;

export const tradesOf = (doc: PlanDocument): PlanTrades => doc.trades ?? emptyTrades();
const dist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);
const r2 = (n: number) => Math.round(n * 100) / 100;

function wallFrame(doc: PlanDocument, wallId: string) {
  const wall = doc.walls.find((w) => w.id === wallId); if (!wall) return null;
  const a = doc.nodes.find((n) => n.id === wall.a), b = doc.nodes.find((n) => n.id === wall.b); if (!a || !b) return null;
  const len = Math.hypot(b.x - a.x, b.y - a.y); if (len < 1e-6) return null;
  const dx = (b.x - a.x) / len, dy = (b.y - a.y) / len;
  return { a, len, dx, dy, nx: -dy, ny: dx };
}
export function anchorPoint(doc: PlanDocument, anchor: TradeAnchor): XY | null {
  const f = wallFrame(doc, anchor.wallId); if (!f) return null;
  const o = Math.min(f.len, Math.max(0, anchor.offsetFt));
  return { x: r2(f.a.x + f.dx * o + f.nx * anchor.side * INSET_FT), y: r2(f.a.y + f.dy * o + f.ny * anchor.side * INSET_FT) };
}
export function itemPosition(doc: PlanDocument, item: TradeItem): XY {
  return (item.anchor && anchorPoint(doc, item.anchor)) || { x: item.x, y: item.y };
}
/** Where a click lands: anchored to a wall face when within 0.75 ft, else free. */
export function placeAt(doc: PlanDocument, p: XY): { x: number; y: number; anchor: TradeAnchor | null } {
  const near = nearestWall(p, doc);
  if (near && near.distance <= 0.75) {
    const f = wallFrame(doc, near.wall.id)!;
    const s = (p.x - f.a.x) * f.nx + (p.y - f.a.y) * f.ny;
    const anchor: TradeAnchor = { wallId: near.wall.id, offsetFt: r2(near.offsetFt), side: Math.abs(s) < 0.1 ? 0 : s > 0 ? 1 : -1 };
    return { ...anchorPoint(doc, anchor)!, anchor };
  }
  return { x: r2(p.x), y: r2(p.y), anchor: null };
}
export function routePath(doc: PlanDocument, route: TradeRoute, items = tradesOf(doc).items): XY[] | null {
  const from = items.find((i) => i.id === route.fromId), to = items.find((i) => i.id === route.toId); if (!from || !to) return null;
  return [itemPosition(doc, from), ...route.waypoints, itemPosition(doc, to)];
}
export const pathLength = (path: XY[]) => path.slice(1).reduce((sum, p, i) => sum + dist(path[i]!, p), 0);

function segX(p1: XY, p2: XY, p3: XY, p4: XY): XY | null {
  const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x); if (Math.abs(d) < 1e-9) return null;
  const t = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d, u = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d;
  return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6 ? { x: r2(p1.x + t * (p2.x - p1.x)), y: r2(p1.y + t * (p2.y - p1.y)) } : null;
}

export type TradeIssue = { id: string; kind: "crossing" | "beam" | "moved" | "anchor_missing"; trades: Trade[]; routeIds: string[]; at: XY | null; message: string };

/** Plan-view review flags. Crossings are never called clashes: no elevations/heights are modeled. */
export function tradeChecks(doc: PlanDocument): TradeIssue[] {
  const t = tradesOf(doc), issues: TradeIssue[] = [];
  const name = (r: TradeRoute) => `${TRADE_LABEL[r.trade]} ${ROUTE_NOUN[r.trade]}${r.label ? ` "${r.label}"` : ""}`;
  const paths = t.routes.map((r) => ({ r, path: routePath(doc, r, t.items) })).filter((x): x is { r: TradeRoute; path: XY[] } => !!x.path);
  for (const item of t.items) if (item.anchor && !anchorPoint(doc, item.anchor)) issues.push({ id: `anchor:${item.id}`, kind: "anchor_missing", trades: [item.trade], routeIds: t.routes.filter((r) => r.fromId === item.id || r.toId === item.id).map((r) => r.id), at: { x: item.x, y: item.y }, message: `${symbolFor(item.trade, item.kind).label}${item.label ? ` "${item.label}"` : ""}: its wall was removed — reposition and review.` });
  for (const { r, path } of paths) {
    const moved = dist(path[0]!, r.ends.from) > MOVE_TOLERANCE_FT || dist(path.at(-1)!, r.ends.to) > MOVE_TOLERANCE_FT;
    if (moved) issues.push({ id: `moved:${r.id}`, kind: "moved", trades: [r.trade], routeIds: [r.id], at: path[0]!, message: `${TRADE_LABEL[r.trade]} ${ROUTE_NOUN[r.trade]}${r.label ? ` "${r.label}"` : ""}: an anchor moved since it was routed — check the path, then accept.` });
  }
  for (let i = 0; i < paths.length; i++) for (let j = i + 1; j < paths.length; j++) {
    const A = paths[i]!, B = paths[j]!;
    const shared = new Set([A.r.fromId, A.r.toId].filter((id) => id === B.r.fromId || id === B.r.toId));
    let hit: XY | null = null;
    for (let a = 0; a < A.path.length - 1 && !hit; a++) for (let b = 0; b < B.path.length - 1 && !hit; b++) hit = segX(A.path[a]!, A.path[a + 1]!, B.path[b]!, B.path[b + 1]!);
    if (hit && !shared.size) issues.push({ id: `x:${A.r.id}:${B.r.id}`, kind: "crossing", trades: [...new Set([A.r.trade, B.r.trade])], routeIds: [A.r.id, B.r.id], at: hit, message: `${name(A.r)} and ${name(B.r)} cross in plan view. Heights aren't modeled, so this is a review flag, not a confirmed clash.` });
  }
  for (const { r, path } of paths) for (const beam of t.beams) {
    let hit: XY | null = null;
    for (let a = 0; a < path.length - 1 && !hit; a++) hit = segX(path[a]!, path[a + 1]!, beam.a, beam.b);
    if (hit) issues.push({ id: `b:${r.id}:${beam.id}`, kind: "beam", trades: [r.trade], routeIds: [r.id], at: hit, message: `${name(r)} crosses ${beam.label} in plan view. Any penetration or reroute needs review by the responsible designer; none is prescribed.` });
  }
  return issues;
}

/** Content hash per trade so a review shows "changed since review". */
export function tradeFingerprint(doc: PlanDocument, trade: Trade): string {
  const t = tradesOf(doc);
  const s = JSON.stringify([t.items.filter((i) => i.trade === trade).map((i) => [i.id, i.kind, itemPosition(doc, i), i.label]), t.routes.filter((r) => r.trade === trade).map((r) => [r.id, r.fromId, r.toId, r.waypoints])]);
  let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16);
}
export function reviewState(doc: PlanDocument, trade: Trade) {
  const review = tradesOf(doc).reviews[trade];
  const done = CHECKLIST[trade].filter((c) => review.checks[c.key]).length;
  const stale = review.status === "reviewed" && review.fingerprint !== tradeFingerprint(doc, trade);
  return { review, done, total: CHECKLIST[trade].length, stale };
}

// ---------- Rooms ----------
function inside(p: XY, poly: XY[]) {
  let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i]!, b = poly[j]!; if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c; }
  return c;
}
export type RoomFace = { name: string; face: PlanFace; center: XY };
export function roomFaces(doc: PlanDocument): RoomFace[] {
  const faces = closedPlanFaces(doc), out: RoomFace[] = [];
  for (const label of doc.labels ?? []) {
    const hits = faces.filter((f) => inside(label, f.nodeIds.map((id) => doc.nodes.find((n) => n.id === id)!))).sort((a, b) => a.areaSqft - b.areaSqft);
    if (hits[0]) out.push({ name: label.text, face: hits[0], center: { x: label.x, y: label.y } });
  }
  return out;
}
export function matchRoom(rooms: RoomFace[], query: string): RoomFace | null {
  const q = query.trim().toLowerCase(); if (!q) return null;
  return rooms.find((r) => r.name.toLowerCase() === q) ?? rooms.find((r) => r.name.toLowerCase().includes(q)) ?? rooms.find((r) => q.includes(r.name.toLowerCase().split(/[ /]/)[0]!)) ?? null;
}

// ---------- Stormy ops (typed; geometry is deterministic) ----------
export type TradeOp =
  | { op: "shared_wet_wall"; roomA: string; roomB: string }
  | { op: "island_outlet"; room: string }
  | { op: "duct_run"; from: string | null; to: string[] }
  | { op: "add_fixture"; trade: Trade; kind: string; room: string };
export type TradeProposal = { trades: PlanTrades; placed: string[]; problems: string[] };

export function applyTradeOps(doc: PlanDocument, ops: TradeOp[], newId: (p: string) => string): TradeProposal {
  const rooms = roomFaces(doc), placed: string[] = [], problems: string[] = [];
  const base = tradesOf(doc), trades: PlanTrades = { ...base, items: [...base.items], routes: [...base.routes] };
  const work = (): PlanDocument => ({ ...doc, trades });
  const addItem = (trade: Trade, kind: string, at: { x: number; y: number; anchor: TradeAnchor | null }, label: string) => { const item: TradeItem = { id: newId("TI"), trade, kind, x: at.x, y: at.y, anchor: at.anchor, label, source: "stormy" }; trades.items.push(item); return item; };
  const addRoute = (trade: Trade, from: TradeItem, to: TradeItem, waypoints: XY[], label: string) => { const d = work(); trades.routes.push({ id: newId("TR"), trade, fromId: from.id, toId: to.id, waypoints, ends: { from: itemPosition(d, from), to: itemPosition(d, to) }, label, source: "stormy" }); };
  const room = (q: string) => { const r = matchRoom(rooms, q); if (!r) problems.push(`No labeled room matches "${q}".`); return r; };
  if (!rooms.length) return { trades: base, placed, problems: ["This drawing has no labeled rooms yet. Draft a house with Stormy or place symbols by hand."] };

  for (const op of ops) {
    if (op.op === "shared_wet_wall") {
      const A = room(op.roomA), B = room(op.roomB); if (!A || !B) continue;
      const shared = A.face.wallIds.filter((id) => B.face.wallIds.includes(id)).map((id) => ({ id, f: wallFrame(doc, id)! })).filter((w) => w.f).sort((a, b) => b.f.len - a.f.len)[0];
      if (!shared) { problems.push(`${A.name} and ${B.name} don't share a wall in this layout, so no shared plumbing wall was placed. Move one room next to the other first.`); continue; }
      const f = shared.f, mid = f.len / 2, sideOf = (c: XY) => ((c.x - f.a.x) * f.nx + (c.y - f.a.y) * f.ny) > 0 ? 1 as const : -1 as const;
      const oa = Math.max(1, mid - 1.5), ob = Math.min(f.len - 1, mid + 1.5);
      const wet = addItem("plumbing", "wet_wall", { ...anchorPoint(doc, { wallId: shared.id, offsetFt: mid, side: 0 })!, anchor: { wallId: shared.id, offsetFt: r2(mid), side: 0 } }, `${A.name} / ${B.name}`);
      const kindFor = (name: string) => /laundry|mud/i.test(name) ? "washer_box" : "sink";
      const ia = addItem("plumbing", kindFor(A.name), { ...anchorPoint(doc, { wallId: shared.id, offsetFt: oa, side: sideOf(A.center) })!, anchor: { wallId: shared.id, offsetFt: r2(oa), side: sideOf(A.center) } }, A.name);
      const ib = addItem("plumbing", kindFor(B.name), { ...anchorPoint(doc, { wallId: shared.id, offsetFt: ob, side: sideOf(B.center) })!, anchor: { wallId: shared.id, offsetFt: r2(ob), side: sideOf(B.center) } }, B.name);
      addRoute("plumbing", ia, wet, [], `${A.name} to wet wall`); addRoute("plumbing", ib, wet, [], `${B.name} to wet wall`);
      placed.push(`Shared plumbing wall between ${A.name} and ${B.name} (${f.len.toFixed(1)} ft wall) with ${symbolFor("plumbing", ia.kind).label.toLowerCase()} and ${symbolFor("plumbing", ib.kind).label.toLowerCase()} on each side`);
    } else if (op.op === "island_outlet") {
      const R = room(op.room); if (!R) continue;
      const c = R.face.centroid, outlet = addItem("electrical", "gfci", { x: r2(c.x), y: r2(c.y), anchor: null }, "Island receptacle");
      const panel = trades.items.find((i) => i.trade === "electrical" && i.kind === "panel");
      let feed = panel;
      if (!feed) {
        const near = R.face.wallIds.map((id) => wallFrame(doc, id)).filter((f): f is NonNullable<typeof f> => !!f).map((f, k) => {
          const t = Math.max(0.5, Math.min(f.len - 0.5, (c.x - f.a.x) * f.dx + (c.y - f.a.y) * f.dy)); const p = { x: f.a.x + f.dx * t, y: f.a.y + f.dy * t };
          return { id: R.face.wallIds[k]!, t, d: dist(p, c), side: ((c.x - f.a.x) * f.nx + (c.y - f.a.y) * f.ny) > 0 ? 1 as const : -1 as const };
        }).sort((a, b) => a.d - b.d)[0];
        if (!near) { problems.push(`Couldn't find a wall in ${R.name} to feed the island receptacle.`); continue; }
        const anchor: TradeAnchor = { wallId: near.id, offsetFt: r2(near.t), side: near.side };
        feed = addItem("electrical", "feed", { ...anchorPoint(doc, anchor)!, anchor }, `${R.name} feed point`);
      }
      const fp = itemPosition(work(), feed);
      addRoute("electrical", outlet, feed, [{ x: r2(c.x), y: r2(fp.y) }].filter((w) => dist(w, fp) > 0.3 && dist(w, c) > 0.3), "Island receptacle feed");
      placed.push(`Island receptacle at the middle of ${R.name}, wired to ${panel ? "the panel" : "a feed point on the nearest wall"} (conceptual; circuit and location set by the electrician)`);
    } else if (op.op === "duct_run") {
      const existing = trades.items.find((i) => i.trade === "hvac" && i.kind === "air_handler");
      let ah = existing;
      if (!ah) {
        const src = op.from ? room(op.from) : matchRoom(rooms, "laundry") ?? rooms[0]!; if (!src) continue;
        ah = addItem("hvac", "air_handler", { x: r2(src.face.centroid.x), y: r2(src.face.centroid.y), anchor: null }, `${src.name} (location to confirm)`);
        placed.push(`Air handler placeholder in ${src.name}`);
      }
      const targets = op.to.length ? op.to.map(room).filter((r): r is RoomFace => !!r) : rooms.filter((r) => /bed|living/i.test(r.name));
      const ap = itemPosition(work(), ah);
      for (const T of targets) {
        if (dist(T.face.centroid, ap) < 1) continue;
        const reg = addItem("hvac", "supply", { x: r2(T.face.centroid.x), y: r2(T.face.centroid.y), anchor: null }, T.name);
        const elbow = { x: r2(ap.x), y: r2(T.face.centroid.y) };
        addRoute("hvac", ah, reg, dist(elbow, ap) > 0.3 && dist(elbow, T.face.centroid) > 0.3 ? [elbow] : [], `Supply to ${T.name}`);
      }
      if (targets.length) placed.push(`Conceptual supply duct runs to ${targets.map((t) => t.name).join(", ")} (no sizing)`);
    } else if (op.op === "add_fixture") {
      const R = room(op.room); if (!R) continue;
      if (!SYMBOLS[op.trade].some((s) => s.kind === op.kind)) { problems.push(`"${op.kind}" isn't a ${TRADE_LABEL[op.trade]} symbol here.`); continue; }
      addItem(op.trade, op.kind, { x: r2(R.face.centroid.x), y: r2(R.face.centroid.y), anchor: null }, R.name);
      placed.push(`${symbolFor(op.trade, op.kind).label} in ${R.name}`);
    }
  }
  return { trades, placed, problems };
}

// ---------- Scope handoff & print ----------
export type TradeScope = { trade: Trade; counts: { label: string; qty: number }[]; routeCount: number; routeFt: number; status: string };
export function tradeScope(doc: PlanDocument): TradeScope[] {
  const t = tradesOf(doc);
  return TRADES.map((trade) => {
    const counts = SYMBOLS[trade].map((s) => ({ label: s.label, qty: t.items.filter((i) => i.trade === trade && i.kind === s.kind).length })).filter((c) => c.qty > 0);
    const routes = t.routes.filter((r) => r.trade === trade), st = reviewState(doc, trade);
    return { trade, counts, routeCount: routes.length, routeFt: r2(routes.reduce((s, r) => s + pathLength(routePath(doc, r, t.items) ?? []), 0)), status: st.stale ? "Changed since review" : st.review.status.replace("_", " ") };
  }).filter((s) => s.counts.length || s.routeCount);
}
export function scopeText(doc: PlanDocument, title: string, revision: number) {
  const lines = [`DRAFT trade coordination scope — ${title}, Plan Builder revision ${revision || "unsaved"}`, "Conceptual only: no sizing, circuit loads, structural penetrations or code approval. Verify with licensed trades.", ""];
  for (const s of tradeScope(doc)) { lines.push(`${TRADE_LABEL[s.trade]} (review: ${s.status})`); for (const c of s.counts) lines.push(`  • ${c.label}: ${c.qty}`); if (s.routeCount) lines.push(`  • Conceptual ${ROUTE_NOUN[s.trade]} routes: ${s.routeCount} (~${s.routeFt.toFixed(0)} ft plan length, not a takeoff)`); lines.push(""); }
  const issues = tradeChecks(doc); if (issues.length) { lines.push(`Open review flags: ${issues.length}`); for (const i of issues) lines.push(`  • ${i.message}`); }
  return lines.join("\n");
}

const PRINT_COLOR: Record<Trade, string> = { plumbing: "#1f6fd1", electrical: "#c77700", hvac: "#16865a" };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** Standalone print SVG (export artifact, explicit colors so it prints without app styles). */
export function coordinationSvg(doc: PlanDocument): string {
  const t = tradesOf(doc), issues = tradeChecks(doc);
  const pts = [...doc.nodes, ...t.items.map((i) => itemPosition(doc, i))]; if (!pts.length) return "";
  const minX = Math.min(...pts.map((p) => p.x)) - 3, maxX = Math.max(...pts.map((p) => p.x)) + 3, minY = Math.min(...pts.map((p) => p.y)) - 3, maxY = Math.max(...pts.map((p) => p.y)) + 4;
  const out: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${-maxY} ${maxX - minX} ${maxY - minY}" width="100%">`];
  out.push(`<text x="${minX + 0.5}" y="${-maxY + 1.2}" font-size="0.8" font-weight="700" fill="#a33">${COORDINATION_LABEL}</text>`);
  for (const w of doc.walls) { const a = doc.nodes.find((n) => n.id === w.a)!, b = doc.nodes.find((n) => n.id === w.b)!; out.push(`<line x1="${a.x}" y1="${-a.y}" x2="${b.x}" y2="${-b.y}" stroke="#555" stroke-width="0.22"/>`); }
  for (const l of doc.labels ?? []) out.push(`<text x="${l.x}" y="${-l.y}" font-size="0.7" text-anchor="middle" fill="#666">${esc(l.text)}</text>`);
  for (const b of t.beams) out.push(`<line x1="${b.a.x}" y1="${-b.a.y}" x2="${b.b.x}" y2="${-b.b.y}" stroke="#7a4b2a" stroke-width="0.3" stroke-dasharray="1 0.4"/>`);
  for (const r of t.routes) { if (!t.visible[r.trade]) continue; const p = routePath(doc, r, t.items); if (!p) continue; out.push(`<polyline points="${p.map((q) => `${q.x},${-q.y}`).join(" ")}" fill="none" stroke="${PRINT_COLOR[r.trade]}" stroke-width="${r.trade === "hvac" ? 0.35 : 0.14}" stroke-dasharray="${r.trade === "electrical" ? "0.4 0.25" : ""}"/>`); }
  for (const i of t.items) { if (!t.visible[i.trade]) continue; const p = itemPosition(doc, i); out.push(`<circle cx="${p.x}" cy="${-p.y}" r="0.55" fill="#fff" stroke="${PRINT_COLOR[i.trade]}" stroke-width="0.12"/><text x="${p.x}" y="${-p.y + 0.22}" font-size="0.55" text-anchor="middle" font-weight="700" fill="${PRINT_COLOR[i.trade]}">${symbolFor(i.trade, i.kind).code}</text>`); }
  issues.forEach((iss, k) => { if (iss.at) out.push(`<circle cx="${iss.at.x}" cy="${-iss.at.y}" r="0.7" fill="none" stroke="#c00" stroke-width="0.12"/><text x="${iss.at.x + 0.8}" y="${-iss.at.y - 0.4}" font-size="0.6" fill="#c00">${k + 1}</text>`); });
  out.push("</svg>");
  return out.join("");
}

/** Residential trade coordination layers stored on PlanDocument.trades. Types + normalization only (no geometry imports). */
export type Trade = "plumbing" | "electrical" | "hvac";
export const TRADES: Trade[] = ["plumbing", "electrical", "hvac"];
export const TRADE_LABEL: Record<Trade, string> = { plumbing: "Plumbing", electrical: "Electrical", hvac: "HVAC" };
export const ROUTE_NOUN: Record<Trade, string> = { plumbing: "pipe", electrical: "wire", hvac: "duct" };

export type SymbolDef = { kind: string; label: string; code: string };
export const SYMBOLS: Record<Trade, SymbolDef[]> = {
  plumbing: [
    { kind: "sink", label: "Sink", code: "SK" }, { kind: "toilet", label: "Toilet", code: "WC" }, { kind: "shower", label: "Shower", code: "SH" },
    { kind: "tub", label: "Tub", code: "TB" }, { kind: "washer_box", label: "Washer box", code: "WB" }, { kind: "water_heater", label: "Water heater", code: "WH" },
    { kind: "hose_bib", label: "Hose bib", code: "HB" }, { kind: "wet_wall", label: "Shared wet wall", code: "WW" },
  ],
  electrical: [
    { kind: "receptacle", label: "Receptacle", code: "R" }, { kind: "gfci", label: "GFCI receptacle", code: "GF" }, { kind: "switch", label: "Switch", code: "S" },
    { kind: "light", label: "Light", code: "L" }, { kind: "panel", label: "Panel", code: "P" }, { kind: "floor_box", label: "Floor box", code: "FB" }, { kind: "feed", label: "Feed point", code: "F" },
  ],
  hvac: [
    { kind: "air_handler", label: "Air handler", code: "AH" }, { kind: "supply", label: "Supply register", code: "SR" }, { kind: "return", label: "Return grille", code: "RG" },
    { kind: "condenser", label: "Condenser", code: "CU" }, { kind: "thermostat", label: "Thermostat", code: "T" }, { kind: "exhaust_fan", label: "Exhaust fan", code: "EF" },
  ],
};
export const symbolFor = (trade: Trade, kind: string) => SYMBOLS[trade].find((s) => s.kind === kind) ?? { kind, label: kind, code: "?" };

export type XY = { x: number; y: number };
/** side: which face of the wall (+1/-1) or 0 = in the wall. */
export type TradeAnchor = { wallId: string; offsetFt: number; side: -1 | 0 | 1 };
export type TradeItem = { id: string; trade: Trade; kind: string; x: number; y: number; label: string; anchor: TradeAnchor | null; source: "manual" | "stormy" };
/** ends = endpoint positions when the route was drawn or last accepted; drift means an anchor moved. */
export type TradeRoute = { id: string; trade: Trade; fromId: string; toId: string; waypoints: XY[]; ends: { from: XY; to: XY }; label: string; source: "manual" | "stormy" };
export type PlanBeam = { id: string; a: XY; b: XY; label: string };
export type ReviewStatus = "not_started" | "in_review" | "changes_needed" | "reviewed";
export type TradeReview = { status: ReviewStatus; checks: Record<string, boolean>; note: string; updatedAt: string | null; reviewer: string; revision: number | null; fingerprint: string };
export type PlanTrades = { visible: Record<Trade, boolean>; items: TradeItem[]; routes: TradeRoute[]; beams: PlanBeam[]; reviews: Record<Trade, TradeReview> };

export const CHECKLIST: Record<Trade, { key: string; label: string }[]> = {
  plumbing: [
    { key: "fixtures", label: "Fixture locations confirmed with customer" },
    { key: "wet_walls", label: "Wet walls / shared walls reviewed" },
    { key: "drain_path", label: "Drain and vent path reviewed by licensed plumber" },
    { key: "crossings", label: "Flagged crossings and beam intersections reviewed on site" },
  ],
  electrical: [
    { key: "devices", label: "Device and fixture locations confirmed" },
    { key: "panel", label: "Panel location and capacity to be determined by licensed electrician" },
    { key: "island", label: "Island / floor-box feeds reviewed" },
    { key: "crossings", label: "Flagged crossings and beam intersections reviewed on site" },
  ],
  hvac: [
    { key: "equipment", label: "Equipment location confirmed" },
    { key: "registers", label: "Supply / return locations confirmed" },
    { key: "sizing", label: "Load calculation and duct sizing by HVAC professional (not provided here)" },
    { key: "crossings", label: "Flagged crossings and beam intersections reviewed on site" },
  ],
};
export const REVIEW_LABEL: Record<ReviewStatus, string> = { not_started: "Not started", in_review: "In review", changes_needed: "Changes needed", reviewed: "Reviewed" };

const emptyReview = (): TradeReview => ({ status: "not_started", checks: {}, note: "", updatedAt: null, reviewer: "", revision: null, fingerprint: "" });
export const emptyTrades = (): PlanTrades => ({ visible: { plumbing: true, electrical: true, hvac: true }, items: [], routes: [], beams: [], reviews: { plumbing: emptyReview(), electrical: emptyReview(), hvac: emptyReview() } });

const fin = (v: unknown, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const coord = (v: unknown) => Math.round(Math.min(10000, Math.max(-10000, fin(v))) * 100) / 100;
const xy = (v: unknown): XY => { const o = (v && typeof v === "object" ? v : {}) as Partial<XY>; return { x: coord(o.x), y: coord(o.y) }; };
const sid = (v: unknown) => String(v ?? "").replace(/[^\w:-]/g, "").slice(0, 80);
const txt = (v: unknown, n: number) => String(v ?? "").slice(0, n);
const isTrade = (v: unknown): v is Trade => TRADES.includes(v as Trade);

/** Returns undefined for older revisions without trades so they load unchanged. */
export function normalizeTrades(input: unknown): PlanTrades | undefined {
  if (!input || typeof input !== "object") return undefined;
  const v = input as Partial<PlanTrades>, base = emptyTrades();
  const vis = (v.visible ?? {}) as Partial<Record<Trade, boolean>>;
  const items: TradeItem[] = (Array.isArray(v.items) ? v.items.slice(0, 400) : []).flatMap((raw) => {
    const r = (raw ?? {}) as Partial<TradeItem>; const id = sid(r.id); if (!id || !isTrade(r.trade)) return [];
    const kind = SYMBOLS[r.trade].some((s) => s.kind === r.kind) ? String(r.kind) : SYMBOLS[r.trade][0]!.kind;
    const a = r.anchor && sid(r.anchor.wallId) ? { wallId: sid(r.anchor.wallId), offsetFt: Math.max(0, coord(r.anchor.offsetFt)), side: ([-1, 0, 1] as const).find((s) => s === r.anchor!.side) ?? 0 } : null;
    return [{ id, trade: r.trade, kind, ...xy(r), label: txt(r.label, 80), anchor: a, source: r.source === "stormy" ? "stormy" as const : "manual" as const }];
  });
  const ids = new Set(items.map((i) => i.id));
  const routes: TradeRoute[] = (Array.isArray(v.routes) ? v.routes.slice(0, 300) : []).flatMap((raw) => {
    const r = (raw ?? {}) as Partial<TradeRoute>; const id = sid(r.id); if (!id || !isTrade(r.trade)) return [];
    const fromId = sid(r.fromId), toId = sid(r.toId); if (!ids.has(fromId) || !ids.has(toId) || fromId === toId) return [];
    return [{ id, trade: r.trade, fromId, toId, waypoints: (Array.isArray(r.waypoints) ? r.waypoints.slice(0, 40) : []).map(xy), ends: { from: xy(r.ends?.from), to: xy(r.ends?.to) }, label: txt(r.label, 80), source: r.source === "stormy" ? "stormy" as const : "manual" as const }];
  });
  const beams: PlanBeam[] = (Array.isArray(v.beams) ? v.beams.slice(0, 60) : []).flatMap((raw) => {
    const r = (raw ?? {}) as Partial<PlanBeam>; const id = sid(r.id); if (!id) return [];
    return [{ id, a: xy(r.a), b: xy(r.b), label: txt(r.label, 60) || "Modeled beam" }];
  });
  const reviews = { ...base.reviews };
  for (const t of TRADES) {
    const r = ((v.reviews ?? {}) as Partial<Record<Trade, Partial<TradeReview>>>)[t]; if (!r) continue;
    const checks: Record<string, boolean> = {}; for (const c of CHECKLIST[t]) if (r.checks?.[c.key] === true) checks[c.key] = true;
    reviews[t] = { status: (["not_started", "in_review", "changes_needed", "reviewed"] as const).find((s) => s === r.status) ?? "not_started", checks, note: txt(r.note, 600), updatedAt: r.updatedAt ? txt(r.updatedAt, 40) : null, reviewer: txt(r.reviewer, 120), revision: r.revision == null ? null : Math.max(0, Math.floor(fin(r.revision))), fingerprint: txt(r.fingerprint, 40) };
  }
  return { visible: { plumbing: vis.plumbing !== false, electrical: vis.electrical !== false, hvac: vis.hvac !== false }, items, routes, beams, reviews };
}

import { describe, expect, it } from "vitest";
import { normalizePlanDocument, type PlanDocument } from "./concept-plan";
import { applyTradeOps, itemPosition, reviewState, tradeChecks, tradeFingerprint, tradeScope } from "./plan-trades";
import { emptyTrades } from "./plan-trades-model";
import { buildConceptDocument, programFromCreate } from "./stormy-floorplan";

let n = 0; const id = (p: string) => `${p}-${++n}`;
// Two 10x10 rooms sharing the wall x=10.
const twoRooms = (): PlanDocument => normalizePlanDocument({
  nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 10, y: 0 }, { id: "c", x: 20, y: 0 }, { id: "d", x: 20, y: 10 }, { id: "e", x: 10, y: 10 }, { id: "f", x: 0, y: 10 }],
  walls: [["a", "b"], ["b", "c"], ["c", "d"], ["d", "e"], ["e", "f"], ["f", "a"], ["b", "e"]].map(([a, b], i) => ({ id: `w${i}`, a, b, kind: "proposed" })),
  openings: [], underlay: null, gridInches: 3, orthogonalSnap: true,
  labels: [{ id: "l1", x: 5, y: 5, text: "Kitchen", detail: "" }, { id: "l2", x: 15, y: 5, text: "Laundry", detail: "" }],
});

describe("trade coordination", () => {
  it("places a shared plumbing wall only on the wall both rooms share", () => {
    const doc = twoRooms(), p = applyTradeOps(doc, [{ op: "shared_wet_wall", roomA: "kitchen", roomB: "laundry" }], id);
    expect(p.problems).toEqual([]);
    const next = { ...doc, trades: p.trades };
    const wet = p.trades.items.find((i) => i.kind === "wet_wall")!;
    expect(wet.anchor?.wallId).toBe("w6");
    expect(itemPosition(next, wet).x).toBe(10);
    const sink = p.trades.items.find((i) => i.kind === "sink")!, washer = p.trades.items.find((i) => i.kind === "washer_box")!;
    expect(itemPosition(next, sink).x).toBeLessThan(10); expect(itemPosition(next, washer).x).toBeGreaterThan(10);
    expect(p.trades.routes).toHaveLength(2);
  });
  it("refuses a shared wall when rooms are not adjacent", () => {
    const doc = twoRooms(); doc.labels = [...doc.labels!, { id: "x", x: 50, y: 50, text: "Office", detail: "" }];
    const p = applyTradeOps(doc, [{ op: "shared_wet_wall", roomA: "kitchen", roomB: "office" }], id);
    expect(p.trades.items).toHaveLength(0); expect(p.problems.length).toBe(1);
  });
  it("works on a Stormy 3-bedroom concept (kitchen + laundry adjacent) with island outlet and ducts", () => {
    const prog = programFromCreate({ kind: "create", bedrooms: 3, fullBaths: 2, halfBaths: 0, targetLivingSqft: 3000, garageCars: 2, extras: [], unsupported: [], reply: "" });
    const doc = buildConceptDocument(prog, normalizePlanDocument({})).document;
    const p = applyTradeOps(doc, [{ op: "shared_wet_wall", roomA: "Kitchen", roomB: "Laundry" }, { op: "island_outlet", room: "Kitchen" }, { op: "duct_run", from: null, to: [] }], id);
    expect(p.problems).toEqual([]);
    expect(p.trades.items.some((i) => i.kind === "gfci")).toBe(true);
    expect(p.trades.routes.filter((r) => r.trade === "hvac").length).toBeGreaterThanOrEqual(4);
  });
  it("flags crossings as review items (not clashes), beam intersections, and moved anchors", () => {
    const doc = twoRooms(), t = emptyTrades();
    t.items = [
      { id: "p1", trade: "plumbing", kind: "sink", x: 2, y: 5, label: "", anchor: null, source: "manual" }, { id: "p2", trade: "plumbing", kind: "sink", x: 8, y: 5, label: "", anchor: null, source: "manual" },
      { id: "e1", trade: "electrical", kind: "receptacle", x: 5, y: 1, label: "", anchor: null, source: "manual" }, { id: "e2", trade: "electrical", kind: "receptacle", x: 0, y: 8, label: "", anchor: { wallId: "w5", offsetFt: 2, side: 1 }, source: "manual" },
    ];
    t.routes = [
      { id: "r1", trade: "plumbing", fromId: "p1", toId: "p2", waypoints: [], ends: { from: { x: 2, y: 5 }, to: { x: 8, y: 5 } }, label: "", source: "manual" },
      { id: "r2", trade: "electrical", fromId: "e1", toId: "e2", waypoints: [{ x: 5, y: 8 }], ends: { from: { x: 5, y: 1 }, to: { x: 0.5, y: 8 } }, label: "", source: "manual" },
    ];
    t.beams = [{ id: "b1", a: { x: 0, y: 3 }, b: { x: 10, y: 3 }, label: "Beam B1" }];
    const first = { ...doc, trades: t };
    const kinds = tradeChecks(first).map((i) => i.kind);
    expect(kinds).toContain("crossing"); expect(kinds).toContain("beam"); expect(kinds).not.toContain("moved");
    expect(tradeChecks(first).find((i) => i.kind === "crossing")!.message).toMatch(/not a confirmed clash/);
    // Moving the wall node the receptacle is anchored to flags the route.
    const moved = { ...first, nodes: first.nodes.map((nd) => nd.id === "f" ? { ...nd, x: 3 } : nd.id === "a" ? { ...nd, x: 3 } : nd) };
    expect(tradeChecks(moved).some((i) => i.kind === "moved" && i.routeIds.includes("r2"))).toBe(true);
  });
  it("persists through normalization, loads old revisions unchanged, and detects changes since review", () => {
    expect(normalizePlanDocument({ nodes: [], walls: [] }).trades).toBeUndefined();
    const doc = twoRooms(), p = applyTradeOps(doc, [{ op: "shared_wet_wall", roomA: "kitchen", roomB: "laundry" }], id);
    p.trades.reviews.plumbing = { status: "reviewed", checks: { fixtures: true }, note: "", updatedAt: "2026-11-19T20:00:00Z", reviewer: "QA", revision: 2, fingerprint: tradeFingerprint({ ...doc, trades: p.trades }, "plumbing") };
    const saved = normalizePlanDocument(JSON.parse(JSON.stringify({ ...doc, trades: p.trades })));
    expect(saved.trades!.items).toHaveLength(p.trades.items.length);
    expect(reviewState(saved, "plumbing").stale).toBe(false);
    const edited = { ...saved, trades: { ...saved.trades!, items: saved.trades!.items.map((i, k) => k === 0 ? { ...i, label: "changed" } : i) } };
    expect(reviewState(edited, "plumbing").stale).toBe(true);
    expect(tradeScope(saved)[0]!.counts.length).toBeGreaterThan(0);
  });
});

import { useMemo, useState } from "react";
import { ClipboardCopy, Printer, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import type { PlanDocument } from "@/lib/concept-plan";
import { COORDINATION_LABEL, applyTradeOps, coordinationSvg, itemPosition, reviewState, roomFaces, routePath, scopeText, tradeChecks, tradeFingerprint, tradesOf, type TradeIssue, type TradeProposal } from "@/lib/plan-trades";
import { CHECKLIST, REVIEW_LABEL, ROUTE_NOUN, SYMBOLS, TRADES, TRADE_LABEL, symbolFor, type PlanTrades, type ReviewStatus, type Trade } from "@/lib/plan-trades-model";
import { draftTradeIntent } from "@/lib/plan-trades.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export type TradeSelection = { type: "item" | "route" | "beam"; id: string } | null;
export type TradeTool = { trade: Trade; kind: string };
const STROKE: Record<Trade, string> = { plumbing: "var(--chart-1)", electrical: "var(--chart-4)", hvac: "var(--chart-2)" };

/** SVG overlay drawn inside the plan canvas (y is flipped by the caller's convention: draw at -y). */
export function TradeOverlay({ doc, selection, editable, onItemDown, onWaypointDown, onSelect, issues }: {
  doc: PlanDocument; selection: TradeSelection; editable: boolean; issues: TradeIssue[];
  onItemDown: (id: string, e: React.PointerEvent) => void; onWaypointDown: (routeId: string, index: number, e: React.PointerEvent) => void; onSelect: (s: TradeSelection) => void;
}) {
  const t = doc.trades; if (!t) return null;
  const flagged = new Set(issues.flatMap((i) => i.routeIds));
  return <g aria-label="Trade coordination layers">
    {t.beams.map((b) => <g key={b.id} onPointerDown={(e) => { e.stopPropagation(); onSelect({ type: "beam", id: b.id }); }} className="cursor-pointer"><line x1={b.a.x} y1={-b.a.y} x2={b.b.x} y2={-b.b.y} stroke={selection?.id === b.id ? "var(--ring)" : "var(--muted-foreground)"} strokeWidth={0.32} strokeDasharray="1 0.4" /><text x={(b.a.x + b.b.x) / 2} y={-(b.a.y + b.b.y) / 2 - 0.4} fontSize={0.5} textAnchor="middle" fill="var(--muted-foreground)">{b.label}</text></g>)}
    {t.routes.filter((r) => t.visible[r.trade]).map((r) => { const p = routePath(doc, r, t.items); if (!p) return null; const sel = selection?.type === "route" && selection.id === r.id; return <g key={r.id}>
      <polyline points={p.map((q) => `${q.x},${-q.y}`).join(" ")} fill="none" stroke="transparent" strokeWidth={0.8} className="cursor-pointer" onPointerDown={(e) => { e.stopPropagation(); onSelect({ type: "route", id: r.id }); }} />
      <polyline points={p.map((q) => `${q.x},${-q.y}`).join(" ")} fill="none" pointerEvents="none" stroke={sel ? "var(--ring)" : STROKE[r.trade]} strokeWidth={r.trade === "hvac" ? 0.34 : 0.14} strokeDasharray={r.trade === "electrical" ? "0.4 0.25" : flagged.has(r.id) ? "0.15 0.12" : undefined} opacity={0.9} />
      {sel && editable && r.waypoints.map((w, k) => <circle key={k} cx={w.x} cy={-w.y} r={0.3} fill="var(--card)" stroke="var(--ring)" strokeWidth={0.1} className="cursor-move" onPointerDown={(e) => { e.stopPropagation(); onWaypointDown(r.id, k, e); }}><title>Drag waypoint</title></circle>)}
    </g>; })}
    {t.items.filter((i) => t.visible[i.trade]).map((i) => { const p = itemPosition(doc, i), sel = selection?.type === "item" && selection.id === i.id; return <g key={i.id} className={editable ? "cursor-move" : "cursor-pointer"} onPointerDown={(e) => { e.stopPropagation(); onItemDown(i.id, e); }}>
      <circle cx={p.x} cy={-p.y} r={0.55} fill="var(--card)" stroke={sel ? "var(--ring)" : STROKE[i.trade]} strokeWidth={sel ? 0.18 : 0.11} />
      <text x={p.x} y={-p.y + 0.2} fontSize={0.5} fontWeight="700" textAnchor="middle" fill={STROKE[i.trade]} pointerEvents="none">{symbolFor(i.trade, i.kind).code}</text>
      <title>{TRADE_LABEL[i.trade]} · {symbolFor(i.trade, i.kind).label}{i.label ? ` · ${i.label}` : ""}{i.anchor ? " · anchored to wall" : ""}</title>
    </g>; })}
    {issues.map((iss, k) => iss.at && <g key={iss.id} pointerEvents="none"><circle cx={iss.at.x} cy={-iss.at.y} r={0.7} fill="none" stroke="var(--destructive)" strokeWidth={0.1} /><text x={iss.at.x + 0.8} y={-iss.at.y - 0.4} fontSize={0.55} fill="var(--destructive)">{k + 1}</text></g>)}
    {(t.items.length > 0 || t.beams.length > 0) && <text x={Math.min(...doc.nodes.map((n) => n.x), 0)} y={-Math.max(...doc.nodes.map((n) => n.y), 0) - 2.3} fontSize={0.6} fontWeight="700" fill="var(--destructive)" pointerEvents="none">{COORDINATION_LABEL}</text>}
  </g>;
}

type Props = {
  doc: PlanDocument; canEdit: boolean; companyId: string; planId: string | null; leadRecId: string | null; title: string; latestRevision: number; dirty: boolean; reviewer: string;
  mode: "item" | "route" | "beam" | null; setMode: (m: "item" | "route" | "beam" | null) => void; tool: TradeTool; setTool: (t: TradeTool) => void;
  routeDraft: { fromId: string; waypoints: number } | null; onFinishRoute: () => void; onCancelRoute: () => void;
  selection: TradeSelection; setSelection: (s: TradeSelection) => void; commitTrades: (fn: (t: PlanTrades, d: PlanDocument) => PlanTrades, note?: string) => void;
};

export function TradeCoordinationPanel(p: Props) {
  const { doc } = p, t = tradesOf(doc), issues = useMemo(() => tradeChecks(doc), [doc]);
  const draft = useServerFn(draftTradeIntent);
  const [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  const [proposal, setProposal] = useState<(TradeProposal & { reply: string; unsupported: string[] }) | null>(null);
  const [reviewTrade, setReviewTrade] = useState<Trade>("plumbing");
  const selItem = p.selection?.type === "item" ? t.items.find((i) => i.id === p.selection!.id) : undefined;
  const selRoute = p.selection?.type === "route" ? t.routes.find((r) => r.id === p.selection!.id) : undefined;
  const selBeam = p.selection?.type === "beam" ? t.beams.find((b) => b.id === p.selection!.id) : undefined;

  const ask = async () => {
    if (!message.trim()) return; setBusy(true); setProposal(null);
    try {
      const rooms = roomFaces(doc).map((r) => r.name);
      const res = await draft({ data: { companyId: p.companyId, planId: p.planId, leadRecId: p.leadRecId, message, rooms } });
      const applied = applyTradeOps(doc, res.ops, (prefix) => `${prefix}-${crypto.randomUUID()}`);
      setProposal({ ...applied, reply: res.reply, unsupported: res.unsupported });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Stormy couldn't suggest that. Nothing changed."); }
    finally { setBusy(false); }
  };
  const print = () => {
    const w = window.open("", "_blank"); if (!w) { toast.error("Allow pop-ups to open the printable coordination view"); return; }
    const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
    const reviews = TRADES.map((tr) => { const s = reviewState(doc, tr); return `<h3>${TRADE_LABEL[tr]} — ${s.stale ? "Changed since review" : REVIEW_LABEL[s.review.status]}${s.review.updatedAt ? ` · ${new Date(s.review.updatedAt).toLocaleDateString()} by ${esc(s.review.reviewer)}${s.review.revision ? ` on revision ${s.review.revision}` : ""}` : ""}</h3><ul>${CHECKLIST[tr].map((c) => `<li>${s.review.checks[c.key] ? "☑" : "☐"} ${esc(c.label)}</li>`).join("")}</ul>${s.review.note ? `<p>${esc(s.review.note)}</p>` : ""}`; }).join("");
    w.document.write(`<!doctype html><html><head><title>${esc(p.title)} — coordination</title><style>body{font:12px system-ui;margin:24px}h1{font-size:18px}.warn{border:2px solid #a33;color:#a33;padding:6px;font-weight:700}svg{border:1px solid #ccc;max-height:60vh}</style></head><body><h1>${esc(p.title)} — trade coordination view</h1><p>Revision ${p.latestRevision || "unsaved"}${p.dirty ? " (with unsaved changes)" : ""} · printed ${new Date().toLocaleString()}</p><p class="warn">${COORDINATION_LABEL}. Crossings are plan-view review flags only; heights are not modeled.</p>${coordinationSvg(doc)}<h2>Review flags (${issues.length})</h2><ol>${issues.map((i) => `<li>${esc(i.message)}</li>`).join("") || "<li>None</li>"}</ol><h2>Per-trade review</h2>${reviews}<h2>Draft scope</h2><pre>${esc(scopeText(doc, p.title, p.latestRevision))}</pre></body></html>`);
    w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
  };
  const review = reviewState(doc, reviewTrade);
  const setReview = (patch: Partial<typeof review.review>) => p.commitTrades((tr, d) => ({ ...tr, reviews: { ...tr.reviews, [reviewTrade]: { ...tr.reviews[reviewTrade], ...patch, updatedAt: new Date().toISOString(), reviewer: p.reviewer, revision: p.latestRevision || null, fingerprint: tradeFingerprint(d, reviewTrade) } } }));

  return <div className="space-y-3" aria-label="Trade coordination">
    <div><h2 className="font-semibold">Trade coordination</h2><p className="mt-1 rounded bg-destructive/10 px-2 py-1 text-[11px] font-semibold text-destructive">Coordination drawing · conceptual routes only. No sizing, circuit loads, structural penetrations or code approval.</p></div>
    <div className="grid grid-cols-3 gap-1 text-xs">{TRADES.map((tr) => <label key={tr} className="flex items-center gap-1 rounded border border-border px-2 py-1"><input type="checkbox" aria-label={`Show ${TRADE_LABEL[tr]} layer`} checked={t.visible[tr]} onChange={(e) => p.commitTrades((x) => ({ ...x, visible: { ...x.visible, [tr]: e.target.checked } }))} /><span style={{ color: STROKE[tr] }} className="font-semibold">{TRADE_LABEL[tr]}</span><span className="ml-auto text-muted-foreground">{t.items.filter((i) => i.trade === tr).length}</span></label>)}</div>

    {p.canEdit && <div className="space-y-2 rounded border border-border p-2">
      <div className="flex gap-1"><select aria-label="Trade" className="h-8 flex-1 rounded border border-input bg-background px-2 text-xs" value={p.tool.trade} onChange={(e) => { const tr = e.target.value as Trade; p.setTool({ trade: tr, kind: SYMBOLS[tr][0]!.kind }); }}>{TRADES.map((tr) => <option key={tr} value={tr}>{TRADE_LABEL[tr]}</option>)}</select><select aria-label="Symbol" className="h-8 flex-1 rounded border border-input bg-background px-2 text-xs" value={p.tool.kind} onChange={(e) => p.setTool({ ...p.tool, kind: e.target.value })}>{SYMBOLS[p.tool.trade].map((s) => <option key={s.kind} value={s.kind}>{s.label}</option>)}</select></div>
      <div className="flex flex-wrap gap-1"><Button size="sm" variant={p.mode === "item" ? "default" : "outline"} onClick={() => p.setMode(p.mode === "item" ? null : "item")}>Place symbol</Button><Button size="sm" variant={p.mode === "route" ? "default" : "outline"} onClick={() => p.setMode(p.mode === "route" ? null : "route")}>Draw {ROUTE_NOUN[p.tool.trade]}</Button><Button size="sm" variant={p.mode === "beam" ? "default" : "outline"} onClick={() => p.setMode(p.mode === "beam" ? null : "beam")}>Model beam</Button></div>
      <p className="text-[11px] text-muted-foreground">{p.mode === "item" ? "Click the plan. Near a wall the symbol anchors to it and follows wall edits." : p.mode === "route" ? (p.routeDraft ? `Click to add bends (${p.routeDraft.waypoints}), then click the end symbol.` : `Click the start symbol of the ${ROUTE_NOUN[p.tool.trade]}.`) : p.mode === "beam" ? "Click the two ends of a known beam (used only to flag routes that cross it)." : "Select symbols or routes on the plan to edit them. Drag symbols and bends."}</p>
      {p.routeDraft && <div className="flex gap-1"><Button size="sm" variant="outline" onClick={p.onCancelRoute}>Cancel route</Button></div>}
    </div>}

    {p.canEdit && <div className="space-y-2 rounded border border-border p-2"><Label htmlFor="trade-ask" className="flex items-center gap-1 text-xs"><Sparkles className="h-3.5 w-3.5" />Ask Stormy</Label><Textarea id="trade-ask" rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="e.g. Kitchen and laundry share a plumbing wall, add an island outlet, and run conceptual ducts" /><Button size="sm" disabled={busy || !message.trim()} onClick={() => void ask()}>{busy ? "Thinking…" : "Suggest"}</Button>
      {proposal && <div className="space-y-1 rounded bg-muted/40 p-2 text-xs" aria-label="Trade suggestion"><p className="font-semibold">{proposal.reply}</p>{proposal.placed.map((x) => <p key={x}>✓ {x}</p>)}{[...proposal.problems, ...proposal.unsupported.map((u) => `Not supported: ${u}`)].map((x) => <p key={x} className="text-warning-ink">• {x}</p>)}<div className="flex gap-1 pt-1"><Button size="sm" disabled={!proposal.placed.length} onClick={() => { const next = proposal.trades; p.commitTrades(() => next, `Applied ${proposal.placed.length} Stormy trade suggestion(s)`); setProposal(null); setMessage(""); }}>Apply</Button><Button size="sm" variant="outline" onClick={() => setProposal(null)}>Discard</Button></div></div>}
    </div>}

    {selItem && <div className="space-y-2 rounded border border-ring p-2 text-xs"><p className="font-semibold">{TRADE_LABEL[selItem.trade]} · {symbolFor(selItem.trade, selItem.kind).label}{selItem.anchor ? " · anchored to wall" : " · free"}</p><Input aria-label="Symbol label" value={selItem.label} disabled={!p.canEdit} onChange={(e) => p.commitTrades((x) => ({ ...x, items: x.items.map((i) => i.id === selItem.id ? { ...i, label: e.target.value } : i) }))} />{p.canEdit && <Button size="sm" variant="outline" onClick={() => { p.commitTrades((x) => ({ ...x, items: x.items.filter((i) => i.id !== selItem.id), routes: x.routes.filter((r) => r.fromId !== selItem.id && r.toId !== selItem.id) }), "Symbol and its routes removed"); p.setSelection(null); }}><Trash2 className="h-3.5 w-3.5" />Delete symbol + its routes</Button>}</div>}
    {selRoute && <div className="space-y-2 rounded border border-ring p-2 text-xs"><p className="font-semibold">{TRADE_LABEL[selRoute.trade]} {ROUTE_NOUN[selRoute.trade]} · {selRoute.waypoints.length} bend(s)</p><Input aria-label="Route label" value={selRoute.label} disabled={!p.canEdit} onChange={(e) => p.commitTrades((x) => ({ ...x, routes: x.routes.map((r) => r.id === selRoute.id ? { ...r, label: e.target.value } : r) }))} />{p.canEdit && <div className="flex flex-wrap gap-1">
      <Button size="sm" variant="outline" onClick={() => p.commitTrades((x, d) => ({ ...x, routes: x.routes.map((r) => { if (r.id !== selRoute.id) return r; const path = routePath(d, r, x.items)!; let best = 0, len = -1; for (let k = 0; k < path.length - 1; k++) { const l = Math.hypot(path[k + 1]!.x - path[k]!.x, path[k + 1]!.y - path[k]!.y); if (l > len) { len = l; best = k; } } const mid = { x: Math.round((path[best]!.x + path[best + 1]!.x) * 50) / 100, y: Math.round((path[best]!.y + path[best + 1]!.y) * 50) / 100 }; const w = [...r.waypoints]; w.splice(best, 0, mid); return { ...r, waypoints: w }; }) }))}>Add bend</Button>
      {selRoute.waypoints.length > 0 && <Button size="sm" variant="outline" onClick={() => p.commitTrades((x) => ({ ...x, routes: x.routes.map((r) => r.id === selRoute.id ? { ...r, waypoints: r.waypoints.slice(0, -1) } : r) }))}>Remove last bend</Button>}
      {issues.some((i) => i.kind === "moved" && i.routeIds.includes(selRoute.id)) && <Button size="sm" onClick={() => p.commitTrades((x, d) => ({ ...x, routes: x.routes.map((r) => { if (r.id !== selRoute.id) return r; const path = routePath(d, r, x.items)!; return { ...r, ends: { from: path[0]!, to: path.at(-1)! } }; }) }), "Route accepted at new anchor positions")}>Accept moved anchors</Button>}
      <Button size="sm" variant="outline" onClick={() => { p.commitTrades((x) => ({ ...x, routes: x.routes.filter((r) => r.id !== selRoute.id) })); p.setSelection(null); }}><Trash2 className="h-3.5 w-3.5" />Delete</Button></div>}</div>}
    {selBeam && <div className="space-y-2 rounded border border-ring p-2 text-xs"><Input aria-label="Beam label" value={selBeam.label} disabled={!p.canEdit} onChange={(e) => p.commitTrades((x) => ({ ...x, beams: x.beams.map((b) => b.id === selBeam.id ? { ...b, label: e.target.value } : b) }))} />{p.canEdit && <Button size="sm" variant="outline" onClick={() => { p.commitTrades((x) => ({ ...x, beams: x.beams.filter((b) => b.id !== selBeam.id) })); p.setSelection(null); }}><Trash2 className="h-3.5 w-3.5" />Delete beam</Button>}</div>}

    <div className="rounded border border-border p-2 text-xs" aria-label="Coordination checks"><p className="font-semibold">Review flags ({issues.length})</p>{issues.length ? <ol className="mt-1 list-decimal space-y-1 pl-4">{issues.map((i) => <li key={i.id}><button type="button" className="text-left hover:underline" onClick={() => i.routeIds[0] && p.setSelection({ type: "route", id: i.routeIds[0] })}>{i.message}</button></li>)}</ol> : <p className="text-muted-foreground">No crossings, beam intersections or moved anchors in plan view. Heights aren't modeled.</p>}</div>

    <div className="space-y-2 rounded border border-border p-2 text-xs" aria-label="Trade review checklist"><div className="flex items-center gap-1"><p className="font-semibold">Review</p><select aria-label="Review trade" className="ml-auto h-7 rounded border border-input bg-background px-1" value={reviewTrade} onChange={(e) => setReviewTrade(e.target.value as Trade)}>{TRADES.map((tr) => <option key={tr} value={tr}>{TRADE_LABEL[tr]}</option>)}</select></div>
      <p>{review.stale ? <span className="font-semibold text-warning-ink">Changed since review</span> : REVIEW_LABEL[review.review.status]} · {review.done}/{review.total} checked{review.review.updatedAt ? ` · updated ${new Date(review.review.updatedAt).toLocaleString()} by ${review.review.reviewer || "unknown"}${review.review.revision ? ` against revision ${review.review.revision}` : " before first save"}` : ""}</p>
      {CHECKLIST[reviewTrade].map((c) => <label key={c.key} className="flex items-start gap-1"><input type="checkbox" disabled={!p.canEdit} checked={!!review.review.checks[c.key]} onChange={(e) => setReview({ checks: { ...review.review.checks, [c.key]: e.target.checked } })} />{c.label}</label>)}
      <select aria-label="Review status" disabled={!p.canEdit} className="h-8 w-full rounded border border-input bg-background px-2" value={review.review.status} onChange={(e) => setReview({ status: e.target.value as ReviewStatus })}>{(Object.keys(REVIEW_LABEL) as ReviewStatus[]).map((s) => <option key={s} value={s} disabled={s === "reviewed" && review.done < review.total}>{REVIEW_LABEL[s]}{s === "reviewed" && review.done < review.total ? " (check every item first)" : ""}</option>)}</select>
      <Textarea aria-label="Review note" rows={2} disabled={!p.canEdit} defaultValue={review.review.note} key={`${reviewTrade}-${review.review.updatedAt}`} onBlur={(e) => e.target.value !== review.review.note && setReview({ note: e.target.value })} placeholder="Review note (saved with the next revision)" />
    </div>

    <div className="flex flex-wrap gap-1"><Button size="sm" variant="outline" disabled={!t.items.length} onClick={print}><Printer className="h-3.5 w-3.5" />Printable coordination view</Button><Button size="sm" variant="outline" disabled={!t.items.length} onClick={() => void navigator.clipboard.writeText(scopeText(doc, p.title, p.latestRevision)).then(() => toast.success("Draft scope copied"), () => toast.error("Couldn't copy"))}><ClipboardCopy className="h-3.5 w-3.5" />Copy draft scope</Button></div>
    <p className="text-[11px] text-muted-foreground">Saved trade counts flow into "Review quantities for draft estimate" below as zero-price draft lines. Scheduling has no plan link yet — use the copied scope when booking trades.</p>
  </div>;
}

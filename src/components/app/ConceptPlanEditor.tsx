import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowDownToLine, DoorOpen, FilePlus2, Grid3X3, ImagePlus, Link2, Redo2, Ruler, Save, SquareDashed, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { useCompany } from "@/lib/company";
import { useCrm } from "@/components/app/CrmContext";
import { usePerms } from "@/lib/dash-role";
import { getConceptPlan, getConceptPlanRevision, getConceptPlanUnderlayUrl, saveConceptPlan, uploadConceptPlanUnderlay } from "@/lib/concept-plan.functions";
import { EMPTY_PLAN, closedPlanFaces, formatFeetInches, nearestWall, normalizePlanDocument, openingOnWall, planBounds, snapPlanPoint, summarizePlan, wallLength, type OpeningKind, type PlanDocument, type PlanNode, type PlanPoint, type PlanUnderlay, type WallKind } from "@/lib/concept-plan";
import { exportConceptPlanPdf, scaleLabel, type PdfScale } from "@/lib/concept-plan-pdf";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OpeningInspector, WallInspector } from "./PlanInspectors";
import { StormyPlanDraft } from "./StormyPlanDraft";
import { PlanViews } from "./PlanViews";
import { PhotoConceptPanel } from "./PhotoConceptPanel";
import { TradeCoordinationPanel, TradeOverlay, type TradeSelection, type TradeTool } from "./TradeCoordination";
import { itemPosition, placeAt, tradeChecks, tradesOf } from "@/lib/plan-trades";
import { emptyTrades, type PlanTrades } from "@/lib/plan-trades-model";

const uid = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
type Tool = "select" | "wall" | "door" | "window" | "garage" | "calibrate";
type Selection = { type: "wall" | "opening" | "node"; id: string } | null;
type Meta = { id: string | null; title: string; leadRecId: string | null; latestRevision: number; updatedAt: string | null };
type Revision = { revision: number; created_at: string };
type UnderlayView = { dataUrl: string; mime: string; aspectRatio: number };

async function fileBase64(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer()); let binary = "";
  for (let index = 0; index < bytes.length; index += 32768) binary += String.fromCharCode(...bytes.subarray(index, index + 32768));
  return btoa(binary);
}
function fitView(document: PlanDocument) {
  const bounds = planBounds(document); let minX = bounds.minX - 4, minY = bounds.minY - 4, maxX = bounds.maxX + 4, maxY = bounds.maxY + 4;
  if (document.underlay) { const height = document.underlay.widthFt / document.underlay.aspectRatio; minX = Math.min(minX, document.underlay.x - 2); minY = Math.min(minY, document.underlay.y - 2); maxX = Math.max(maxX, document.underlay.x + document.underlay.widthFt + 2); maxY = Math.max(maxY, document.underlay.y + height + 2); }
  return { minX, minY, width: Math.max(20, maxX - minX), height: Math.max(16, maxY - minY) };
}
async function referenceView(url: string, mime: string): Promise<UnderlayView> {
  if (mime === "application/pdf") {
    const pdfjs = await import("pdfjs-dist"); const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const pdf = await pdfjs.getDocument({ url }).promise, page = await pdf.getPage(1), viewport = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement("canvas"); canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d"); if (!context) throw new Error("PDF preview is not available");
    await page.render({ canvasContext: context, viewport, canvas }).promise;
    return { dataUrl: canvas.toDataURL("image/png"), mime: "image/png", aspectRatio: canvas.width / canvas.height };
  }
  const image = new Image(); image.crossOrigin = "anonymous"; image.src = url; await image.decode();
  const canvas = document.createElement("canvas"); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d"); if (!context) throw new Error("Image preview is not available");
  context.drawImage(image, 0, 0);
  return { dataUrl: canvas.toDataURL("image/png"), mime: "image/png", aspectRatio: image.naturalWidth / image.naturalHeight };
}

export function ConceptPlanEditor({ planId, leadId, onCreated }: { planId?: string; leadId?: string; onCreated: (planId: string) => void }) {
  const { active, displayName, email } = useCompany(), { leads, loaded: leadsLoaded } = useCrm(), perms = usePerms();
  const companyId = active.companyId;
  const [meta, setMeta] = useState<Meta>({ id: planId ?? null, title: "Untitled concept plan", leadRecId: leadId ?? null, latestRevision: 0, updatedAt: null });
  const [doc, setDoc] = useState<PlanDocument>(EMPTY_PLAN); const [history, setHistory] = useState<PlanDocument[]>([]);
  const [revisions, setRevisions] = useState<Revision[]>([]); const [viewingRevision, setViewingRevision] = useState<number | null>(null);
  const [loading, setLoading] = useState(!!planId); const [saving, setSaving] = useState(false); const [dirty, setDirty] = useState(false);
  const [tool, setTool] = useState<Tool>("wall"); const [wallKind, setWallKind] = useState<WallKind>("proposed"); const [selection, setSelection] = useState<Selection>(null);
  const [drawingFrom, setDrawingFrom] = useState<string | null>(null); const [chainStart, setChainStart] = useState<string | null>(null); const [dragNode, setDragNode] = useState<string | null>(null);
  const [underlay, setUnderlay] = useState<UnderlayView | null>(null); const [underlayBusy, setUnderlayBusy] = useState(false);
  const [calibration, setCalibration] = useState<PlanPoint[]>([]); const [calibrationFeet, setCalibrationFeet] = useState(10);
  const [pdfScale, setPdfScale] = useState<PdfScale>(4); const [exporting, setExporting] = useState(false);
  const [tradeMode, setTradeMode] = useState<"item" | "route" | "beam" | null>(null); const [tradeTool, setTradeTool] = useState<TradeTool>({ trade: "plumbing", kind: "sink" });
  const [routeDraft, setRouteDraft] = useState<{ fromId: string; waypoints: PlanPoint[] } | null>(null); const [beamStart, setBeamStart] = useState<PlanPoint | null>(null);
  const [tradeSel, setTradeSel] = useState<TradeSelection>(null); const [dragTrade, setDragTrade] = useState<{ kind: "item"; id: string } | { kind: "wp"; id: string; index: number } | null>(null);
  const tradeIssues = useMemo(() => tradeChecks(doc), [doc]);
  const svgRef = useRef<SVGSVGElement>(null); const counter = useRef(0);
  const canEdit = perms("proposals", "edit") !== "none";
  const selectedLead = meta.leadRecId ? leads.find((lead) => lead.id === meta.leadRecId) : undefined;
  const summary = useMemo(() => summarizePlan(doc), [doc]); const faces = useMemo(() => closedPlanFaces(doc), [doc]);
  const selectedWall = selection?.type === "wall" ? doc.walls.find((wall) => wall.id === selection.id) : undefined;
  const selectedOpening = selection?.type === "opening" ? doc.openings.find((opening) => opening.id === selection.id) : undefined;
  const openingWall = selectedOpening ? doc.walls.find((wall) => wall.id === selectedOpening.wallId) : undefined;

  // Read the latest document from a ref so the history push happens once (updater functions may run twice in development).
  const docRef = useRef(doc); docRef.current = doc;
  const commit = useCallback((next: PlanDocument | ((current: PlanDocument) => PlanDocument)) => {
    const current = docRef.current, value = normalizePlanDocument(typeof next === "function" ? next(current) : next);
    docRef.current = value; setHistory((items) => [...items.slice(-49), current]); setDoc(value); setDirty(true);
  }, []);
  const commitTrades = useCallback((fn: (t: PlanTrades, d: PlanDocument) => PlanTrades, note?: string) => {
    commit((current) => ({ ...current, trades: fn(current.trades ?? emptyTrades(), current) })); if (note) toast.success(`${note} — Undo reverses it in one step. Save to keep it.`);
  }, [commit]);
  const tradeItemDown = (id: string, event: React.PointerEvent) => {
    setTradeSel({ type: "item", id }); setSelection(null); if (!canEdit) return;
    if (tradeMode === "route") {
      if (!routeDraft) { setRouteDraft({ fromId: id, waypoints: [] }); return; }
      if (id === routeDraft.fromId) return;
      const draft = routeDraft, trade = tradeTool.trade;
      commitTrades((t, d) => { const from = t.items.find((i) => i.id === draft.fromId), to = t.items.find((i) => i.id === id); if (!from || !to) return t; return { ...t, routes: [...t.routes, { id: uid("TR"), trade, fromId: from.id, toId: to.id, waypoints: draft.waypoints.map((w) => ({ x: Math.round(w.x * 100) / 100, y: Math.round(w.y * 100) / 100 })), ends: { from: itemPosition(d, from), to: itemPosition(d, to) }, label: "", source: "manual" }] }; }, "Route drawn");
      setRouteDraft(null); return;
    }
    if (tradeMode) return;
    setHistory((items) => [...items.slice(-49), doc]); setDragTrade({ kind: "item", id }); (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
  };
  const loadUnderlay = useCallback(async (fileId: string, plan: string, existing: PlanUnderlay | null) => {
    setUnderlayBusy(true);
    try {
      const file = await getConceptPlanUnderlayUrl({ data: { companyId, planId: plan, fileId } });
      const view = await referenceView(file.signedUrl, file.mime); setUnderlay(view);
      if (!existing) {
        const bounds = planBounds(doc);
        commit((current) => ({ ...current, underlay: { fileId, name: file.name, x: bounds.minX, y: bounds.minY, widthFt: Math.max(10, bounds.width), aspectRatio: view.aspectRatio, opacity: 0.35, calibrated: false } }));
      }
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not render the reference"); }
    finally { setUnderlayBusy(false); }
  }, [companyId, commit, doc]);

  useEffect(() => {
    if (!planId) return; let current = true; setLoading(true);
    void getConceptPlan({ data: { companyId, planId } }).then(async (result) => {
      if (!current) return;
      setMeta({ id: result.plan.id, title: result.plan.title, leadRecId: result.plan.lead_rec_id, latestRevision: result.plan.latest_revision, updatedAt: result.plan.updated_at });
      setDoc(result.document); setView(fitView(result.document)); setRevisions(result.revisions); setViewingRevision(result.plan.latest_revision); setDirty(false); setHistory([]);
      if (result.document.underlay) await loadUnderlay(result.document.underlay.fileId, planId, result.document.underlay);
    }).catch((error) => toast.error(error.message)).finally(() => current && setLoading(false));
    return () => { current = false; };
  }, [companyId, planId]); // Initial saved revision only; underlay changes must not reload the plan.

  const pointFromEvent = (event: { clientX: number; clientY: number }): PlanPoint | null => {
    const matrix = svgRef.current?.getScreenCTM(); if (!matrix) return null;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x: point.x, y: -point.y };
  };
  const addWallPoint = (point: PlanPoint) => {
    const start = drawingFrom ? doc.nodes.find((node) => node.id === drawingFrom) : undefined;
    const snapped = snapPlanPoint(point, doc.nodes, doc.gridInches, start, doc.orthogonalSnap);
    if (!drawingFrom) {
      const id = snapped.nodeId ?? uid("N"); commit((current) => ({ ...current, nodes: snapped.nodeId ? current.nodes : [...current.nodes, { id, x: snapped.x, y: snapped.y }] }));
      setDrawingFrom(id); setChainStart(id); setSelection({ type: "node", id }); return;
    }
    if (snapped.nodeId === drawingFrom) return;
    const target = snapped.nodeId ?? uid("N"), wallId = uid("W");
    commit((current) => ({ ...current, nodes: snapped.nodeId ? current.nodes : [...current.nodes, { id: target, x: snapped.x, y: snapped.y }], walls: [...current.walls, { id: wallId, a: drawingFrom, b: target, kind: wallKind }] }));
    setSelection({ type: "wall", id: wallId });
    if (target === chainStart) { setDrawingFrom(null); setChainStart(null); toast.success("Closed area saved in this draft"); }
    else setDrawingFrom(target);
  };
  const canvasDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 || !canEdit || dragNode) return; const point = pointFromEvent(event); if (!point) return;
    if (tradeMode === "item") { const at = placeAt(doc, point), item = { id: uid("TI"), trade: tradeTool.trade, kind: tradeTool.kind, ...at, label: "", source: "manual" as const }; commitTrades((t) => ({ ...t, visible: { ...t.visible, [item.trade]: true }, items: [...t.items, item] })); setTradeSel({ type: "item", id: item.id }); return; }
    if (tradeMode === "route") { if (routeDraft) setRouteDraft({ ...routeDraft, waypoints: [...routeDraft.waypoints, point] }); else toast.error("Click a symbol to start the route"); return; }
    if (tradeMode === "beam") { if (!beamStart) { setBeamStart(point); return; } const a = beamStart; commitTrades((t) => ({ ...t, beams: [...t.beams, { id: uid("TB"), a: { x: Math.round(a.x * 100) / 100, y: Math.round(a.y * 100) / 100 }, b: { x: Math.round(point.x * 100) / 100, y: Math.round(point.y * 100) / 100 }, label: `Beam ${tradesOf(doc).beams.length + 1}` }] }), "Modeled beam added"); setBeamStart(null); return; }
    setTradeSel(null);
    if (tool === "wall") { addWallPoint(point); return; }
    if (["door", "window", "garage"].includes(tool)) {
      const nearest = nearestWall(point, doc); if (!nearest || nearest.distance > 0.75) { toast.error("Click closer to a wall to attach the opening"); return; }
      const length = tool === "garage" ? 8 : 3, max = wallLength(nearest.wall, doc.nodes);
      const offset = Math.max(0, Math.min(max - length, Math.round((nearest.offsetFt - length / 2) * 12) / 12));
      const opening = { id: uid("O"), wallId: nearest.wall.id, offsetFt: offset, lengthFt: Math.min(length, max), kind: tool as OpeningKind };
      commit((current) => ({ ...current, openings: [...current.openings, opening] })); setSelection({ type: "opening", id: opening.id }); return;
    }
    if (tool === "calibrate") {
      if (!doc.underlay) return;
      const reference = doc.underlay, inside = point.x >= reference.x && point.x <= reference.x + reference.widthFt && point.y >= reference.y && point.y <= reference.y + reference.widthFt / reference.aspectRatio;
      if (!inside) { toast.error("Choose two points on the reference underlay"); return; }
      setCalibration((current) => [...current.slice(-1), point]); return;
    }
    const nearest = nearestWall(point, doc); setSelection(nearest && nearest.distance < 0.5 ? { type: "wall", id: nearest.wall.id } : null);
  };
  const canvasMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (dragTrade) {
      const point = pointFromEvent(event); if (!point) return;
      setDoc((current) => { const t = current.trades; if (!t) return current;
        if (dragTrade.kind === "item") return { ...current, trades: { ...t, items: t.items.map((i) => i.id === dragTrade.id ? { ...i, ...placeAt(current, point) } : i) } };
        return { ...current, trades: { ...t, routes: t.routes.map((r) => r.id === dragTrade.id ? { ...r, waypoints: r.waypoints.map((w, k) => k === dragTrade.index ? { x: Math.round(point.x * 4) / 4, y: Math.round(point.y * 4) / 4 } : w) } : r) } }; });
      setDirty(true); return;
    }
    if (!dragNode) return; const point = pointFromEvent(event); if (!point) return;
    const snapped = snapPlanPoint(point, doc.nodes.filter((node) => node.id !== dragNode), doc.gridInches);
    setDoc((current) => ({ ...current, nodes: current.nodes.map((node) => node.id === dragNode ? { ...node, x: snapped.x, y: snapped.y } : node) })); setDirty(true);
  };
  const closeRoom = () => {
    if (!drawingFrom || !chainStart || drawingFrom === chainStart) return;
    const wallId = uid("W"); commit((current) => ({ ...current, walls: [...current.walls, { id: wallId, a: drawingFrom, b: chainStart, kind: wallKind }] }));
    setDrawingFrom(null); setChainStart(null); setSelection({ type: "wall", id: wallId });
  };
  const undo = () => {
    const previous = history.at(-1); if (!previous) return; setDoc(previous); setHistory((items) => items.slice(0, -1)); setDirty(true); setSelection(null); setDrawingFrom(null); setChainStart(null);
  };
  const save = async () => {
    if (!canEdit || saving) return; if (meta.leadRecId && leadsLoaded && !selectedLead) { toast.error("The selected lead is not available in your access"); return; }
    setSaving(true);
    try {
      const result = await saveConceptPlan({ data: { companyId, planId: meta.id, title: meta.title, leadRecId: meta.leadRecId, baseRevision: meta.latestRevision, document: doc } });
      const first = !meta.id;
      setMeta({ id: result.plan.id, title: result.plan.title, leadRecId: result.plan.lead_rec_id, latestRevision: result.plan.latest_revision, updatedAt: result.plan.updated_at });
      setRevisions((current) => [{ revision: result.revision.revision, created_at: result.revision.created_at }, ...current]); setViewingRevision(result.revision.revision); setView(fitView(doc)); setDirty(false); setHistory([]);
      toast.success(`Plan revision ${result.revision.revision} saved`); if (first) onCreated(result.plan.id);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not save plan"); }
    finally { setSaving(false); }
  };
  const openRevision = async (revision: number) => {
    if (!meta.id) return;
    try {
      const result = await getConceptPlanRevision({ data: { companyId, planId: meta.id, revision } });
      setDoc(result.document); setView(fitView(result.document)); setViewingRevision(revision); setSelection(null); setDrawingFrom(null); setChainStart(null); setHistory([]); setDirty(false);
      if (result.document.underlay) await loadUnderlay(result.document.underlay.fileId, meta.id, result.document.underlay); else setUnderlay(null);
      if (revision !== meta.latestRevision) toast.info(`Viewing revision ${revision}; saving will create a new revision from this copy`);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not open revision"); }
  };
  const upload = async (file: File | undefined) => {
    if (!file) return; if (!meta.id || dirty) { toast.error("Save the current plan revision before adding a reference"); return; }
    setUnderlayBusy(true);
    try {
      const fileRow = await uploadConceptPlanUnderlay({ data: { companyId, planId: meta.id, name: file.name, mime: file.type, dataBase64: await fileBase64(file) } });
      await loadUnderlay(fileRow.id, meta.id, null); toast.success("Private reference added; calibrate its scale before relying on dimensions");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not upload reference"); setUnderlayBusy(false); }
  };
  const applyCalibration = () => {
    if (!doc.underlay || calibration.length !== 2) return;
    const current = Math.hypot(calibration[1]!.x - calibration[0]!.x, calibration[1]!.y - calibration[0]!.y);
    if (current < 0.01 || !(calibrationFeet > 0)) { toast.error("Enter a known distance greater than zero"); return; }
    const factor = calibrationFeet / current;
    commit((document) => ({ ...document, underlay: document.underlay ? { ...document.underlay, widthFt: document.underlay.widthFt * factor, calibrated: true } : null }));
    setCalibration([]); setTool("select"); toast.success("Underlay scale calibrated manually; field verification is still required");
  };
  const exportPdf = async () => {
    if (!meta.id || dirty || !meta.latestRevision) return; setExporting(true);
    try {
      const blob = await exportConceptPlanPdf(doc, { title: meta.title, revision: meta.latestRevision, company: active.name, ...(selectedLead ? { customer: selectedLead.name, address: selectedLead.address } : {}), ...(meta.updatedAt ? { createdAt: meta.updatedAt } : {}) }, pdfScale, doc.underlay && underlay ? { dataUrl: underlay.dataUrl, mime: underlay.mime } : null);
      const url = URL.createObjectURL(blob), anchor = document.createElement("a"); anchor.href = url; anchor.download = `${meta.title.replace(/[^\w.-]+/g, "-")}-r${meta.latestRevision}.pdf`; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast.success("Scaled concept PDF exported");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not export PDF"); }
    finally { setExporting(false); }
  };

  // Keep the viewport stable while chaining points; auto-fitting moved the next click off-canvas.
  const [view, setView] = useState(() => fitView(EMPTY_PLAN));
  const grid = useMemo(() => {
    const lines: { x1: number; y1: number; x2: number; y2: number; major: boolean }[] = [];
    for (let x = Math.floor(view.minX); x <= Math.ceil(view.minX + view.width) && lines.length < 400; x++) lines.push({ x1: x, y1: view.minY, x2: x, y2: view.minY + view.height, major: x % 5 === 0 });
    for (let y = Math.floor(view.minY); y <= Math.ceil(view.minY + view.height) && lines.length < 800; y++) lines.push({ x1: view.minX, y1: y, x2: view.minX + view.width, y2: y, major: y % 5 === 0 });
    return lines;
  }, [view]);

  if (loading) return <Card className="p-6 text-sm text-muted-foreground">Loading saved plan…</Card>;
  return <div className="space-y-4">
    <Card className="p-3 sm:p-4"><div className="grid gap-3 lg:grid-cols-[1.2fr_1.5fr_auto] lg:items-end">
      <div><Label htmlFor="plan-title">Plan name</Label><Input id="plan-title" value={meta.title} disabled={!canEdit} onChange={(event) => { setMeta((current) => ({ ...current, title: event.target.value })); setDirty(true); }} maxLength={160} /></div>
      <div><Label htmlFor="plan-lead">Customer / property (optional; associate later)</Label><select id="plan-lead" aria-label="Associated lead" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" disabled={!canEdit} value={meta.leadRecId ?? ""} onChange={(event) => { setMeta((current) => ({ ...current, leadRecId: event.target.value || null })); setDirty(true); }}><option value="">No lead — standalone concept plan</option>{leads.map((lead) => <option key={lead.id} value={lead.id}>{lead.name} · {lead.address}</option>)}</select>{meta.leadRecId && leadsLoaded && !selectedLead && <p className="mt-1 text-xs text-destructive">This lead is not available in your access.</p>}</div>
      <Button onClick={() => void save()} disabled={!canEdit || saving || !dirty || !meta.title.trim()}><Save className="h-4 w-4" />{saving ? "Saving…" : meta.latestRevision ? "Save new revision" : "Save plan"}</Button>
    </div><div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span className="rounded bg-muted px-2 py-1 font-semibold text-foreground">{meta.latestRevision ? `Saved revision ${meta.latestRevision}` : "Unsaved blank plan"}</span>{viewingRevision !== null && viewingRevision !== meta.latestRevision && <span className="rounded bg-warning/15 px-2 py-1 text-warning-ink">Viewing revision {viewingRevision}; save creates a new revision</span>}{dirty && <span className="rounded bg-warning/15 px-2 py-1 text-warning-ink">Unsaved changes</span>}<span>Concept drawing for customer review and estimating only — not for construction.</span></div></Card>

    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
      <Card className="min-w-0 overflow-hidden"><div className="flex flex-wrap gap-1 border-b border-border p-2">
        <Button size="sm" variant={tool === "select" ? "default" : "outline"} onClick={() => { setTool("select"); setDrawingFrom(null); setTradeMode(null); }}>Select / edit</Button>
        <Button size="sm" variant={tool === "wall" ? "default" : "outline"} onClick={() => setTool("wall")}><SquareDashed className="h-4 w-4" />Draw walls</Button>
        <Button size="sm" variant={tool === "door" ? "default" : "outline"} onClick={() => setTool("door")}><DoorOpen className="h-4 w-4" />Door</Button>
        <Button size="sm" variant={tool === "window" ? "default" : "outline"} onClick={() => setTool("window")}>Window</Button>
        <Button size="sm" variant={tool === "garage" ? "default" : "outline"} onClick={() => setTool("garage")}>Garage opening</Button>
        <Button size="sm" variant="outline" onClick={undo} disabled={!history.length}><Undo2 className="h-4 w-4" />Undo</Button>
        {drawingFrom && <Button size="sm" variant="secondary" onClick={closeRoom}>Close room</Button>}
      </div><div className="flex flex-wrap gap-3 border-b border-border bg-muted/30 px-3 py-2 text-xs">
        <Button type="button" size="sm" variant="outline" onClick={() => setView(fitView(doc))}>Fit plan</Button>
        <label className="flex items-center gap-1">Wall <select aria-label="New wall status" className="rounded border border-input bg-background px-2 py-1" value={wallKind} onChange={(event) => setWallKind(event.target.value as WallKind)}><option value="proposed">Proposed</option><option value="existing">Existing</option></select></label>
        <label className="flex items-center gap-1"><Grid3X3 className="h-3.5 w-3.5" />Grid <select aria-label="Grid snap" className="rounded border border-input bg-background px-2 py-1" value={doc.gridInches} onChange={(event) => commit((current) => ({ ...current, gridInches: Number(event.target.value) }))}><option value="1">1 inch</option><option value="3">3 inches</option><option value="6">6 inches</option><option value="12">12 inches</option></select></label>
        <label className="flex items-center gap-1"><input type="checkbox" checked={doc.orthogonalSnap} onChange={(event) => commit((current) => ({ ...current, orthogonalSnap: event.target.checked }))} />Orthogonal snap</label>
        <span className="ml-auto text-muted-foreground">Click connected points · click the first point to close · drag shared endpoints in Select</span>
      </div>
      <div className="h-[560px] max-h-[68vh] min-h-[420px] bg-muted/20 sm:h-[640px]">
        <svg ref={svgRef} aria-label="Plan drawing canvas" className="h-full w-full touch-none select-none" viewBox={`${view.minX} ${-view.minY - view.height} ${view.width} ${view.height}`} onPointerDown={canvasDown} onPointerMove={canvasMove} onPointerUp={() => { setDragNode(null); setDragTrade(null); }} onPointerCancel={() => { setDragNode(null); setDragTrade(null); }}>
          <rect x={view.minX} y={-view.minY - view.height} width={view.width} height={view.height} fill="var(--card)" />
          {doc.underlay && underlay && <image href={underlay.dataUrl} x={doc.underlay.x} y={-doc.underlay.y - doc.underlay.widthFt / doc.underlay.aspectRatio} width={doc.underlay.widthFt} height={doc.underlay.widthFt / doc.underlay.aspectRatio} opacity={doc.underlay.opacity} preserveAspectRatio="none" />}
          {grid.map((line, index) => <line key={index} x1={line.x1} y1={-line.y1} x2={line.x2} y2={-line.y2} stroke="var(--border)" strokeWidth={line.major ? 0.06 : 0.025} opacity={line.major ? 0.75 : 0.4} />)}
          {faces.map((face, index) => <polygon key={index} points={face.nodeIds.map((id) => { const node = doc.nodes.find((item) => item.id === id)!; return `${node.x},${-node.y}`; }).join(" ")} fill={face.hasProposed ? "var(--primary)" : "var(--muted-foreground)"} opacity={0.09} pointerEvents="none" />)}
          {doc.walls.map((wall) => { const a = doc.nodes.find((node) => node.id === wall.a), b = doc.nodes.find((node) => node.id === wall.b); if (!a || !b) return null; const length = wallLength(wall, doc.nodes), selected = selection?.type === "wall" && selection.id === wall.id; return <g key={wall.id}><line x1={a.x} y1={-a.y} x2={b.x} y2={-b.y} stroke={selected ? "var(--ring)" : wall.kind === "proposed" ? "var(--primary)" : "var(--muted-foreground)"} strokeWidth={selected ? 0.38 : wall.kind === "proposed" ? 0.28 : 0.2} strokeDasharray={wall.kind === "existing" ? "0.7 0.4" : undefined} /><text x={(a.x + b.x) / 2} y={-(a.y + b.y) / 2 - 0.35} textAnchor="middle" fontSize={0.65} fill="var(--foreground)" stroke="var(--card)" strokeWidth={0.12} paintOrder="stroke">{formatFeetInches(length)}</text></g>; })}
          {doc.openings.map((opening) => { const wall = doc.walls.find((item) => item.id === opening.wallId); if (!wall) return null; const placed = openingOnWall(opening, wall, doc.nodes); if (!placed) return null; const selected = selection?.type === "opening" && selection.id === opening.id; return <g key={opening.id}><line x1={placed.start.x} y1={-placed.start.y} x2={placed.end.x} y2={-placed.end.y} stroke="var(--card)" strokeWidth={0.52} /><line x1={placed.start.x} y1={-placed.start.y} x2={placed.end.x} y2={-placed.end.y} stroke={selected ? "var(--ring)" : "var(--accent-foreground)"} strokeWidth={0.2} strokeDasharray={opening.kind === "window" ? "0.25 0.18" : undefined} /><text x={placed.midpoint.x} y={-placed.midpoint.y + 0.75} textAnchor="middle" fontSize={0.5} fill="var(--foreground)" stroke="var(--card)" strokeWidth={0.1} paintOrder="stroke">{opening.style === "french" ? "FRENCH WIN" : opening.kind.toUpperCase()}</text></g>; })}
          {(doc.additions ?? []).filter((a) => a.type === "pergola").map((a) => <g key={a.id} pointerEvents="none" aria-label="Pergola footprint"><rect x={a.footprint.x} y={-a.footprint.y - a.footprint.h} width={a.footprint.w} height={a.footprint.h} fill="none" stroke="var(--primary)" strokeWidth={0.12} strokeDasharray="0.5 0.35" />{a.posts.map((post) => <rect key={post.id} x={post.x - 0.25} y={-post.y - 0.25} width={0.5} height={0.5} fill="var(--primary)" />)}</g>)}
          {(doc.labels ?? []).map((label) => <g key={label.id} pointerEvents="none"><text x={label.x} y={-label.y} textAnchor="middle" fontSize={0.95} fontWeight="700" fill="var(--foreground)" stroke="var(--card)" strokeWidth={0.12} paintOrder="stroke">{label.text}</text>{label.detail && <text x={label.x} y={-label.y + 1} textAnchor="middle" fontSize={0.55} fill="var(--muted-foreground)" stroke="var(--card)" strokeWidth={0.08} paintOrder="stroke">{label.detail}</text>}</g>)}
          {doc.concept && <text x={planBounds(doc).minX} y={-planBounds(doc).maxY - 1.2} fontSize={0.9} fontWeight="700" fill="var(--warning-ink)" pointerEvents="none">CONCEPT SKETCH · DRAFTED WITH STORMY · NOT FOR CONSTRUCTION</text>}
          {!doc.labels?.length && faces.filter((face) => face.hasProposed).map((face, index) => <g key={`area-${index}`} pointerEvents="none"><text x={face.centroid.x} y={-face.centroid.y} textAnchor="middle" fontSize={0.85} fontWeight="700" fill="var(--foreground)">{face.areaSqft.toFixed(2)} sq ft</text><text x={face.centroid.x} y={-face.centroid.y - 0.85} textAnchor="middle" fontSize={0.45} fill="var(--muted-foreground)">ADDED AREA</text></g>)}
          {tool === "select" && doc.nodes.map((node) => <circle key={node.id} cx={node.x} cy={-node.y} r={0.32} fill="var(--card)" stroke="var(--primary)" strokeWidth={0.12} className="cursor-move" onPointerDown={(event) => { event.stopPropagation(); if (!canEdit) return; setHistory((items) => [...items.slice(-49), doc]); setDragNode(node.id); setSelection({ type: "node", id: node.id }); event.currentTarget.setPointerCapture(event.pointerId); }}><title>Drag shared endpoint; connected walls stay attached</title></circle>)}
          {drawingFrom && <text x={doc.nodes.find((node) => node.id === drawingFrom)?.x ?? 0} y={-(doc.nodes.find((node) => node.id === drawingFrom)?.y ?? 0) + 1} fontSize={0.5} fill="var(--primary)">DRAWING FROM HERE</text>}
          <TradeOverlay doc={doc} selection={tradeSel} editable={canEdit && !tradeMode} issues={tradeIssues} onSelect={(s) => { setTradeSel(s); setSelection(null); }} onItemDown={tradeItemDown} onWaypointDown={(id, index, event) => { if (!canEdit) return; setHistory((items) => [...items.slice(-49), doc]); setDragTrade({ kind: "wp", id, index }); (event.currentTarget as Element).setPointerCapture?.(event.pointerId); }} />
          {routeDraft && (() => { const from = tradesOf(doc).items.find((i) => i.id === routeDraft.fromId); if (!from) return null; const pts = [itemPosition(doc, from), ...routeDraft.waypoints]; return <polyline points={pts.map((q) => `${q.x},${-q.y}`).join(" ")} fill="none" stroke="var(--ring)" strokeWidth={0.12} strokeDasharray="0.3 0.2" pointerEvents="none" />; })()}
          {beamStart && <circle cx={beamStart.x} cy={-beamStart.y} r={0.3} fill="var(--muted-foreground)" pointerEvents="none" />}
          {calibration.map((point, index) => <circle key={index} cx={point.x} cy={-point.y} r={0.35} fill="var(--destructive)" />)}
        </svg>
      </div><div className="grid grid-cols-2 gap-2 border-t border-border p-3 text-center sm:grid-cols-5"><div><p className="text-xs text-muted-foreground">Closed added area</p><p className="font-display text-xl font-bold" aria-live="polite">{summary.addedAreaSqft.toFixed(2)} sq ft</p></div><div><p className="text-xs text-muted-foreground">Closed areas</p><p className="font-semibold">{summary.closedAreaCount}</p></div><div><p className="text-xs text-muted-foreground">Proposed walls</p><p className="font-semibold">{summary.proposedWallFt.toFixed(2)} ft</p></div><div><p className="text-xs text-muted-foreground">Existing walls</p><p className="font-semibold">{summary.existingWallFt.toFixed(2)} ft</p></div><div><p className="text-xs text-muted-foreground">Openings</p><p className="font-semibold">{summary.doors + summary.windows + summary.garageOpenings}</p></div></div>{doc.concept && <p className="border-t border-border bg-warning/10 px-3 py-2 text-xs text-warning-ink" aria-label="Concept sketch summary">Concept sketch · computed living area {doc.concept.computedLivingSqft.toLocaleString()} sq ft vs target {Number(doc.concept.program.targetLivingSqft).toLocaleString()} sq ft · garage {doc.concept.garageSqft ? `${doc.concept.garageSqft} sq ft, counted separately` : "none"} · the closed-area total above includes the garage.</p>}<PlanViews doc={doc} /></Card>

      <div className="space-y-4"><Card className="p-4"><StormyPlanDraft companyId={companyId} planId={meta.id} leadRecId={meta.leadRecId} doc={doc} canEdit={canEdit} onApply={(next, note) => { commit(next); setView(fitView(next)); setSelection(null); setDrawingFrom(null); setChainStart(null); toast.success(`${note} — Undo reverses it in one step. Save to keep it.`); }} /></Card><Card className="p-4"><TradeCoordinationPanel doc={doc} canEdit={canEdit} companyId={companyId} planId={meta.id} leadRecId={meta.leadRecId} title={meta.title} latestRevision={meta.latestRevision} dirty={dirty} reviewer={displayName || email} mode={tradeMode} setMode={(m) => { setTradeMode(m); setRouteDraft(null); setBeamStart(null); if (m) { setTool("select"); setDrawingFrom(null); } }} tool={tradeTool} setTool={setTradeTool} routeDraft={routeDraft ? { fromId: routeDraft.fromId, waypoints: routeDraft.waypoints.length } : null} onFinishRoute={() => setRouteDraft(null)} onCancelRoute={() => setRouteDraft(null)} selection={tradeSel} setSelection={setTradeSel} commitTrades={commitTrades} /></Card><Card className="p-4"><PhotoConceptPanel companyId={companyId} planId={meta.id} doc={doc} canEdit={canEdit} onApply={(next, note) => { commit(next); setView(fitView(next)); setSelection(null); setDrawingFrom(null); setChainStart(null); toast.success(`${note} — Undo reverses it in one step. Save to keep it.`); }} /></Card><Card className="p-4">{selectedWall ? <WallInspector key={`${selectedWall.id}-${wallLength(selectedWall, doc.nodes)}`} wall={selectedWall} nodes={doc.nodes} onApply={(length, kind) => { const a = doc.nodes.find((node) => node.id === selectedWall.a), b = doc.nodes.find((node) => node.id === selectedWall.b); if (!a || !b) return; const current = wallLength(selectedWall, doc.nodes); const ratio = length / current; commit((document) => ({ ...document, nodes: document.nodes.map((node) => node.id === b.id ? { ...node, x: a.x + (b.x - a.x) * ratio, y: a.y + (b.y - a.y) * ratio } : node), walls: document.walls.map((wall) => wall.id === selectedWall.id ? { ...wall, kind } : wall) })); }} /> : selectedOpening && openingWall ? <OpeningInspector key={`${selectedOpening.id}-${selectedOpening.offsetFt}-${selectedOpening.lengthFt}`} opening={selectedOpening} wall={openingWall} nodes={doc.nodes} onApply={(offset, length, kind, style) => commit((document) => ({ ...document, openings: document.openings.map((opening) => opening.id === selectedOpening.id ? { ...opening, offsetFt: offset, lengthFt: length, kind, ...(kind === "window" ? { style } : {}) } : opening) }))} /> : <div><p className="font-semibold">Plan tools</p><p className="mt-1 text-sm text-muted-foreground">Select a wall or opening for exact feet/inches. Existing walls are dashed; proposed walls are solid. Openings stay attached when shared endpoints move.</p></div>}</Card>
        <Card className="space-y-3 p-4"><div className="flex items-center gap-2"><ImagePlus className="h-4 w-4" /><h2 className="font-semibold">Reference underlay</h2></div><p className="text-xs text-muted-foreground">PNG, JPEG, WebP or first PDF page · private to authorized plan users · maximum 8 MB.</p><input aria-label="Reference image or PDF" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" disabled={!meta.id || dirty || underlayBusy || !canEdit} onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ""; }} className="w-full text-xs" />{underlayBusy && <p className="text-xs text-muted-foreground">Rendering private reference…</p>}{doc.underlay && <><p className="text-xs">{doc.underlay.name} · {doc.underlay.calibrated ? "Manually calibrated" : "Not calibrated"}</p><label className="block text-xs">Opacity <input aria-label="Underlay opacity" className="w-full" type="range" min="0.05" max="1" step="0.05" value={doc.underlay.opacity} onChange={(event) => commit((current) => ({ ...current, underlay: current.underlay ? { ...current.underlay, opacity: Number(event.target.value) } : null }))} /></label><Button size="sm" variant={tool === "calibrate" ? "default" : "outline"} onClick={() => { setTool("calibrate"); setCalibration([]); }}><Ruler className="h-4 w-4" />Calibrate scale</Button>{tool === "calibrate" && <div className="space-y-2 rounded bg-muted/40 p-2 text-xs"><p>Click two points on the reference ({calibration.length}/2), then enter their real distance.</p><Label htmlFor="calibration-distance">Known distance (feet)</Label><Input id="calibration-distance" type="number" min="0.01" step="any" value={calibrationFeet} onChange={(event) => setCalibrationFeet(Number(event.target.value))} /><Button size="sm" disabled={calibration.length !== 2} onClick={applyCalibration}>Apply calibration</Button></div>}</>}</Card>
        <Card className="space-y-3 p-4"><h2 className="font-semibold">Revision history</h2>{meta.id ? <select aria-label="Open plan revision" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={viewingRevision ?? meta.latestRevision} onChange={(event) => void openRevision(Number(event.target.value))}>{revisions.map((revision) => <option key={revision.revision} value={revision.revision}>Revision {revision.revision} · {new Date(revision.created_at).toLocaleString()}</option>)}</select> : <p className="text-sm text-muted-foreground">Save the blank plan to create revision 1.</p>}<p className="text-xs text-muted-foreground">Revisions are immutable. Saving an older copy creates a new revision and never changes its source.</p></Card>
        <Card className="space-y-3 p-4"><h2 className="font-semibold">Scaled PDF & estimate</h2><Label htmlFor="pdf-scale">Page scale · US Letter landscape</Label><select id="pdf-scale" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={pdfScale} onChange={(event) => setPdfScale(Number(event.target.value) as PdfScale)}>{([2, 4, 8, 16] as const).map((scale) => <option key={scale} value={scale}>{scaleLabel(scale)}</option>)}</select><Button className="w-full" disabled={!meta.id || dirty || exporting || !doc.walls.length} onClick={() => void exportPdf()}><ArrowDownToLine className="h-4 w-4" />{exporting ? "Building PDF…" : "Export scaled PDF"}</Button>{meta.leadRecId && meta.latestRevision > 0 ? <Button className="w-full" variant="outline" asChild disabled={dirty || !(summary.addedAreaSqft > 0)}><Link to="/dashboard/estimates" search={{ new: true, lead: meta.leadRecId, plan: meta.id!, revision: meta.latestRevision }}><FilePlus2 className="h-4 w-4" />Review quantities for draft estimate</Link></Button> : <p className="text-xs text-muted-foreground">Associate an authorized lead and save a closed area to review quantities in a draft estimate.</p>}{dirty && <p className="text-xs text-warning-ink">Save the current revision before PDF export or estimate handoff.</p>}</Card>
      </div>
    </div>
  </div>;
}

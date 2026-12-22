import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowDownToLine, DoorOpen, FilePlus2, Grid3X3, ImagePlus, Redo2, Ruler, Save, SquareDashed, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { useCompany } from "@/lib/company";
import { useCrm } from "@/components/app/CrmContext";
import { usePerms } from "@/lib/dash-role";
import { getConceptPlan, getConceptPlanRevision, getConceptPlanUnderlayUrl, saveConceptPlan, uploadConceptPlanUnderlay } from "@/lib/concept-plan.functions";
import { calibrateUnderlay, EMPTY_PLAN, closedPlanFaces, formatFeetInches, nearestWall, normalizePlanDocument, openingOnWall, planBounds, snapPlanPoint, summarizePlan, wallLength, type OpeningKind, type PlanDocument, type PlanPoint, type PlanUnderlay, type WallKind } from "@/lib/concept-plan";
import { normalizePlanProject, planSaveErrorMessage, projectFloor, serializePlanProject, singleFloorProject, summarizeProject, updateFloorDocument, updateStairMarker, type PlanProject, type StairMarker } from "@/lib/plan-floors";
import { exportPlanProjectPdf, scaleLabel, type PdfScale } from "@/lib/concept-plan-pdf";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OpeningInspector, WallInspector } from "./PlanInspectors";
import { StormyPlanDraft } from "./StormyPlanDraft";
import { PlanViews } from "./PlanViews";
import { PhotoConceptPanel } from "./PhotoConceptPanel";
import { TradeCoordinationPanel, TradeOverlay, type TradeSelection, type TradeTool } from "./TradeCoordination";
import { FloorManager } from "./FloorManager";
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
  const [project, setProject] = useState<PlanProject>(() => singleFloorProject(EMPTY_PLAN));
  const [activeFloorId, setActiveFloorId] = useState("floor-ground");
  const activeFloor = projectFloor(project, activeFloorId), doc = activeFloor.document;
  const [history, setHistory] = useState<PlanProject[]>([]);
  const [revisions, setRevisions] = useState<Revision[]>([]); const [viewingRevision, setViewingRevision] = useState<number | null>(null);
  const [loading, setLoading] = useState(!!planId); const [saving, setSaving] = useState(false); const [dirty, setDirty] = useState(false);
  const [tool, setTool] = useState<Tool>("wall"); const [wallKind, setWallKind] = useState<WallKind>("proposed"); const [selection, setSelection] = useState<Selection>(null);
  const [drawingFrom, setDrawingFrom] = useState<string | null>(null); const [chainStart, setChainStart] = useState<string | null>(null); const [dragNode, setDragNode] = useState<string | null>(null);
  const [underlay, setUnderlay] = useState<UnderlayView | null>(null); const [underlayBusy, setUnderlayBusy] = useState(false);
  const [calibration, setCalibration] = useState<PlanPoint[]>([]); const [calibrationFeet, setCalibrationFeet] = useState(10); const [calibrationError, setCalibrationError] = useState("");
  const [pdfScale, setPdfScale] = useState<PdfScale>(4); const [pdfFloor, setPdfFloor] = useState<"active" | "all">("active"); const [exporting, setExporting] = useState(false);
  const [tradeMode, setTradeMode] = useState<"item" | "route" | "beam" | null>(null); const [tradeTool, setTradeTool] = useState<TradeTool>({ trade: "plumbing", kind: "sink" });
  const [routeDraft, setRouteDraft] = useState<{ fromId: string; waypoints: PlanPoint[] } | null>(null); const [beamStart, setBeamStart] = useState<PlanPoint | null>(null);
  const [tradeSel, setTradeSel] = useState<TradeSelection>(null); const [dragTrade, setDragTrade] = useState<{ kind: "item"; id: string } | { kind: "wp"; id: string; index: number } | null>(null);
  const [selectedStairId, setSelectedStairId] = useState<string | null>(null), [dragStair, setDragStair] = useState<{ stairId: string; floorId: string } | null>(null);
  const tradeIssues = useMemo(() => tradeChecks(doc), [doc]);
  const svgRef = useRef<SVGSVGElement>(null);
  const canEdit = perms("proposals", "edit") !== "none";
  const selectedLead = meta.leadRecId ? leads.find((lead) => lead.id === meta.leadRecId) : undefined;
  const summary = useMemo(() => summarizePlan(doc), [doc]), projectSummary = useMemo(() => summarizeProject(project), [project]); const faces = useMemo(() => closedPlanFaces(doc), [doc]);
  const selectedWall = selection?.type === "wall" ? doc.walls.find((wall) => wall.id === selection.id) : undefined;
  const selectedOpening = selection?.type === "opening" ? doc.openings.find((opening) => opening.id === selection.id) : undefined;
  const openingWall = selectedOpening ? doc.walls.find((wall) => wall.id === selectedOpening.wallId) : undefined;
  const belowFloor = activeFloor.showBelow ? project.floors.find((floor) => floor.level === activeFloor.level - 1) : undefined;

  const projectRef = useRef(project); projectRef.current = project;
  const docRef = useRef(doc); docRef.current = doc;
  const pushHistory = useCallback(() => { setHistory((items) => [...items.slice(-49), projectRef.current]); }, []);
  const commitProject = useCallback((next: PlanProject | ((current: PlanProject) => PlanProject)) => {
    const current = projectRef.current, value = normalizePlanProject(typeof next === "function" ? next(current) : next);
    projectRef.current = value; setHistory((items) => [...items.slice(-49), current]); setProject(value); setDirty(true);
  }, []);
  const commit = useCallback((next: PlanDocument | ((current: PlanDocument) => PlanDocument)) => {
    const current = docRef.current, value = normalizePlanDocument(typeof next === "function" ? next(current) : next);
    commitProject((project) => updateFloorDocument(project, activeFloorId, value)); docRef.current = value;
  }, [activeFloorId, commitProject]);
  const setDoc = useCallback((next: PlanDocument | ((current: PlanDocument) => PlanDocument)) => {
    const currentProject = projectRef.current, floor = projectFloor(currentProject, activeFloorId);
    const value = typeof next === "function" ? next(floor.document) : next, updated = updateFloorDocument(currentProject, activeFloorId, value);
    projectRef.current = updated; setProject(updated); setDirty(true);
  }, [activeFloorId]);
  const commitTrades = useCallback((fn: (t: PlanTrades, d: PlanDocument) => PlanTrades, note?: string) => {
    commit((current) => ({ ...current, trades: fn(current.trades ?? emptyTrades(), current) })); if (note) toast.success(`${note} — Undo reverses it in one step. Save to keep it.`);
  }, [commit]);
  const clearTransient = useCallback(() => { setSelection(null); setTradeSel(null); setSelectedStairId(null); setDrawingFrom(null); setChainStart(null); setRouteDraft(null); setBeamStart(null); setTradeMode(null); }, []);
  const selectFloor = useCallback((floorId: string) => {
    const floor = projectFloor(projectRef.current, floorId); setActiveFloorId(floor.id); clearTransient(); setUnderlay(null); setView(fitView(floor.document));
  }, [clearTransient]);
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
    pushHistory(); setDragTrade({ kind: "item", id }); (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
  };
  const loadUnderlay = useCallback(async (fileId: string, plan: string, existing: PlanUnderlay | null) => {
    setUnderlayBusy(true);
    try {
      const file = await getConceptPlanUnderlayUrl({ data: { companyId, planId: plan, fileId } });
      const view = await referenceView(file.signedUrl, file.mime); setUnderlay(view);
      if (!existing) {
        const bounds = planBounds(docRef.current);
        commit((current) => ({ ...current, underlay: { fileId, name: file.name, x: bounds.minX, y: bounds.minY, widthFt: Math.max(10, bounds.width), aspectRatio: view.aspectRatio, opacity: 0.35, calibrated: false } }));
      }
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not render the reference"); }
    finally { setUnderlayBusy(false); }
  }, [companyId, commit]);

  useEffect(() => {
    if (!planId) return; let current = true; setLoading(true);
    void getConceptPlan({ data: { companyId, planId } }).then(async (result) => {
      if (!current) return;
      const loaded = normalizePlanProject(result.document), first = loaded.floors[0]!;
      setMeta({ id: result.plan.id, title: result.plan.title, leadRecId: result.plan.lead_rec_id, latestRevision: result.plan.latest_revision, updatedAt: result.plan.updated_at });
      projectRef.current = loaded; setProject(loaded); setActiveFloorId(first.id); setView(fitView(first.document)); setRevisions(result.revisions); setViewingRevision(result.plan.latest_revision); setDirty(false); setHistory([]); clearTransient();
    }).catch((error) => toast.error(error.message)).finally(() => current && setLoading(false));
    return () => { current = false; };
  }, [companyId, planId, clearTransient]);
  useEffect(() => {
    if (!meta.id || !doc.underlay) { setUnderlay(null); return; }
    void loadUnderlay(doc.underlay.fileId, meta.id, doc.underlay);
  }, [meta.id, activeFloorId, doc.underlay?.fileId, loadUnderlay]);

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
    const point = pointFromEvent(event); if (!point) return;
    if (dragStair) {
      setProject((current) => { const updated = updateStairMarker(current, dragStair.stairId, dragStair.floorId, { x: Math.round(point.x * 4) / 4, y: Math.round(point.y * 4) / 4 }); projectRef.current = updated; return updated; }); setDirty(true); return;
    }
    if (dragTrade) {
      setDoc((current) => { const t = current.trades; if (!t) return current;
        if (dragTrade.kind === "item") return { ...current, trades: { ...t, items: t.items.map((i) => i.id === dragTrade.id ? { ...i, ...placeAt(current, point) } : i) } };
        return { ...current, trades: { ...t, routes: t.routes.map((r) => r.id === dragTrade.id ? { ...r, waypoints: r.waypoints.map((w, k) => k === dragTrade.index ? { x: Math.round(point.x * 4) / 4, y: Math.round(point.y * 4) / 4 } : w) } : r) } }; }); return;
    }
    if (!dragNode) return;
    const snapped = snapPlanPoint(point, doc.nodes.filter((node) => node.id !== dragNode), doc.gridInches);
    setDoc((current) => ({ ...current, nodes: current.nodes.map((node) => node.id === dragNode ? { ...node, x: snapped.x, y: snapped.y } : node) }));
  };
  const closeRoom = () => {
    if (!drawingFrom || !chainStart || drawingFrom === chainStart) return;
    const wallId = uid("W"); commit((current) => ({ ...current, walls: [...current.walls, { id: wallId, a: drawingFrom, b: chainStart, kind: wallKind }] }));
    setDrawingFrom(null); setChainStart(null); setSelection({ type: "wall", id: wallId });
  };
  const undo = () => {
    const previous = history.at(-1); if (!previous) return;
    projectRef.current = previous; setProject(previous); if (!previous.floors.some((floor) => floor.id === activeFloorId)) setActiveFloorId(previous.floors[0]!.id);
    setHistory((items) => items.slice(0, -1)); setDirty(true); clearTransient();
  };
  const save = async () => {
    if (!canEdit || saving) return; if (meta.leadRecId && leadsLoaded && !selectedLead) { toast.error("The selected lead is not available in your access"); return; }
    setSaving(true);
    try {
      const document = serializePlanProject(projectRef.current);
      const result = await saveConceptPlan({ data: { companyId, planId: meta.id, title: meta.title, leadRecId: meta.leadRecId, baseRevision: meta.latestRevision, document } });
      const first = !meta.id;
      setMeta({ id: result.plan.id, title: result.plan.title, leadRecId: result.plan.lead_rec_id, latestRevision: result.plan.latest_revision, updatedAt: result.plan.updated_at });
      setRevisions((current) => [{ revision: result.revision.revision, created_at: result.revision.created_at }, ...current]); setViewingRevision(result.revision.revision); setView(fitView(docRef.current)); setDirty(false); setHistory([]);
      toast.success(`Plan revision ${result.revision.revision} saved with ${projectRef.current.floors.length} ${projectRef.current.floors.length === 1 ? "floor" : "floors"}`); if (first) onCreated(result.plan.id);
    } catch (error) { toast.error(planSaveErrorMessage(error)); }
    finally { setSaving(false); }
  };
  const openRevision = async (revision: number) => {
    if (!meta.id) return;
    try {
      const result = await getConceptPlanRevision({ data: { companyId, planId: meta.id, revision } });
      const loaded = normalizePlanProject(result.document), first = loaded.floors[0]!;
      projectRef.current = loaded; setProject(loaded); setActiveFloorId(first.id); setView(fitView(first.document)); setViewingRevision(revision); clearTransient(); setHistory([]); setDirty(false);
      if (revision !== meta.latestRevision) toast.info(`Viewing revision ${revision}; saving will create a new revision from this copy`);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not open revision"); }
  };
  const upload = async (file: File | undefined) => {
    if (!file) return; if (!meta.id || dirty) { toast.error("Save the current plan revision before adding a reference"); return; }
    setUnderlayBusy(true);
    try {
      const fileRow = await uploadConceptPlanUnderlay({ data: { companyId, planId: meta.id, name: file.name, mime: file.type, dataBase64: await fileBase64(file) } });
      await loadUnderlay(fileRow.id, meta.id, null); toast.success("Private reference added to this floor; calibrate its scale before relying on dimensions");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not upload reference"); setUnderlayBusy(false); }
  };
  const applyCalibration = () => {
    const result = calibrateUnderlay(doc.underlay, calibration, calibrationFeet);
    if (result.error !== undefined) { setCalibrationError(result.error); toast.error(result.error); return; }
    const calibrated = result.underlay;
    commit((document) => ({ ...document, underlay: document.underlay ? calibrated : null }));
    setCalibrationError(""); setCalibration([]); setTool("select");
    toast.success(doc.walls.length ? "Underlay scale set. Walls already drawn were not rescaled — re-check them against the reference. Field verification is still required." : "Underlay scale calibrated manually; field verification is still required");
  };
  const exportPdf = async () => {
    if (!meta.id || dirty || !meta.latestRevision) return; setExporting(true);
    try {
      const floors = pdfFloor === "all" ? project.floors : [activeFloor], images: Record<string, UnderlayView | null> = {};
      for (const floor of floors) if (floor.document.underlay) {
        const file = await getConceptPlanUnderlayUrl({ data: { companyId, planId: meta.id, fileId: floor.document.underlay.fileId } });
        images[floor.id] = await referenceView(file.signedUrl, file.mime);
      }
      const blob = await exportPlanProjectPdf(project, { title: meta.title, revision: meta.latestRevision, company: active.name, ...(selectedLead ? { customer: selectedLead.name, address: selectedLead.address } : {}), ...(meta.updatedAt ? { createdAt: meta.updatedAt } : {}) }, pdfScale, floors.map((floor) => floor.id), images);
      const url = URL.createObjectURL(blob), anchor = document.createElement("a"); anchor.href = url; anchor.download = `${meta.title.replace(/[^\w.-]+/g, "-")}-${pdfFloor === "all" ? "all-floors" : activeFloor.name.replace(/[^\w.-]+/g, "-")}-r${meta.latestRevision}.pdf`; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast.success(`${pdfFloor === "all" ? `${floors.length}-floor` : activeFloor.name} scaled concept PDF exported`);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not export PDF"); }
    finally { setExporting(false); }
  };

  const [view, setView] = useState(() => fitView(EMPTY_PLAN));
  const grid = useMemo(() => {
    const lines: { x1: number; y1: number; x2: number; y2: number; major: boolean }[] = [];
    for (let x = Math.floor(view.minX); x <= Math.ceil(view.minX + view.width) && lines.length < 400; x++) lines.push({ x1: x, y1: view.minY, x2: x, y2: view.minY + view.height, major: x % 5 === 0 });
    for (let y = Math.floor(view.minY); y <= Math.ceil(view.minY + view.height) && lines.length < 800; y++) lines.push({ x1: view.minX, y1: y, x2: view.minX + view.width, y2: y, major: y % 5 === 0 });
    return lines;
  }, [view]);
  const applyStormy = (next: PlanDocument, note: string, floorId = activeFloorId) => {
    commitProject((current) => updateFloorDocument(current, floorId, next)); setActiveFloorId(floorId); setView(fitView(next)); clearTransient(); toast.success(`${note} — Undo reverses it in one step. Save to keep it.`);
  };
  const activeStairs = project.stairs.filter((stair) => stair.lowerFloorId === activeFloor.id || stair.upperFloorId === activeFloor.id);

  if (loading) return <Card className="p-6 text-sm text-muted-foreground">Loading saved plan…</Card>;
  return <div className="space-y-4 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:space-y-0 lg:gap-4">
    <Card className="p-3 sm:p-4 lg:shrink-0"><div className="grid gap-3 lg:grid-cols-[1.2fr_1.5fr_auto] lg:items-end">
      <div><Label htmlFor="plan-title">Plan name</Label><Input id="plan-title" value={meta.title} disabled={!canEdit} onChange={(event) => { setMeta((current) => ({ ...current, title: event.target.value })); setDirty(true); }} maxLength={160} /></div>
      <div><Label htmlFor="plan-lead">Customer / property (optional; associate later)</Label><select id="plan-lead" aria-label="Associated lead" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" disabled={!canEdit} value={meta.leadRecId ?? ""} onChange={(event) => { setMeta((current) => ({ ...current, leadRecId: event.target.value || null })); setDirty(true); }}><option value="">No lead — standalone concept plan</option>{leads.map((lead) => <option key={lead.id} value={lead.id}>{lead.name} · {lead.address}</option>)}</select>{meta.leadRecId && leadsLoaded && !selectedLead && <p className="mt-1 text-xs text-destructive">This lead is not available in your access.</p>}</div>
      <Button onClick={() => void save()} disabled={!canEdit || saving || !dirty || !meta.title.trim()}><Save className="h-4 w-4" />{saving ? "Saving…" : meta.latestRevision ? "Save new revision" : "Save plan"}</Button>
    </div><div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span className="rounded bg-muted px-2 py-1 font-semibold text-foreground">{meta.latestRevision ? `Saved revision ${meta.latestRevision}` : "Unsaved blank plan"}</span><span className="rounded bg-muted px-2 py-1 font-semibold text-foreground">{project.floors.length} {project.floors.length === 1 ? "story" : "stories"}</span>{viewingRevision !== null && viewingRevision !== meta.latestRevision && <span className="rounded bg-warning/15 px-2 py-1 text-warning-ink">Viewing revision {viewingRevision}; save creates a new revision</span>}{dirty && <span className="rounded bg-warning/15 px-2 py-1 text-warning-ink">Unsaved changes</span>}<span>Concept drawing for customer review and estimating only — not for construction.</span></div></Card>

    <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_300px] lg:overflow-hidden">
      <Card className="min-w-0 overflow-hidden lg:flex lg:min-h-0 lg:flex-col lg:overflow-y-auto lg:overscroll-contain"><div className="flex shrink-0 flex-wrap gap-1 border-b border-border p-2">
        <Button size="sm" variant={tool === "select" ? "default" : "outline"} onClick={() => { setTool("select"); setDrawingFrom(null); setTradeMode(null); }}>Select / edit</Button>
        <Button size="sm" variant={tool === "wall" ? "default" : "outline"} onClick={() => setTool("wall")}><SquareDashed className="h-4 w-4" />Draw walls</Button>
        <Button size="sm" variant={tool === "door" ? "default" : "outline"} onClick={() => setTool("door")}><DoorOpen className="h-4 w-4" />Door</Button>
        <Button size="sm" variant={tool === "window" ? "default" : "outline"} onClick={() => setTool("window")}>Window</Button>
        <Button size="sm" variant={tool === "garage" ? "default" : "outline"} onClick={() => setTool("garage")}>Garage opening</Button>
        <Button size="sm" variant="outline" onClick={undo} disabled={!history.length}><Undo2 className="h-4 w-4" />Undo</Button>
        {drawingFrom && <Button size="sm" variant="secondary" onClick={closeRoom}>Close room</Button>}
      </div><div className="flex shrink-0 flex-wrap gap-3 border-b border-border bg-muted/30 px-3 py-2 text-xs">
        <span className="rounded bg-primary/10 px-2 py-1 font-semibold text-primary">Editing {activeFloor.name}</span>
        <Button type="button" size="sm" variant="outline" onClick={() => setView(fitView(doc))}>Fit floor</Button>
        <label className="flex items-center gap-1">Wall <select aria-label="New wall status" className="rounded border border-input bg-background px-2 py-1" value={wallKind} onChange={(event) => setWallKind(event.target.value as WallKind)}><option value="proposed">Proposed</option><option value="existing">Existing</option></select></label>
        <label className="flex items-center gap-1"><Grid3X3 className="h-3.5 w-3.5" />Grid <select aria-label="Grid snap" className="rounded border border-input bg-background px-2 py-1" value={doc.gridInches} onChange={(event) => commit((current) => ({ ...current, gridInches: Number(event.target.value) }))}><option value="1">1 inch</option><option value="3">3 inches</option><option value="6">6 inches</option><option value="12">12 inches</option></select></label>
        <label className="flex items-center gap-1"><input type="checkbox" checked={doc.orthogonalSnap} onChange={(event) => commit((current) => ({ ...current, orthogonalSnap: event.target.checked }))} />Orthogonal snap</label>
        <span className="ml-auto text-muted-foreground">Only this floor is editable · shared X/Y origin</span>
      </div>
      <div className="h-[560px] max-h-[68vh] min-h-[420px] bg-muted/20 sm:h-[640px] lg:h-auto lg:max-h-none lg:min-h-56 lg:flex-1">
        <svg ref={svgRef} aria-label={`${activeFloor.name} plan drawing canvas`} className="h-full w-full touch-none select-none" viewBox={`${view.minX} ${-view.minY - view.height} ${view.width} ${view.height}`} onPointerDown={canvasDown} onPointerMove={canvasMove} onPointerUp={() => { setDragNode(null); setDragTrade(null); setDragStair(null); }} onPointerCancel={() => { setDragNode(null); setDragTrade(null); setDragStair(null); }}>
          <rect x={view.minX} y={-view.minY - view.height} width={view.width} height={view.height} fill="var(--card)" />
          {doc.underlay && underlay && <image href={underlay.dataUrl} x={doc.underlay.x} y={-doc.underlay.y - doc.underlay.widthFt / doc.underlay.aspectRatio} width={doc.underlay.widthFt} height={doc.underlay.widthFt / doc.underlay.aspectRatio} opacity={doc.underlay.opacity} preserveAspectRatio="none" />}
          {grid.map((line, index) => <line key={index} x1={line.x1} y1={-line.y1} x2={line.x2} y2={-line.y2} stroke="var(--border)" strokeWidth={line.major ? 0.06 : 0.025} opacity={line.major ? 0.75 : 0.4} />)}
          {belowFloor && <g aria-label={`${belowFloor.name} reference outline`} pointerEvents="none" opacity={0.22}>{belowFloor.document.walls.map((wall) => { const a = belowFloor.document.nodes.find((node) => node.id === wall.a), b = belowFloor.document.nodes.find((node) => node.id === wall.b); return a && b ? <line key={wall.id} x1={a.x} y1={-a.y} x2={b.x} y2={-b.y} stroke="var(--muted-foreground)" strokeWidth={0.18} strokeDasharray="0.5 0.35" /> : null; })}<text x={planBounds(belowFloor.document).minX} y={-planBounds(belowFloor.document).maxY - 0.8} fontSize={0.65} fill="var(--muted-foreground)">{belowFloor.name.toUpperCase()} REFERENCE · NOT EDITABLE</text></g>}
          {faces.map((face, index) => <polygon key={index} points={face.nodeIds.map((id) => { const node = doc.nodes.find((item) => item.id === id)!; return `${node.x},${-node.y}`; }).join(" ")} fill={face.hasProposed ? "var(--primary)" : "var(--muted-foreground)"} opacity={0.09} pointerEvents="none" />)}
          {doc.walls.map((wall) => { const a = doc.nodes.find((node) => node.id === wall.a), b = doc.nodes.find((node) => node.id === wall.b); if (!a || !b) return null; const length = wallLength(wall, doc.nodes), selected = selection?.type === "wall" && selection.id === wall.id; return <g key={wall.id}><line x1={a.x} y1={-a.y} x2={b.x} y2={-b.y} stroke={selected ? "var(--ring)" : wall.kind === "proposed" ? "var(--primary)" : "var(--muted-foreground)"} strokeWidth={selected ? 0.38 : wall.kind === "proposed" ? 0.28 : 0.2} strokeDasharray={wall.kind === "existing" ? "0.7 0.4" : undefined} /><text x={(a.x + b.x) / 2} y={-(a.y + b.y) / 2 - 0.35} textAnchor="middle" fontSize={0.65} fill="var(--foreground)" stroke="var(--card)" strokeWidth={0.12} paintOrder="stroke">{formatFeetInches(length)}</text></g>; })}
          {doc.openings.map((opening) => { const wall = doc.walls.find((item) => item.id === opening.wallId); if (!wall) return null; const placed = openingOnWall(opening, wall, doc.nodes); if (!placed) return null; const selected = selection?.type === "opening" && selection.id === opening.id; return <g key={opening.id}><line x1={placed.start.x} y1={-placed.start.y} x2={placed.end.x} y2={-placed.end.y} stroke="var(--card)" strokeWidth={0.52} /><line x1={placed.start.x} y1={-placed.start.y} x2={placed.end.x} y2={-placed.end.y} stroke={selected ? "var(--ring)" : "var(--accent-foreground)"} strokeWidth={0.2} strokeDasharray={opening.kind === "window" ? "0.25 0.18" : undefined} /><text x={placed.midpoint.x} y={-placed.midpoint.y + 0.75} textAnchor="middle" fontSize={0.5} fill="var(--foreground)" stroke="var(--card)" strokeWidth={0.1} paintOrder="stroke">{opening.style === "french" ? "FRENCH WIN" : opening.kind.toUpperCase()}</text></g>; })}
          {(doc.additions ?? []).filter((a) => a.type === "pergola").map((a) => <g key={a.id} pointerEvents="none" aria-label="Pergola footprint"><rect x={a.footprint.x} y={-a.footprint.y - a.footprint.h} width={a.footprint.w} height={a.footprint.h} fill="none" stroke="var(--primary)" strokeWidth={0.12} strokeDasharray="0.5 0.35" />{a.posts.map((post) => <rect key={post.id} x={post.x - 0.25} y={-post.y - 0.25} width={0.5} height={0.5} fill="var(--primary)" />)}</g>)}
          {(doc.labels ?? []).map((label) => <g key={label.id} pointerEvents="none"><text x={label.x} y={-label.y} textAnchor="middle" fontSize={0.95} fontWeight="700" fill="var(--foreground)" stroke="var(--card)" strokeWidth={0.12} paintOrder="stroke">{label.text}</text>{label.detail && <text x={label.x} y={-label.y + 1} textAnchor="middle" fontSize={0.55} fill="var(--muted-foreground)" stroke="var(--card)" strokeWidth={0.08} paintOrder="stroke">{label.detail}</text>}</g>)}
          {doc.concept && <text x={planBounds(doc).minX} y={-planBounds(doc).maxY - 1.2} fontSize={0.9} fontWeight="700" fill="var(--warning-ink)" pointerEvents="none">CONCEPT SKETCH · DRAFTED WITH STORMY · NOT FOR CONSTRUCTION</text>}
          {!doc.labels?.length && faces.filter((face) => face.hasProposed).map((face, index) => <g key={`area-${index}`} pointerEvents="none"><text x={face.centroid.x} y={-face.centroid.y} textAnchor="middle" fontSize={0.85} fontWeight="700" fill="var(--foreground)">{face.areaSqft.toFixed(2)} sq ft</text><text x={face.centroid.x} y={-face.centroid.y - 0.85} textAnchor="middle" fontSize={0.45} fill="var(--muted-foreground)">PROPOSED ENCLOSED AREA</text></g>)}
          {activeStairs.map((stair) => { const lower = stair.lowerFloorId === activeFloor.id, marker = lower ? stair.lower : stair.upper, selected = selectedStairId === stair.id; return <g key={stair.id} aria-label={`${lower ? "Stair up" : "Stair down"} marker`} transform={`translate(${marker.x} ${-marker.y}) rotate(${-marker.angleDeg})`} className="cursor-move" onPointerDown={(event) => { event.stopPropagation(); setSelectedStairId(stair.id); setSelection(null); if (!canEdit) return; pushHistory(); setDragStair({ stairId: stair.id, floorId: activeFloor.id }); (event.currentTarget as Element).setPointerCapture?.(event.pointerId); }}><rect x={-marker.widthFt / 2} y={-marker.lengthFt / 2} width={marker.widthFt} height={marker.lengthFt} fill="var(--card)" fillOpacity={0.75} stroke={selected ? "var(--ring)" : "var(--accent-foreground)"} strokeWidth={selected ? 0.25 : 0.15} />{Array.from({ length: Math.max(2, Math.floor(marker.lengthFt)) }, (_, index) => <line key={index} x1={-marker.widthFt / 2} y1={-marker.lengthFt / 2 + index + 0.5} x2={marker.widthFt / 2} y2={-marker.lengthFt / 2 + index + 0.5} stroke="var(--muted-foreground)" strokeWidth={0.06} />)}<path d={`M0 ${lower ? 1.5 : -1.5} L0 ${lower ? -1.5 : 1.5} M-0.45 ${lower ? -0.9 : 0.9} L0 ${lower ? -1.5 : 1.5} L0.45 ${lower ? -0.9 : 0.9}`} fill="none" stroke="var(--primary)" strokeWidth={0.18} /><text x={0} y={-marker.lengthFt / 2 - 0.5} textAnchor="middle" fontSize={0.55} fontWeight="700" fill="var(--foreground)" stroke="var(--card)" strokeWidth={0.1} paintOrder="stroke">{lower ? "STAIR UP" : "STAIR DOWN"}</text><title>Drag this conceptual stair marker; paired marker stays on the other floor</title></g>; })}
          {tool === "select" && doc.nodes.map((node) => <circle key={node.id} cx={node.x} cy={-node.y} r={0.32} fill="var(--card)" stroke="var(--primary)" strokeWidth={0.12} className="cursor-move" onPointerDown={(event) => { event.stopPropagation(); if (!canEdit) return; pushHistory(); setDragNode(node.id); setSelection({ type: "node", id: node.id }); event.currentTarget.setPointerCapture(event.pointerId); }}><title>Drag shared endpoint; connected walls stay attached</title></circle>)}
          {drawingFrom && <text x={doc.nodes.find((node) => node.id === drawingFrom)?.x ?? 0} y={-(doc.nodes.find((node) => node.id === drawingFrom)?.y ?? 0) + 1} fontSize={0.5} fill="var(--primary)">DRAWING FROM HERE</text>}
          <TradeOverlay doc={doc} selection={tradeSel} editable={canEdit && !tradeMode} issues={tradeIssues} onSelect={(s) => { setTradeSel(s); setSelection(null); }} onItemDown={tradeItemDown} onWaypointDown={(id, index, event) => { if (!canEdit) return; pushHistory(); setDragTrade({ kind: "wp", id, index }); (event.currentTarget as Element).setPointerCapture?.(event.pointerId); }} />
          {routeDraft && (() => { const from = tradesOf(doc).items.find((i) => i.id === routeDraft.fromId); if (!from) return null; const pts = [itemPosition(doc, from), ...routeDraft.waypoints]; return <polyline points={pts.map((q) => `${q.x},${-q.y}`).join(" ")} fill="none" stroke="var(--ring)" strokeWidth={0.12} strokeDasharray="0.3 0.2" pointerEvents="none" />; })()}
          {beamStart && <circle cx={beamStart.x} cy={-beamStart.y} r={0.3} fill="var(--muted-foreground)" pointerEvents="none" />}
          {calibration.map((point, index) => <circle key={index} cx={point.x} cy={-point.y} r={0.35} fill="var(--destructive)" />)}
        </svg>
      </div><div className="grid shrink-0 grid-cols-2 gap-2 border-t border-border p-3 text-center sm:grid-cols-3"><div><p className="text-xs text-muted-foreground">{activeFloor.name} enclosed area</p><p className="font-display text-xl font-bold" aria-live="polite">{summary.addedAreaSqft.toFixed(2)} sq ft</p></div><div><p className="text-xs text-muted-foreground">All-floor enclosed total</p><p className="font-display text-xl font-bold">{projectSummary.totalAreaSqft.toFixed(2)} sq ft</p></div><div><p className="text-xs text-muted-foreground">Floor closed areas</p><p className="font-semibold">{summary.closedAreaCount}</p></div><div><p className="text-xs text-muted-foreground">Floor proposed walls</p><p className="font-semibold">{summary.proposedWallFt.toFixed(2)} ft</p></div><div><p className="text-xs text-muted-foreground">Floor existing walls</p><p className="font-semibold">{summary.existingWallFt.toFixed(2)} ft</p></div><div><p className="text-xs text-muted-foreground">Floor openings</p><p className="font-semibold">{summary.doors + summary.windows + summary.garageOpenings}</p></div></div>{doc.concept && <p className="border-t border-border bg-warning/10 px-3 py-2 text-xs text-warning-ink" aria-label="Concept sketch summary">{activeFloor.name} concept · computed living area {doc.concept.computedLivingSqft.toLocaleString()} sq ft vs target {Number(doc.concept.program.targetLivingSqft).toLocaleString()} sq ft · garage {doc.concept.garageSqft ? `${doc.concept.garageSqft} sq ft, counted separately` : "none"} · the floor enclosed-area total includes the garage.</p>}<div className="shrink-0"><PlanViews doc={doc} project={project} /></div></Card>

      <div role="region" aria-label="Plan tools and inspector" tabIndex={0} onKeyDown={(event) => {
        if (event.target !== event.currentTarget || event.currentTarget.scrollHeight <= event.currentTarget.clientHeight || !["Home", "End", "PageUp", "PageDown"].includes(event.key)) return;
        event.preventDefault();
        const top = event.key === "Home" ? 0 : event.key === "End" ? event.currentTarget.scrollHeight : event.currentTarget.scrollTop + (event.key === "PageDown" ? 1 : -1) * event.currentTarget.clientHeight * 0.9;
        event.currentTarget.scrollTo({ top });
      }} className="min-h-0 space-y-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:overflow-y-auto lg:overscroll-contain lg:pr-1"><Card className="p-4"><FloorManager project={project} activeFloorId={activeFloor.id} selectedStairId={selectedStairId} canEdit={canEdit} saving={saving} onSave={() => void save()} onSelectFloor={selectFloor} onSelectStair={(id) => { setSelectedStairId(id); setSelection(null); }} onCommit={(next, note) => { commitProject(next); toast.success(`${note} — Undo reverses it in one step.`); }} /></Card><Card className="p-4"><StormyPlanDraft companyId={companyId} planId={meta.id} leadRecId={meta.leadRecId} project={project} activeFloorId={activeFloor.id} canEdit={canEdit} onApply={applyStormy} onProjectApply={(next, note, floorId) => { commitProject(next); if (floorId) setActiveFloorId(floorId); clearTransient(); toast.success(`${note} — Undo reverses it in one step. Save to keep it.`); }} /></Card><Card className="p-4"><TradeCoordinationPanel doc={doc} canEdit={canEdit} companyId={companyId} planId={meta.id} leadRecId={meta.leadRecId} title={`${meta.title} · ${activeFloor.name}`} latestRevision={meta.latestRevision} dirty={dirty} reviewer={displayName || email} mode={tradeMode} setMode={(m) => { setTradeMode(m); setRouteDraft(null); setBeamStart(null); if (m) { setTool("select"); setDrawingFrom(null); } }} tool={tradeTool} setTool={setTradeTool} routeDraft={routeDraft ? { fromId: routeDraft.fromId, waypoints: routeDraft.waypoints.length } : null} onFinishRoute={() => setRouteDraft(null)} onCancelRoute={() => setRouteDraft(null)} selection={tradeSel} setSelection={setTradeSel} commitTrades={commitTrades} /></Card><Card className="p-4"><PhotoConceptPanel companyId={companyId} planId={meta.id} doc={doc} canEdit={canEdit} onApply={(next, note) => { commit(next); setView(fitView(next)); clearTransient(); toast.success(`${note} — Undo reverses it in one step. Save to keep it.`); }} /></Card><Card className="p-4">{selectedWall ? <WallInspector key={`${selectedWall.id}-${wallLength(selectedWall, doc.nodes)}`} wall={selectedWall} nodes={doc.nodes} onApply={(length, kind) => { const a = doc.nodes.find((node) => node.id === selectedWall.a), b = doc.nodes.find((node) => node.id === selectedWall.b); if (!a || !b) return; const current = wallLength(selectedWall, doc.nodes); const ratio = length / current; commit((document) => ({ ...document, nodes: document.nodes.map((node) => node.id === b.id ? { ...node, x: a.x + (b.x - a.x) * ratio, y: a.y + (b.y - a.y) * ratio } : node), walls: document.walls.map((wall) => wall.id === selectedWall.id ? { ...wall, kind } : wall) })); }} /> : selectedOpening && openingWall ? <OpeningInspector key={`${selectedOpening.id}-${selectedOpening.offsetFt}-${selectedOpening.lengthFt}`} opening={selectedOpening} wall={openingWall} nodes={doc.nodes} onApply={(offset, length, kind, style) => commit((document) => ({ ...document, openings: document.openings.map((opening) => opening.id === selectedOpening.id ? { ...opening, offsetFt: offset, lengthFt: length, kind, ...(kind === "window" ? { style } : {}) } : opening) }))} /> : <div><p className="font-semibold">Plan tools</p><p className="mt-1 text-sm text-muted-foreground">Select a wall or opening for exact feet/inches. Existing walls are dashed; proposed walls are solid. Openings stay attached when shared endpoints move.</p></div>}</Card>
        <Card className="space-y-3 p-4"><div className="flex items-center gap-2"><ImagePlus className="h-4 w-4" /><h2 className="font-semibold">{activeFloor.name} reference underlay</h2></div><p className="text-xs text-muted-foreground">PNG, JPEG, WebP or first PDF page · private to authorized plan users · maximum 8 MB.</p><input aria-label="Reference image or PDF" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" disabled={!meta.id || dirty || underlayBusy || !canEdit} onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ""; }} className="w-full text-xs" />{underlayBusy && <p className="text-xs text-muted-foreground">Rendering private reference…</p>}{doc.underlay && <><p className="text-xs">{doc.underlay.name} · {doc.underlay.calibrated ? "Manually calibrated" : "Not calibrated"}</p><label className="block text-xs">Opacity <input aria-label="Underlay opacity" className="w-full" type="range" min="0.05" max="1" step="0.05" value={doc.underlay.opacity} onChange={(event) => commit((current) => ({ ...current, underlay: current.underlay ? { ...current.underlay, opacity: Number(event.target.value) } : null }))} /></label><Button size="sm" variant={tool === "calibrate" ? "default" : "outline"} onClick={() => { setTool("calibrate"); setCalibration([]); setCalibrationError(""); }}><Ruler className="h-4 w-4" />Calibrate scale</Button>{tool === "calibrate" && <div className="space-y-2 rounded bg-muted/40 p-2 text-xs"><p>Click two points on the reference ({calibration.length}/2), then enter their real distance.</p><p className="text-muted-foreground">Set the scale before tracing. Calibration resizes only the reference image; {doc.walls.length ? `the ${doc.walls.length} wall${doc.walls.length === 1 ? "" : "s"} already drawn will not be rescaled` : "walls drawn afterwards use this scale"}.</p><Label htmlFor="calibration-distance">Known distance (feet)</Label><Input id="calibration-distance" type="number" min="0.01" step="any" value={calibrationFeet} onChange={(event) => setCalibrationFeet(Number(event.target.value))} /><Button size="sm" disabled={calibration.length !== 2} onClick={applyCalibration}>Apply calibration</Button>{calibrationError && <p role="alert" className="text-destructive">{calibrationError}</p>}</div>}</>}</Card>
        <Card className="space-y-3 p-4"><h2 className="font-semibold">Revision history</h2>{meta.id ? <select aria-label="Open plan revision" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={viewingRevision ?? meta.latestRevision} onChange={(event) => void openRevision(Number(event.target.value))}>{revisions.map((revision) => <option key={revision.revision} value={revision.revision}>Revision {revision.revision} · {new Date(revision.created_at).toLocaleString()}</option>)}</select> : <p className="text-sm text-muted-foreground">Save the blank plan to create revision 1.</p>}<p className="text-xs text-muted-foreground">Revisions are immutable and include every floor. Saving an older copy creates a new revision and never changes its source.</p></Card>
        <Card className="space-y-3 p-4"><h2 className="font-semibold">Scaled PDF & estimate</h2><Label htmlFor="pdf-floor">Floors to export</Label><select id="pdf-floor" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={pdfFloor} onChange={(event) => setPdfFloor(event.target.value as "active" | "all")}><option value="active">{activeFloor.name} only</option><option value="all">All {project.floors.length} floors · one page per floor</option></select><Label htmlFor="pdf-scale">Page scale · US Letter landscape</Label><select id="pdf-scale" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={pdfScale} onChange={(event) => setPdfScale(Number(event.target.value) as PdfScale)}>{([2, 4, 8, 16] as const).map((scale) => <option key={scale} value={scale}>{scaleLabel(scale)}</option>)}</select><Button className="w-full" disabled={!meta.id || dirty || exporting || !project.floors.some((floor) => floor.document.walls.length)} onClick={() => void exportPdf()}><ArrowDownToLine className="h-4 w-4" />{exporting ? "Building PDF…" : "Export scaled PDF"}</Button>{meta.leadRecId && meta.latestRevision > 0 ? <Button className="w-full" variant="outline" asChild disabled={dirty || !(projectSummary.totalAreaSqft > 0)}><Link to="/dashboard/estimates" search={{ new: true, lead: meta.leadRecId, plan: meta.id!, revision: meta.latestRevision }}><FilePlus2 className="h-4 w-4" />Review all-floor quantities for draft estimate</Link></Button> : <p className="text-xs text-muted-foreground">Associate an authorized lead and save a closed area to review all-floor quantities in a draft estimate.</p>}{dirty && <p className="text-xs text-warning-ink">Save the current revision before PDF export or estimate handoff.</p>}</Card>
      </div>
    </div>
  </div>;
}

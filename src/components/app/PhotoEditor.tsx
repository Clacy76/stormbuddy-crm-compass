import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, Circle, Hand, Minus, Pencil, Plus, Square, Type, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type Tool = "move" | "pen" | "circle" | "rect" | "arrow" | "text";
type Pt = { x: number; y: number };
type Mark =
  | { kind: "pen"; color: string; width: number; pts: Pt[] }
  | { kind: "circle" | "rect" | "arrow"; color: string; width: number; a: Pt; b: Pt }
  | { kind: "text"; color: string; width: number; a: Pt; text: string };

// Annotation colours are drawn into the photo itself, so they are fixed, high-visibility marker colours.
const COLORS = ["#ef4444", "#facc15", "#22c55e", "#3b82f6", "#ffffff", "#000000"];
const TOOLS: { id: Tool; label: string; icon: typeof Pencil }[] = [
  { id: "move", label: "Move / pan", icon: Hand },
  { id: "pen", label: "Draw", icon: Pencil },
  { id: "circle", label: "Circle", icon: Circle },
  { id: "rect", label: "Box", icon: Square },
  { id: "arrow", label: "Arrow", icon: ArrowUpRight },
  { id: "text", label: "Text", icon: Type },
];

function draw(ctx: CanvasRenderingContext2D, m: Mark) {
  ctx.strokeStyle = m.color; ctx.fillStyle = m.color; ctx.lineWidth = m.width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath();
  if (m.kind === "pen") { m.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke(); return; }
  if (m.kind === "text") { ctx.font = `bold ${m.width * 6}px sans-serif`; ctx.lineWidth = m.width; ctx.strokeStyle = m.color === "#000000" ? "#ffffff" : "#000000"; ctx.strokeText(m.text, m.a.x, m.a.y); ctx.fillText(m.text, m.a.x, m.a.y); return; }
  const { a, b } = m;
  if (m.kind === "rect") { ctx.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y)); return; }
  if (m.kind === "circle") { ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2 || 1, Math.abs(b.y - a.y) / 2 || 1, 0, 0, Math.PI * 2); ctx.stroke(); return; }
  const ang = Math.atan2(b.y - a.y, b.x - a.x), head = m.width * 4;
  ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
  ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - head * Math.cos(ang - 0.45), b.y - head * Math.sin(ang - 0.45));
  ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - head * Math.cos(ang + 0.45), b.y - head * Math.sin(ang + 0.45));
  ctx.stroke();
}

/** Full-screen photo markup: zoom/pan, freehand, circles, boxes, arrows, text. Saves a marked-up copy; the original is never changed. */
export function PhotoEditor({ src, name, onCancel, onSave }: { src: string; name: string; onCancel: () => void; onSave?: ((blob: Blob) => Promise<void>) | undefined }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState(false);
  const [fit, setFit] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [tool, setTool] = useState<Tool>("circle");
  const [color, setColor] = useState(COLORS[0]!);
  const [size, setSize] = useState(2);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [draft, setDraft] = useState<Mark | null>(null);
  const [saving, setSaving] = useState(false);
  const pan = useRef<{ x: number; y: number; sl: number; st: number } | null>(null);

  useEffect(() => {
    const i = new Image(); i.crossOrigin = "anonymous"; i.src = src;
    i.decode().then(() => setImg(i)).catch(() => setError(true));
  }, [src]);

  // Fit the whole photo in the viewport at zoom 1.
  useEffect(() => {
    if (!img || !wrap.current) return;
    const r = wrap.current.getBoundingClientRect();
    setFit(Math.min((r.width - 16) / img.naturalWidth, (r.height - 16) / img.naturalHeight, 1));
  }, [img]);

  // Line width scales with the photo so marks look the same on small and large images.
  const unit = img ? Math.max(img.naturalWidth, img.naturalHeight) / 400 : 1;

  useEffect(() => {
    const c = canvas.current; if (!c || !img) return;
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext("2d")!; ctx.drawImage(img, 0, 0);
    for (const m of marks) draw(ctx, m);
    if (draft) draw(ctx, draft);
  }, [img, marks, draft]);

  const setZoomAt = useCallback((next: number, cx?: number, cy?: number) => {
    const w = wrap.current; if (!w) return;
    const z = Math.min(8, Math.max(1, next));
    const r = w.getBoundingClientRect();
    const px = cx ?? r.width / 2, py = cy ?? r.height / 2;
    setZoom((old) => {
      const k = z / old;
      requestAnimationFrame(() => { w.scrollLeft = (w.scrollLeft + px) * k - px; w.scrollTop = (w.scrollTop + py) * k - py; });
      return z;
    });
  }, []);
  const zoomRef = useRef(zoom); zoomRef.current = zoom;
  useEffect(() => {
    const w = wrap.current; if (!w) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      const r = w.getBoundingClientRect();
      setZoomAt(zoomRef.current * Math.exp(-dy * 0.002), e.clientX - r.left, e.clientY - r.top);
    };
    w.addEventListener("wheel", onWheel, { passive: false });
    return () => w.removeEventListener("wheel", onWheel);
  }, [setZoomAt]);

  const toImg = (e: React.PointerEvent): Pt => {
    const c = canvas.current!, r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height };
  };
  const width = size * unit;
  const down = (e: React.PointerEvent) => {
    if (tool === "move") { const w = wrap.current!; pan.current = { x: e.clientX, y: e.clientY, sl: w.scrollLeft, st: w.scrollTop }; (e.target as Element).setPointerCapture(e.pointerId); return; }
    const p = toImg(e);
    if (tool === "text") { const text = prompt("Text to add")?.trim(); if (text) setMarks((m) => [...m, { kind: "text", color, width, a: p, text }]); return; }
    (e.target as Element).setPointerCapture(e.pointerId);
    setDraft(tool === "pen" ? { kind: "pen", color, width, pts: [p] } : { kind: tool, color, width, a: p, b: p });
  };
  const move = (e: React.PointerEvent) => {
    if (pan.current) { const w = wrap.current!; w.scrollLeft = pan.current.sl - (e.clientX - pan.current.x); w.scrollTop = pan.current.st - (e.clientY - pan.current.y); return; }
    if (!draft) return;
    const p = toImg(e);
    setDraft(draft.kind === "pen" ? { ...draft, pts: [...draft.pts, p] } : draft.kind === "text" ? draft : { ...draft, b: p });
  };
  const up = () => {
    pan.current = null;
    if (draft) { setMarks((m) => [...m, draft]); setDraft(null); }
  };

  const save = async () => {
    const c = canvas.current; if (!c || !onSave) return;
    setSaving(true);
    try {
      const blob = await new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error("export"))), "image/jpeg", 0.92));
      await onSave(blob);
    } finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-foreground/90" role="dialog" aria-label={`Edit ${name}`}>
      <div className="flex flex-wrap items-center gap-1.5 bg-card p-2 shadow">
        {TOOLS.map((t) => <Button key={t.id} size="sm" variant={tool === t.id ? "default" : "outline"} aria-pressed={tool === t.id} title={t.label} onClick={() => setTool(t.id)}><t.icon /><span className="hidden sm:inline">{t.label}</span></Button>)}
        <span className="mx-1 h-6 w-px bg-border" />
        {COLORS.map((c) => <button key={c} aria-label={`Colour ${c}`} aria-pressed={color === c} onClick={() => setColor(c)} className={`h-7 w-7 rounded-full border-2 ${color === c ? "border-primary ring-2 ring-primary/40" : "border-border"}`} style={{ background: c }} />)}
        <select aria-label="Line thickness" className="h-8 rounded-md border border-input bg-background px-1 text-xs" value={size} onChange={(e) => setSize(Number(e.target.value))}>
          <option value={1}>Thin</option><option value={2}>Medium</option><option value={4}>Thick</option>
        </select>
        <span className="mx-1 h-6 w-px bg-border" />
        <Button size="sm" variant="outline" aria-label="Zoom out" onClick={() => setZoomAt(zoom / 1.4)}><Minus /></Button>
        <span className="w-12 text-center text-xs tabular-nums">{Math.round(zoom * 100)}%</span>
        <Button size="sm" variant="outline" aria-label="Zoom in" onClick={() => setZoomAt(zoom * 1.4)}><Plus /></Button>
        <Button size="sm" variant="outline" disabled={!marks.length} onClick={() => setMarks((m) => m.slice(0, -1))}><Undo2 /> Undo</Button>
        <Button size="sm" variant="ghost" disabled={!marks.length} onClick={() => setMarks([])}>Clear</Button>
        <div className="ml-auto flex gap-1.5">
          <Button size="sm" variant="outline" onClick={onCancel}><X /> Cancel</Button>
          {onSave && <Button size="sm" disabled={!img || saving || !marks.length} onClick={save}>{saving ? "Saving…" : "Save marked-up copy"}</Button>}
        </div>
      </div>
      <div ref={wrap} className="relative flex-1 overflow-auto">
        {error ? <p className="p-6 text-center text-sm text-background">This photo couldn't be opened for editing.</p> : !img ? <p className="p-6 text-center text-sm text-background">Loading photo…</p> : (
          <div className="flex min-h-full min-w-full items-center justify-center p-2" style={{ width: img.naturalWidth * fit * zoom + 16, height: img.naturalHeight * fit * zoom + 16 }}>
            <canvas ref={canvas} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
              className={`shrink-0 ${tool === "move" ? "cursor-grab" : "cursor-crosshair"}`}
              style={{ width: img.naturalWidth * fit * zoom, height: img.naturalHeight * fit * zoom, touchAction: tool === "move" ? "auto" : "none" }} />
          </div>
        )}
      </div>
      <p className="bg-card px-3 py-1 text-[11px] text-muted-foreground">Scroll or use + / − to zoom. Pick a tool, then drag on the photo. Saving keeps the original and adds a marked-up copy in the same folder.</p>
    </div>
  );
}

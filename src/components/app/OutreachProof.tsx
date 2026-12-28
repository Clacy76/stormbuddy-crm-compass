import { useEffect, useMemo, useRef, useState } from "react";
import { BASE, BLEED_IN, SAFE_IN, SIZES, dragElement, elementName, type El, type Mailer, type Side } from "@/lib/outreach";
import { artSource, drawSide, fontsReady, loadImage, type ProofImages } from "@/lib/outreach-render";

export function useProofImages(m: Mailer): ProofImages & { ready: boolean } {
  const [state, setState] = useState<ProofImages & { ready: boolean }>({ art: null, logo: null, ready: false });
  const art = artSource(m), logo = m.brand.logo;
  useEffect(() => {
    let alive = true;
    void Promise.all([loadImage(art).catch(() => null), logo ? loadImage(logo).catch(() => null) : null, fontsReady()]).then(([a, l]) => { if (alive) setState({ art: a, logo: l, ready: true }); });
    return () => { alive = false; };
  }, [art, logo]);
  return state;
}

interface Props { mailer: Mailer; side: Side; images: ProofImages & { ready: boolean }; label: string; guides?: boolean; width?: number; watermark?: boolean; selected?: string | null; onSelect?: (id: string | null) => void; onChange?: (next: El) => void }
/** One renderer draws the thumbnail, the editor and the PDF, so what is edited is what is proofed. Drag/resize follows the DealerIQ design studio. */
export function OutreachProof({ mailer, side, images, label, guides, width = 1200, watermark, selected, onSelect, onChange }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: "move" | "resize"; sx: number; sy: number; orig: El } | null>(null);
  const scale = SIZES[mailer.size].scale, pad = guides ? BLEED_IN / scale : 0, sheetW = BASE.w + pad * 2, sheetH = BASE.h + pad * 2;
  useEffect(() => { if (canvas.current && images.ready) drawSide(canvas.current, mailer, side, images, width / sheetW, { bleed: !!guides, watermark: !!watermark }); }, [mailer, side, images, guides, width, sheetW, watermark]);
  const pct = (e: Pick<El, "x" | "y" | "w" | "h">) => ({ left: `${((e.x + pad) / sheetW) * 100}%`, top: `${((e.y + pad) / sheetH) * 100}%`, width: `${(e.w / sheetW) * 100}%`, height: `${(e.h / sheetH) * 100}%` });
  // Large backgrounds sit under small items so every item stays clickable.
  const items = useMemo(() => mailer.elements.filter((e) => e.side === side && e.type !== "mailing"), [mailer.elements, side]);
  const down = (e: React.PointerEvent, el: El, mode: "move" | "resize") => {
    e.stopPropagation(); onSelect?.(el.id);
    if (e.pointerType === "touch" && selected !== el.id) return; // first tap selects, so a finger can still scroll the page
    e.preventDefault(); (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag.current = { mode, sx: e.clientX, sy: e.clientY, orig: el };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current, r = box.current?.getBoundingClientRect(); if (!d || !r) return;
    onChange?.(dragElement(d.orig, d.mode, ((e.clientX - d.sx) / r.width) * sheetW, ((e.clientY - d.sy) / r.height) * sheetH));
  };
  const key = (e: React.KeyboardEvent, el: El) => {
    const step = ({ ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, -0.05], ArrowDown: [0, 0.05] } as Record<string, [number, number]>)[e.key];
    if (!step) return; e.preventDefault(); onChange?.(dragElement(el, e.shiftKey ? "resize" : "move", step[0], step[1]));
  };
  const stop = () => { drag.current = null; };
  return <div ref={box} className="relative w-full select-none overflow-hidden rounded-md border border-border bg-card shadow-md" style={{ aspectRatio: `${sheetW} / ${sheetH}` }} onPointerDown={() => onSelect?.(null)}>
    <canvas ref={canvas} role="img" aria-label={label} className="block h-full w-full" />
    {guides && <>
      <div aria-hidden className="pointer-events-none absolute border border-destructive" style={pct({ x: 0, y: 0, w: BASE.w, h: BASE.h })} />
      <div aria-hidden className="pointer-events-none absolute border border-dashed border-success" style={pct({ x: SAFE_IN / scale, y: SAFE_IN / scale, w: BASE.w - (SAFE_IN * 2) / scale, h: BASE.h - (SAFE_IN * 2) / scale })} />
    </>}
    {onChange && items.map((el) => <button key={el.id} type="button" aria-label={`${elementName(el)}. Arrow keys move, Shift plus arrows resize.`} aria-pressed={selected === el.id}
      className={`absolute cursor-move focus-visible:outline-2 focus-visible:outline-ring ${selected === el.id ? "touch-none outline-2 outline-primary" : "hover:outline hover:outline-dashed hover:outline-primary"}`}
      style={pct(el)} onPointerDown={(e) => down(e, el, "move")} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onKeyDown={(e) => key(e, el)}>
      {selected === el.id && <span className="absolute -bottom-1 -right-1 h-4 w-4 cursor-nwse-resize touch-none rounded-sm border-2 border-card bg-primary" onPointerDown={(e) => down(e, el, "resize")} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} />}
    </button>)}
  </div>;
}

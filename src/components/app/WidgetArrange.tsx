import { ArrowDown, ArrowUp, GripVertical, LayoutGrid, RotateCcw } from "lucide-react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { applyOrder, moveUnit } from "@/lib/widget-order";

type ArrangeCtx = {
  arranging: boolean;
  order: readonly string[];
  move: (from: number, to: number) => void;
  drag: number | null;
  setDrag: (i: number | null) => void;
};

const Ctx = createContext<ArrangeCtx | null>(null);

/** Panel order for one page, remembered on this device under `key`. `visible` hides panels the current user can't see. */
export function useWidgetOrder<K extends string>(key: string, units: readonly K[], visible?: (u: K) => boolean) {
  const [saved, setSaved] = useState<K[] | null>(null);
  const [arranging, setArranging] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);

  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(key) ?? "null");
      if (Array.isArray(v)) setSaved(v as K[]);
    } catch { /* a broken save just means the default layout */ }
  }, [key]);

  const order = applyOrder(units, saved).filter((u) => !visible || visible(u));
  const save = (o: K[] | null) => {
    setSaved(o);
    if (o) localStorage.setItem(key, JSON.stringify(o));
    else localStorage.removeItem(key);
  };
  const move = (from: number, to: number) => save(moveUnit(order, from, to));
  const ctx: ArrangeCtx = { arranging, order, move, drag, setDrag };
  return { order, arranging, setArranging, saved, save, move, ctx };
}

export function ArrangeProvider({ value, children }: { value: ArrangeCtx; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** The Rearrange / Done + Reset controls and the on-screen hint. */
export function ArrangeBar({ arranging, onToggle, onReset, showReset }: { arranging: boolean; onToggle: () => void; onReset: () => void; showReset: boolean }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={arranging ? "default" : "outline"} onClick={onToggle}><LayoutGrid className="mr-1 h-4 w-4" />{arranging ? "Done arranging" : "Rearrange"}</Button>
        {arranging && showReset && <Button size="sm" variant="ghost" onClick={onReset}><RotateCcw className="mr-1 h-4 w-4" />Reset</Button>}
      </div>
      {arranging && <p className="rounded-lg border border-dashed border-primary/50 bg-primary/5 px-3 py-2 text-xs font-medium">Drag any box to a new spot, or use the arrows. Your layout is saved on this device.</p>}
    </div>
  );
}

/** Wraps one panel: plain most of the time, draggable with a labelled handle while arranging. */
export function WidgetFrame({ id, label, children, className }: { id: string; label: string; children: ReactNode; className?: string }) {
  const ctx = useContext(Ctx);
  const i = ctx ? ctx.order.indexOf(id) : -1;
  if (!ctx || !ctx.arranging || i < 0) return <div className={className}>{children}</div>;
  return (
    <div
      draggable
      onDragStart={() => ctx.setDrag(i)}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); if (ctx.drag !== null) ctx.move(ctx.drag, i); ctx.setDrag(null); }}
      onDragEnd={() => ctx.setDrag(null)}
      className={`relative min-w-0 cursor-grab rounded-xl outline-2 outline-offset-4 outline-dashed outline-primary/55 ${ctx.drag === i ? "opacity-40" : ""} ${className ?? ""}`}
    >
      <div className="absolute -top-3 left-3 z-[600] flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-bold shadow">
        <GripVertical className="h-3.5 w-3.5 text-muted-foreground" />{label}
        <button type="button" aria-label={`Move ${label} up`} disabled={i === 0} onClick={() => ctx.move(i, i - 1)} className="rounded p-0.5 hover:bg-muted disabled:opacity-30"><ArrowUp className="h-3 w-3" /></button>
        <button type="button" aria-label={`Move ${label} down`} disabled={i === ctx.order.length - 1} onClick={() => ctx.move(i, i + 1)} className="rounded p-0.5 hover:bg-muted disabled:opacity-30"><ArrowDown className="h-3 w-3" /></button>
      </div>
      <div className="pointer-events-none">{children}</div>
    </div>
  );
}

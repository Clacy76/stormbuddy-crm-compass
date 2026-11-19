import { useMemo, useState } from "react";
import { Box, PanelTop } from "lucide-react";
import { formatFeetInches, type PlanDocument } from "@/lib/concept-plan";
import { VIEW_ASSUMPTIONS, conceptual3D, frontElevation, resolveFront } from "@/lib/plan-views";
import { Button } from "@/components/ui/button";

const FILL: Record<string, string> = { door: "var(--accent-foreground)", garage: "var(--muted-foreground)", window: "var(--primary)" };

/** Front elevation and conceptual 3D computed from the same plan walls and openings, so they follow every edit. */
export function PlanViews({ doc }: { doc: PlanDocument }) {
  const [mode, setMode] = useState<"elevation" | "3d">("elevation");
  const [yaw, setYaw] = useState(-30); const [tilt, setTilt] = useState(28);
  const front = resolveFront(doc);
  const elevation = useMemo(() => front.edge ? frontElevation(doc, front.edge) : null, [doc, front.edge]);
  const model = useMemo(() => mode === "3d" && doc.walls.length ? conceptual3D(doc, yaw, tilt, front.edge ?? "bottom") : null, [doc, yaw, tilt, mode, front.edge]);
  if (!doc.walls.length) return null;
  const A = VIEW_ASSUMPTIONS;
  return <div className="border-t border-border p-3" aria-label="Plan views">
    <div className="mb-2 flex flex-wrap items-center gap-2">
      <Button size="sm" variant={mode === "elevation" ? "default" : "outline"} onClick={() => setMode("elevation")}><PanelTop className="h-4 w-4" />Front elevation</Button>
      <Button size="sm" variant={mode === "3d" ? "default" : "outline"} onClick={() => setMode("3d")}><Box className="h-4 w-4" />Conceptual 3D</Button>
      <span className="text-xs text-muted-foreground">Same walls and openings as the plan · updates with every edit</span>
    </div>
    {mode === "elevation" && (!elevation ? <p className="text-sm text-warning-ink">{front.reason} Choose the front of the house in Draft with Stormy to see the front elevation.</p> :
      <svg role="img" aria-label="Front elevation" className="h-64 w-full rounded bg-muted/20" viewBox={`-2 ${-elevation.ridgeHeight - 3} ${elevation.width + 4} ${elevation.ridgeHeight + 6}`}>
        <line x1={-2} y1={0} x2={elevation.width + 2} y2={0} stroke="var(--muted-foreground)" strokeWidth={0.15} />
        <polygon points={`${-A.overhangFt},${-elevation.wallHeight} ${elevation.width + A.overhangFt},${-elevation.wallHeight} ${elevation.width - elevation.roofInset},${-elevation.ridgeHeight} ${elevation.roofInset},${-elevation.ridgeHeight}`} fill="var(--muted)" stroke="var(--foreground)" strokeWidth={0.12} />
        {elevation.segments.map((seg, i) => <rect key={i} x={seg.u1} y={-elevation.wallHeight} width={seg.u2 - seg.u1} height={elevation.wallHeight} fill="var(--card)" stroke="var(--foreground)" strokeWidth={0.1} />)}
        {elevation.openings.map((o) => <g key={o.id} aria-label={`${o.style === "french" ? "French window" : o.kind} on front elevation`}>
          <rect x={o.u1} y={-o.top} width={o.u2 - o.u1} height={o.top - o.bottom} fill={FILL[o.kind]} opacity={o.kind === "window" ? 0.35 : 0.55} stroke="var(--foreground)" strokeWidth={0.08} />
          {o.style === "french" && <><line x1={(o.u1 + o.u2) / 2} y1={-o.top} x2={(o.u1 + o.u2) / 2} y2={-o.bottom} stroke="var(--foreground)" strokeWidth={0.08} />{[1, 2].map((k) => <line key={k} x1={o.u1} y1={-(o.bottom + (o.top - o.bottom) * k / 3)} x2={o.u2} y2={-(o.bottom + (o.top - o.bottom) * k / 3)} stroke="var(--foreground)" strokeWidth={0.04} />)}</>}
          {o.kind === "garage" && [1, 2, 3].map((k) => <line key={k} x1={o.u1} y1={-(o.top * k / 4)} x2={o.u2} y2={-(o.top * k / 4)} stroke="var(--foreground)" strokeWidth={0.05} />)}
        </g>)}
        <text x={elevation.width / 2} y={2.2} textAnchor="middle" fontSize={0.9} fill="var(--muted-foreground)">{formatFeetInches(elevation.width)} wide · front elevation · concept only</text>
      </svg>)}
    {mode === "3d" && model && <>
      <svg role="img" aria-label="Conceptual 3D view" className="h-72 w-full rounded bg-muted/20" viewBox={(() => { const xs = model.faces.flatMap((f) => f.projected.map((p) => p.x)), ys = model.faces.flatMap((f) => f.projected.map((p) => p.y)); const minX = Math.min(...xs) - 3, minY = Math.min(...ys) - 3; return `${minX} ${minY} ${Math.max(...xs) - minX + 3} ${Math.max(...ys) - minY + 3}`; })()}>
        {model.faces.map((f, i) => <polygon key={i} points={f.projected.map((p) => `${p.x},${p.y}`).join(" ")} fill={f.kind === "roof" ? `color-mix(in oklab, var(--muted-foreground) ${Math.round(40 + f.shade * 40)}%, var(--card))` : f.kind === "wall" ? "var(--card)" : FILL[f.kind]} fillOpacity={f.kind === "roof" ? 0.9 : f.kind === "wall" ? 0.92 : 0.7} stroke="var(--foreground)" strokeWidth={f.kind === "wall" || f.kind === "roof" ? 0.08 : 0.05} strokeOpacity={0.6} />)}
      </svg>
      <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
        <label className="flex items-center gap-2">Rotate <input aria-label="Rotate 3D view" type="range" min={-180} max={180} value={yaw} onChange={(e) => setYaw(Number(e.target.value))} className="w-full" /></label>
        <label className="flex items-center gap-2">Tilt <input aria-label="Tilt 3D view" type="range" min={10} max={70} value={tilt} onChange={(e) => setTilt(Number(e.target.value))} className="w-full" /></label>
      </div>
    </>}
    <p className="mt-2 text-xs text-muted-foreground">Assumptions: {A.wallHeightFt} ft walls, wall thickness not modeled, hip roof at 6/12 over the plan's outer rectangle (garage included), interior walls hidden in 3D with {A.overhangFt} ft overhang, doors {formatFeetInches(A.doorHeightFt)}, garage doors {A.garageDoorHeightFt} ft, windows {A.windowSillFt} ft sill × {A.windowHeightFt} ft, French windows {A.frenchSillFt} ft sill × {A.frenchHeightFt} ft. Concept visualization only — not construction or engineering.</p>
  </div>;
}

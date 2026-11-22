import { useMemo, useState } from "react";
import { Box, PanelTop } from "lucide-react";
import { formatFeetInches, type PlanDocument } from "@/lib/concept-plan";
import { VIEW_ASSUMPTIONS, conceptual3D, frontElevation, resolveFront } from "@/lib/plan-views";
import { stackedConceptual3D, stackedFrontElevation, viewFrontFloor } from "@/lib/plan-story-views";
import type { PlanProject } from "@/lib/plan-floors";
import { Button } from "@/components/ui/button";

const FILL: Record<string, string> = { door: "var(--accent-foreground)", garage: "var(--muted-foreground)", window: "var(--primary)" };

/** Front elevation and conceptual 3D computed from the same native floor geometry. */
export function PlanViews({ doc, project }: { doc: PlanDocument; project?: PlanProject }) {
  const [mode, setMode] = useState<"elevation" | "3d">("elevation");
  const [yaw, setYaw] = useState(-30); const [tilt, setTilt] = useState(28);
  const frontFloor = project ? viewFrontFloor(project) : undefined;
  const front = resolveFront(frontFloor?.document ?? doc);
  const hasWalls = project ? project.floors.some((floor) => floor.document.walls.length) : doc.walls.length > 0;
  const elevation = useMemo(() => front.edge ? frontElevation(doc, front.edge) : null, [doc, front.edge]);
  const stackedElevation = useMemo(() => project && front.edge ? stackedFrontElevation(project, front.edge) : null, [project, front.edge]);
  const activeFloorId = project?.floors.find((floor) => floor.document === doc)?.id;
  const denseTower = (project?.floors.length ?? 0) > 12;
  const model = useMemo(() => mode === "3d" && hasWalls ? project ? stackedConceptual3D(project, yaw, tilt, front.edge ?? "bottom", { simplified: denseTower, ...(activeFloorId ? { activeFloorId } : {}) }) : conceptual3D(doc, yaw, tilt, front.edge ?? "bottom") : null, [doc, project, yaw, tilt, mode, front.edge, hasWalls, denseTower, activeFloorId]);
  if (!hasWalls) return null;
  const A = VIEW_ASSUMPTIONS, stories = project?.floors.filter((floor) => floor.document.walls.length) ?? [];
  return <div className="border-t border-border p-3" aria-label="Plan views">
    <div className="mb-2 flex flex-wrap items-center gap-2">
      <Button size="sm" variant={mode === "elevation" ? "default" : "outline"} onClick={() => setMode("elevation")}><PanelTop className="h-4 w-4" />{stories.length > 1 ? "Stacked elevation" : "Front elevation"}</Button>
      <Button size="sm" variant={mode === "3d" ? "default" : "outline"} onClick={() => setMode("3d")}><Box className="h-4 w-4" />Conceptual 3D</Button>
      <span className="text-xs text-muted-foreground">Same walls and openings as the plan · updates with every edit</span>
    </div>
    {mode === "elevation" && project && !stackedElevation && <p className="text-sm text-warning-ink">{front.reason} Choose the front of the house in Draft with Stormy to see the stacked elevation.</p>}
    {mode === "elevation" && project && stackedElevation && (() => {
      const view = stackedElevation, top = view.floors.at(-1), roofBase = top ? top.baseElevationFt + top.wallHeight : 0;
      const labelFont = Math.max(0.75, view.ridgeHeight / 24);
      return <svg role="img" aria-label={view.floors.length > 1 ? "Stacked front elevation" : "Front elevation"} className="h-80 w-full rounded bg-muted/20" viewBox={`-2 ${-view.ridgeHeight - 3} ${view.width + labelFont * 24 + 4} ${view.ridgeHeight + 6}`}>
        <line x1={-2} y1={0} x2={view.width + 2} y2={0} stroke="var(--muted-foreground)" strokeWidth={0.15} />
        {top && <polygon points={`${-A.overhangFt},${-roofBase} ${view.width + A.overhangFt},${-roofBase} ${view.width - view.roofInset},${-view.ridgeHeight} ${view.roofInset},${-view.ridgeHeight}`} fill="var(--muted)" stroke="var(--foreground)" strokeWidth={0.12} />}
        {view.floors.map((floor) => { const offset = (view.width - floor.width) / 2, showDetails = !denseTower || floor.floorId === activeFloorId, showLabel = !denseTower || floor.floorId === activeFloorId || floor.level === 0 || floor === top;
          const segments = showDetails ? floor.segments : [{ u1: Math.min(...floor.segments.map((segment) => segment.u1)), u2: Math.max(...floor.segments.map((segment) => segment.u2)) }];
          return <g key={floor.floorId} aria-label={`${floor.name} elevation`}>
          {segments.map((seg, i) => <rect key={i} x={offset + seg.u1} y={-(floor.baseElevationFt + floor.wallHeight)} width={seg.u2 - seg.u1} height={floor.wallHeight} fill="var(--card)" stroke="var(--foreground)" strokeWidth={0.1} />)}
          {showDetails && floor.openings.map((opening) => <g key={opening.id} aria-label={`${opening.style === "french" ? "French window" : opening.kind} on ${floor.name}`}>
            <rect x={offset + opening.u1} y={-opening.top} width={opening.u2 - opening.u1} height={opening.top - opening.bottom} fill={FILL[opening.kind]} opacity={opening.kind === "window" ? 0.35 : 0.55} stroke="var(--foreground)" strokeWidth={0.08} />
            {opening.style === "french" && <><line x1={offset + (opening.u1 + opening.u2) / 2} y1={-opening.top} x2={offset + (opening.u1 + opening.u2) / 2} y2={-opening.bottom} stroke="var(--foreground)" strokeWidth={0.08} />{[1, 2].map((k) => <line key={k} x1={offset + opening.u1} y1={-(opening.bottom + (opening.top - opening.bottom) * k / 3)} x2={offset + opening.u2} y2={-(opening.bottom + (opening.top - opening.bottom) * k / 3)} stroke="var(--foreground)" strokeWidth={0.04} />)}</>}
            {opening.kind === "garage" && [1, 2, 3].map((k) => <line key={k} x1={offset + opening.u1} y1={-(opening.bottom + (opening.top - opening.bottom) * k / 4)} x2={offset + opening.u2} y2={-(opening.bottom + (opening.top - opening.bottom) * k / 4)} stroke="var(--foreground)" strokeWidth={0.05} />)}
          </g>)}
          {showLabel && <text x={view.width + 1} y={-(floor.baseElevationFt + floor.wallHeight / 2)} fontSize={labelFont} fill="var(--muted-foreground)">{floor.name} · {floor.baseElevationFt.toFixed(1)} ft</text>}
        </g>; })}
        <text x={view.width / 2} y={labelFont * 1.8} textAnchor="middle" fontSize={labelFont} fill="var(--muted-foreground)">{formatFeetInches(view.width)} wide · {view.floors.length} {view.floors.length === 1 ? "story" : "stories"} · concept only</text>
      </svg>;
    })()}
    {mode === "elevation" && !project && (!elevation ? <p className="text-sm text-warning-ink">{front.reason} Choose the front of the house in Draft with Stormy to see the front elevation.</p> :
      <svg role="img" aria-label="Front elevation" className="h-64 w-full rounded bg-muted/20" viewBox={`-2 ${-elevation.ridgeHeight - 3} ${elevation.width + 4} ${elevation.ridgeHeight + 6}`}>
        <line x1={-2} y1={0} x2={elevation.width + 2} y2={0} stroke="var(--muted-foreground)" strokeWidth={0.15} />
        <polygon points={`${-A.overhangFt},${-elevation.wallHeight} ${elevation.width + A.overhangFt},${-elevation.wallHeight} ${elevation.width - elevation.roofInset},${-elevation.ridgeHeight} ${elevation.roofInset},${-elevation.ridgeHeight}`} fill="var(--muted)" stroke="var(--foreground)" strokeWidth={0.12} />
        {elevation.segments.map((seg, i) => <rect key={i} x={seg.u1} y={-elevation.wallHeight} width={seg.u2 - seg.u1} height={elevation.wallHeight} fill="var(--card)" stroke="var(--foreground)" strokeWidth={0.1} />)}
        {elevation.openings.map((o) => <g key={o.id} aria-label={`${o.style === "french" ? "French window" : o.kind} on front elevation`}><rect x={o.u1} y={-o.top} width={o.u2 - o.u1} height={o.top - o.bottom} fill={FILL[o.kind]} opacity={o.kind === "window" ? 0.35 : 0.55} stroke="var(--foreground)" strokeWidth={0.08} />{o.style === "french" && <line x1={(o.u1 + o.u2) / 2} y1={-o.top} x2={(o.u1 + o.u2) / 2} y2={-o.bottom} stroke="var(--foreground)" strokeWidth={0.08} />}</g>)}
        <text x={elevation.width / 2} y={2.2} textAnchor="middle" fontSize={0.9} fill="var(--muted-foreground)">{formatFeetInches(elevation.width)} wide · front elevation · concept only</text>
      </svg>)}
    {mode === "3d" && model && <>
      <svg role="img" aria-label={stories.length > 1 ? "Stacked conceptual 3D view" : "Conceptual 3D view"} className="h-96 w-full rounded bg-muted/20" viewBox={(() => { const xs = model.faces.flatMap((f) => f.projected.map((p) => p.x)), ys = model.faces.flatMap((f) => f.projected.map((p) => p.y)); const minX = Math.min(...xs) - 3, minY = Math.min(...ys) - 3; return `${minX} ${minY} ${Math.max(...xs) - minX + 3} ${Math.max(...ys) - minY + 3}`; })()}>
        {model.faces.map((f, i) => <polygon key={i} points={f.projected.map((p) => `${p.x},${p.y}`).join(" ")} fill={f.kind === "roof" ? `color-mix(in oklab, var(--muted-foreground) ${Math.round(40 + f.shade * 40)}%, var(--card))` : f.kind === "wall" ? "var(--card)" : FILL[f.kind]} fillOpacity={f.kind === "roof" ? 0.9 : f.kind === "wall" ? 0.92 : 0.7} stroke="var(--foreground)" strokeWidth={f.kind === "wall" || f.kind === "roof" ? 0.08 : 0.05} strokeOpacity={0.6} />)}
      </svg>
      <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2"><label className="flex items-center gap-2">Rotate <input aria-label="Rotate 3D view" type="range" min={-180} max={180} value={yaw} onChange={(e) => setYaw(Number(e.target.value))} className="w-full" /></label><label className="flex items-center gap-2">Tilt <input aria-label="Tilt 3D view" type="range" min={10} max={70} value={tilt} onChange={(e) => setTilt(Number(e.target.value))} className="w-full" /></label></div>
    </>}
    {denseTower && <p className="mt-2 text-xs text-muted-foreground">Simplified {stories.length}-story tower display: the active story retains detailed openings; other stories use simple massing. Use floor search to inspect any story.</p>}
    <p className="mt-2 text-xs text-muted-foreground">Assumptions: {project ? denseTower ? `${stories.length} occupied stories; per-floor elevations and heights remain saved in the floor list` : stories.map((floor) => `${floor.name} ${floor.heightFt.toFixed(2)} ft at ${floor.elevationFt.toFixed(2)} ft`).join(" · ") : `${A.wallHeightFt} ft walls`}; wall thickness not modeled; hip roof at 6/12 over the shared outer rectangle with {A.overhangFt} ft overhang; interior walls hidden in 3D. Stacked elevation and 3D are conceptual massing only — not structural, egress, construction, or engineering review.</p>
  </div>;
}

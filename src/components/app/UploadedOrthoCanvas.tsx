import { useRef, useState } from "react";
import { uploadedPixelToPoint, uploadedPointToPixel, type UploadCalibration } from "@/lib/roof-imagery";
import type { LatLng } from "@/lib/roof-math";
import type { TraceFacet } from "@/lib/roof-trace";

const COLORS = ["#FF783D", "#3B82F6", "#22C55E", "#A855F7", "#EAB308", "#EC4899", "#14B8A6", "#F97316"];

/** A separate provider surface: no Google map, tiles, controls, coordinates, or imported Google guides. */
export function UploadedOrthoCanvas({ imageUrl, calibration, facets, pending, selected, drawing, onAddPoint, onSelect, onMoveVertex, onRemoveVertex }: {
  imageUrl: string;
  calibration: UploadCalibration;
  facets: TraceFacet[];
  pending: LatLng[];
  selected: number;
  drawing: boolean;
  onAddPoint: (point: LatLng) => void;
  onSelect: (index: number) => void;
  onMoveVertex: (facetIndex: number, vertexIndex: number, point: LatLng) => void;
  onRemoveVertex: (facetIndex: number, vertexIndex: number) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ facet: number; vertex: number } | null>(null);
  const pointFromEvent = (event: { clientX: number; clientY: number }): LatLng | null => {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return null;
    const pixel = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const x = Math.max(0, Math.min(calibration.pixelWidth, pixel.x));
    const y = Math.max(0, Math.min(calibration.pixelHeight, pixel.y));
    return uploadedPixelToPoint(x, y, calibration);
  };
  const pixels = (points: LatLng[]) => points.map((point) => uploadedPointToPixel(point, calibration));
  return <div className="absolute inset-0 overflow-auto bg-muted p-2">
    <div className="relative mx-auto h-full max-h-full w-auto max-w-full" style={{ aspectRatio: `${calibration.pixelWidth}/${calibration.pixelHeight}` }}>
      <img src={imageUrl} alt="Licensed uploaded ortho reference for tracing" draggable={false} className="absolute inset-0 h-full w-full select-none object-fill" />
      <svg ref={svgRef} viewBox={`0 0 ${calibration.pixelWidth} ${calibration.pixelHeight}`} className="absolute inset-0 h-full w-full touch-none" aria-label="Uploaded ortho tracing canvas"
        onPointerDown={(event) => { if (!drawing || drag || event.button !== 0) return; const point = pointFromEvent(event); if (point) onAddPoint(point); }}
        onPointerMove={(event) => { if (!drag) return; const point = pointFromEvent(event); if (point) onMoveVertex(drag.facet, drag.vertex, point); }}
        onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}>
        {facets.map((facet, index) => <g key={index}>
          <polygon points={pixels(facet.path).map((point) => `${point.x},${point.y}`).join(" ")} fill={COLORS[index % COLORS.length]} fillOpacity={facet.included === false ? 0.04 : 0.22} stroke={COLORS[index % COLORS.length]} strokeWidth={index === selected ? 4 : 2} onPointerDown={(event) => { if (!drawing) { event.stopPropagation(); onSelect(index); } }} />
          {facet.path.map((point, vertex) => { const pixel = uploadedPointToPixel(point, calibration); return <circle key={vertex} cx={pixel.x} cy={pixel.y} r={Math.max(4, calibration.pixelWidth / 250)} className="cursor-move fill-background stroke-primary" strokeWidth={Math.max(1.5, calibration.pixelWidth / 700)} onPointerDown={(event) => { event.preventDefault(); event.stopPropagation(); onSelect(index); setDrag({ facet: index, vertex }); event.currentTarget.setPointerCapture(event.pointerId); }} onContextMenu={(event) => { event.preventDefault(); if (facet.path.length > 3) onRemoveVertex(index, vertex); }}><title>Drag to edit; right-click to remove this corner</title></circle>; })}
        </g>)}
        {pending.length > 0 && <polygon points={pixels(pending).map((point) => `${point.x},${point.y}`).join(" ")} fill="none" stroke={COLORS[facets.length % COLORS.length]} strokeWidth={3} strokeDasharray="8 5" pointerEvents="none" />}
      </svg>
    </div>
  </div>;
}

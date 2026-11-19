import { closedPlanFaces, formatFeetInches, openingOnWall, planBounds, summarizePlan, wallLength, type PlanDocument, type PlanUnderlay } from "./concept-plan";

export type PdfScale = 2 | 4 | 8 | 16;
export type PlanPdfMetadata = { title: string; revision: number; company: string; customer?: string; address?: string; createdAt?: string };
export const scaleLabel = (scale: PdfScale) => `1/${scale}" = 1'-0"`;

export function planPdfLayout(document: PlanDocument, scale: PdfScale) {
  const pageWidth = 792, pageHeight = 612, margin = 42, header = 82, footer = 44;
  const availableWidth = pageWidth - margin * 2, availableHeight = pageHeight - header - footer;
  const plan = planBounds(document);
  const bounds = document.underlay ? (() => {
    const underlayHeight = document.underlay!.widthFt / document.underlay!.aspectRatio;
    const minX = Math.min(plan.minX, document.underlay!.x), minY = Math.min(plan.minY, document.underlay!.y);
    const maxX = Math.max(plan.maxX, document.underlay!.x + document.underlay!.widthFt), maxY = Math.max(plan.maxY, document.underlay!.y + underlayHeight);
    return { minX, minY, maxX, maxY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
  })() : plan;
  const pointsPerFoot = 72 / scale;
  if (bounds.width * pointsPerFoot > availableWidth || bounds.height * pointsPerFoot > availableHeight) throw new Error(`The plan or its underlay does not fit at ${scaleLabel(scale)}. Choose a smaller drawing scale.`);
  const drawingWidth = bounds.width * pointsPerFoot, drawingHeight = bounds.height * pointsPerFoot;
  return { pageWidth, pageHeight, margin, header, footer, availableWidth, availableHeight, bounds, pointsPerFoot,
    originX: margin + (availableWidth - drawingWidth) / 2 - bounds.minX * pointsPerFoot,
    originY: header + (availableHeight + drawingHeight) / 2 + bounds.minY * pointsPerFoot,
  };
}

export async function exportConceptPlanPdf(document: PlanDocument, metadata: PlanPdfMetadata, scale: PdfScale, underlayImage?: { dataUrl: string; mime: string } | null) {
  const { jsPDF } = await import("jspdf");
  const layout = planPdfLayout(document, scale), pdf = new jsPDF({ unit: "pt", format: "letter", orientation: "landscape" });
  const summary = summarizePlan(document), px = (x: number) => layout.originX + x * layout.pointsPerFoot, py = (y: number) => layout.originY - y * layout.pointsPerFoot;
  const imageType = underlayImage?.mime === "image/png" ? "PNG" : underlayImage?.mime === "image/webp" ? "WEBP" : "JPEG";
  if (document.underlay && underlayImage) drawUnderlay(pdf, document.underlay, underlayImage.dataUrl, imageType, px, py, layout.pointsPerFoot);
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(18); pdf.setTextColor(23, 44, 71); pdf.text(metadata.title || "Concept plan", layout.margin, 34);
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(70, 70, 70);
  pdf.text(`${metadata.company} · Revision ${metadata.revision} · ${scaleLabel(scale)}`, layout.margin, 52);
  pdf.text(`${metadata.customer ?? "No lead associated"}${metadata.address ? ` · ${metadata.address}` : ""}`, layout.margin, 66);
  pdf.text(`Added area ${summary.addedAreaSqft.toFixed(2)} sq ft · Proposed walls ${summary.proposedWallFt.toFixed(2)} ft`, layout.pageWidth - layout.margin, 34, { align: "right" });
  pdf.text("CONCEPT DRAWING — customer review and estimating only; not for construction", layout.pageWidth - layout.margin, 52, { align: "right" });
  pdf.setDrawColor(225, 229, 234); pdf.setLineWidth(0.35);
  for (let x = Math.ceil(layout.bounds.minX); x <= layout.bounds.maxX; x++) { pdf.line(px(x), py(layout.bounds.minY), px(x), py(layout.bounds.maxY)); }
  for (let y = Math.ceil(layout.bounds.minY); y <= layout.bounds.maxY; y++) { pdf.line(px(layout.bounds.minX), py(y), px(layout.bounds.maxX), py(y)); }
  for (const wall of document.walls) {
    const a = document.nodes.find((node) => node.id === wall.a), b = document.nodes.find((node) => node.id === wall.b); if (!a || !b) continue;
    pdf.setDrawColor(wall.kind === "proposed" ? 255 : 100, wall.kind === "proposed" ? 120 : 110, wall.kind === "proposed" ? 61 : 120);
    pdf.setLineWidth(wall.kind === "proposed" ? 4 : 2.5); pdf.setLineDashPattern(wall.kind === "existing" ? [6, 3] : [], 0);
    pdf.line(px(a.x), py(a.y), px(b.x), py(b.y)); pdf.setLineDashPattern([], 0);
    const length = wallLength(wall, document.nodes), mx = (px(a.x) + px(b.x)) / 2, my = (py(a.y) + py(b.y)) / 2;
    const dx = b.x - a.x, dy = b.y - a.y, norm = Math.max(0.001, Math.hypot(dx, dy));
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(8); pdf.setTextColor(45, 55, 65);
    pdf.text(formatFeetInches(length), mx - dy / norm * 9, my - dx / norm * 9, { align: "center" });
  }
  for (const label of document.labels ?? []) {
    pdf.setFont("helvetica", "bold"); pdf.setFontSize(8); pdf.setTextColor(23, 44, 71); pdf.text(label.text, px(label.x), py(label.y), { align: "center" });
    if (label.detail) { pdf.setFont("helvetica", "normal"); pdf.setFontSize(6); pdf.setTextColor(90, 90, 90); pdf.text(label.detail, px(label.x), py(label.y) + 8, { align: "center" }); }
  }
  if (document.concept) { pdf.setFont("helvetica", "bold"); pdf.setFontSize(9); pdf.setTextColor(170, 90, 20); pdf.text(`CONCEPT SKETCH drafted with Stormy · living ${document.concept.computedLivingSqft.toFixed(0)} sq ft · garage ${document.concept.garageSqft.toFixed(0)} sq ft (separate)`, layout.margin, 78); }
  for (const opening of document.openings) {
    const wall = document.walls.find((item) => item.id === opening.wallId); if (!wall) continue;
    const placed = openingOnWall(opening, wall, document.nodes); if (!placed) continue;
    pdf.setDrawColor(255, 255, 255); pdf.setLineWidth(7); pdf.line(px(placed.start.x), py(placed.start.y), px(placed.end.x), py(placed.end.y));
    pdf.setDrawColor(23, 44, 71); pdf.setLineWidth(2); pdf.line(px(placed.start.x), py(placed.start.y), px(placed.end.x), py(placed.end.y));
    pdf.setFontSize(7); pdf.setTextColor(23, 44, 71); pdf.text(opening.kind.toUpperCase(), px(placed.midpoint.x), py(placed.midpoint.y) - 5, { align: "center" });
  }
  for (const face of closedPlanFaces(document).filter((item) => item.hasProposed)) {
    pdf.setFont("helvetica", "bold"); pdf.setFontSize(10); pdf.setTextColor(23, 44, 71);
    pdf.text(`${face.areaSqft.toFixed(2)} sq ft`, px(face.centroid.x), py(face.centroid.y), { align: "center" });
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(7); pdf.text("ADDED AREA", px(face.centroid.x), py(face.centroid.y) + 11, { align: "center" });
  }
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(8); pdf.setTextColor(80, 80, 80);
  pdf.text(`Doors ${summary.doors} · Windows ${summary.windows} · Garage openings ${summary.garageOpenings} · Closed added areas ${summary.closedAreaCount}`, layout.margin, layout.pageHeight - 25);
  pdf.text("Dimensions are user-entered concept geometry. Underlay scale, when used, is manually calibrated and must be field-verified.", layout.pageWidth - layout.margin, layout.pageHeight - 25, { align: "right" });
  return new Response(pdf.output("arraybuffer"), { headers: { "Content-Type": "application/pdf" } }).blob();
}

function drawUnderlay(pdf: any, underlay: PlanUnderlay, dataUrl: string, type: string, px: (x: number) => number, py: (y: number) => number, pointsPerFoot: number) {
  const width = underlay.widthFt * pointsPerFoot, height = width / underlay.aspectRatio;
  try {
    pdf.saveGraphicsState(); pdf.setGState(new pdf.GState({ opacity: underlay.opacity }));
    pdf.addImage(dataUrl, type, px(underlay.x), py(underlay.y) - height, width, height);
    pdf.restoreGraphicsState();
  } catch { pdf.restoreGraphicsState(); }
}

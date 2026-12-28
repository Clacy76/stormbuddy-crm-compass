import QRCode from "qrcode";
import sampleInspection from "@/assets/outreach/sample-inspection.jpg";
import sampleNeighborhood from "@/assets/outreach/sample-neighborhood.jpg";
import sampleCommercial from "@/assets/outreach/sample-commercial.jpg";
import { BASE, BLEED_IN, DEMO_QR_TARGET, LINE, SIZES, elementText, fitPoints, fitText, templateFor, toneColor, type El, type Mailer, type Measure, type SampleArt, type Side } from "./outreach";

/* QR colors stay pure black on white whatever the brand palette is, so the code keeps scanning. */
const INK = "#000000", PAPER = "#ffffff", QR_MARGIN = 4;
const SAMPLES: Record<SampleArt, string> = { inspection: sampleInspection, neighborhood: sampleNeighborhood, commercial: sampleCommercial };
export const artSource = (m: Mailer) => m.art ?? SAMPLES[templateFor(m.template).art];
export interface ProofImages { art: HTMLImageElement | null; logo: HTMLImageElement | null }
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error("Image could not be rendered")); img.src = src; });
}

/** Same settings as the DealerIQ print editor: correction level M, four-module quiet zone. */
export function qrMatrix(target: string) {
  const { modules } = QRCode.create(target, { errorCorrectionLevel: "M" });
  return { size: modules.size, total: modules.size + QR_MARGIN * 2, dark: (x: number, y: number) => !!modules.get(y, x) };
}

const FONT = "Archivo, Arial, sans-serif";
let ruler: CanvasRenderingContext2D | null = null;
export const canvasMeasure: Measure = (line, size, e) => {
  ruler ??= document.createElement("canvas").getContext("2d");
  if (!ruler) return line.length * size * 0.0078;
  ruler.font = `${e.italic ? "italic " : ""}${e.weight ?? 700} 100px ${FONT}`;
  return (ruler.measureText(line).width / 100) * (size / 72);
};
export const fontsReady = async () => { try { await Promise.all([500, 700, 900].map((w) => document.fonts.load(`${w} 40px Archivo`))); } catch { /* falls back to Arial */ } };

/** Anything touching the trim edge runs on through the bleed, so a slightly off cut never shows white. */
function bled(e: El, b: number) {
  const x = e.x <= 0.001 ? -b : e.x, y = e.y <= 0.001 ? -b : e.y;
  return { x, y, r: e.x + e.w >= BASE.w - 0.001 ? BASE.w + b : e.x + e.w, d: e.y + e.h >= BASE.h - 0.001 ? BASE.h + b : e.y + e.h };
}
const jag = (i: number) => (Math.sin(i * 12.9898) * 43758.5453) % 1;

function drawShape(c: CanvasRenderingContext2D, e: El, color: string, b: number) {
  const { x, y, r, d } = bled(e, b), h = d - y;
  c.fillStyle = color; c.beginPath();
  if (e.edge === "slant") { c.moveTo(x, y); c.lineTo(r, y); c.lineTo(r - h * 0.18, d); c.lineTo(x, d); }
  else if (e.edge === "slantLeft") { c.moveTo(x + h * 0.18, y); c.lineTo(r, y); c.lineTo(r, d); c.lineTo(x, d); }
  else if (e.edge === "rough") {
    const n = 46; c.moveTo(r, y); c.lineTo(r, d);
    for (let i = n; i >= 0; i--) c.lineTo(x + 0.22 + 0.12 * Math.sin(i * 0.32) + jag(i) * 0.09, y + (h * i) / n);
  } else if (e.edge === "brush") {
    const n = 14, lean = h * 0.12;
    c.moveTo(x + lean, y + 0.03); c.lineTo(r, y);
    for (let i = 1; i < n; i++) c.lineTo(r - (lean * i) / n + jag(i) * 0.07, y + (h * i) / n);
    c.lineTo(r - lean, d - 0.03); c.lineTo(x, d);
    for (let i = n - 1; i > 0; i--) c.lineTo(x + (lean * (n - i)) / n + jag(i + 30) * 0.07, y + (h * i) / n);
  } else c.rect(x, y, r - x, h);
  c.closePath(); c.fill();
}
function drawPhoto(c: CanvasRenderingContext2D, e: El, img: HTMLImageElement, b: number) {
  const { x, y, r, d } = bled(e, b), w = r - x, h = d - y, k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / k, sh = h / k;
  c.drawImage(img, (img.naturalWidth - sw) * (e.focus ?? 0.5), (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
}
/** Canvas text is set at 100× so tiny inch-based font sizes keep their hinting. */
function line(c: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, e: Pick<El, "weight" | "italic">, align: CanvasTextAlign = "left", maxW?: number) {
  c.save(); c.translate(x, y); c.scale(0.01, 0.01);
  c.font = `${e.italic ? "italic " : ""}${e.weight ?? 700} ${(size / 72) * 100}px ${FONT}`; c.textAlign = align; c.textBaseline = "alphabetic";
  if (maxW) c.fillText(value, 0, 0, maxW * 100); else c.fillText(value, 0, 0);
  c.restore();
}
function drawElement(c: CanvasRenderingContext2D, m: Mailer, e: El, images: ProofImages, b: number) {
  const color = toneColor(e.color ?? "ink", m.brand);
  if (e.type === "shape") return drawShape(c, e, toneColor(e.fill ?? "primary", m.brand), b);
  if (e.type === "photo") { if (images.art) drawPhoto(c, e, images.art, b); return; }
  if (e.type === "text") {
    const fit = fitText(elementText(m, e), e, canvasMeasure), step = (fit.size / 72) * LINE;
    c.fillStyle = color;
    fit.lines.forEach((l, i) => line(c, l, e.align === "center" ? e.x + e.w / 2 : e.x, e.y + step * i + (fit.size / 72) * 0.82 + (e.align === "center" ? Math.max(0, (e.h - step * fit.lines.length) / 2) : 0), fit.size, e, e.align ?? "left"));
    return;
  }
  if (e.type === "points") {
    const fit = fitPoints(m.copy.points, e, canvasMeasure), em = fit.size / 72, row = Math.min(e.h / Math.max(1, fit.lines.length), em * 1.9);
    fit.lines.forEach((l, i) => {
      const y = e.y + row * i + row / 2;
      c.strokeStyle = e.color === "ink" ? toneColor("ink", m.brand) : toneColor("accent", m.brand); c.lineWidth = em * 0.2; c.beginPath(); c.moveTo(e.x + em * 0.1, y); c.lineTo(e.x + em * 0.4, y + em * 0.32); c.lineTo(e.x + em * 1, y - em * 0.42); c.stroke();
      c.fillStyle = color; line(c, l, e.x + em * 1.45, y + em * 0.34, fit.size, e);
    });
    return;
  }
  if (e.type === "logo") {
    if (images.logo) {
      const k = Math.min(e.w / images.logo.naturalWidth, e.h / images.logo.naturalHeight), w = images.logo.naturalWidth * k, h = images.logo.naturalHeight * k;
      c.drawImage(images.logo, e.x, e.y + (e.h - h) / 2, w, h); return;
    }
    // No logo uploaded: set the company name under a plain roof line. This is a stand-in, not an invented logo.
    const roof = e.h * 0.42, rw = Math.min(e.w * 0.62, roof * 3.2);
    c.strokeStyle = toneColor("accent", m.brand); c.lineWidth = e.h * 0.07; c.lineJoin = "miter"; c.beginPath();
    c.moveTo(e.x, e.y + roof); c.lineTo(e.x + rw * 0.45, e.y + e.h * 0.06); c.lineTo(e.x + rw * 0.66, e.y + roof * 0.62); c.lineTo(e.x + rw * 0.76, e.y + roof * 0.4); c.lineTo(e.x + rw, e.y + roof); c.stroke();
    const fit = fitText((m.brand.company || "Your company").toUpperCase(), { ...e, y: 0, h: e.h - roof - e.h * 0.1, size: e.h * 0.4 * 72, weight: 900 }, canvasMeasure, 0.3);
    c.fillStyle = color; fit.lines.forEach((l, i) => line(c, l, e.x, e.y + roof + e.h * 0.1 + (fit.size / 72) * (0.85 + i * LINE), fit.size, { weight: 900 }, "left", e.w)); return;
  }
  if (e.type === "qr") {
    const q = qrMatrix(DEMO_QR_TARGET), u = e.w / q.total;
    c.fillStyle = PAPER; c.fillRect(e.x, e.y, e.w, e.h); c.fillStyle = INK;
    for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.dark(x, y)) c.fillRect(e.x + (x + QR_MARGIN) * u, e.y + (y + QR_MARGIN) * u, u * 1.02, u * 1.02);
    line(c, "TEST — NOT PRODUCTION", e.x + e.w / 2, e.y + e.h - e.w * 0.055, e.w * 0.068 * 72, { weight: 700 }, "center", e.w * 0.94); return;
  }
  c.strokeStyle = "#8a8a8a"; c.lineWidth = 0.012; c.setLineDash([0.07, 0.05]); c.strokeRect(e.x, e.y, e.w, e.h); c.setLineDash([]);
  c.fillStyle = "#5c5c5c"; const cx = e.x + e.w / 2;
  line(c, "MAILING PANEL RESERVED", cx, e.y + e.h * 0.47, 10, { weight: 700 }, "center");
  line(c, "Address, postage and barcode are added", cx, e.y + e.h * 0.54, 7.5, { weight: 500 }, "center");
  line(c, "by a print provider in a later phase.", cx, e.y + e.h * 0.58, 7.5, { weight: 500 }, "center");
}

/** Draws one side. `ppi` is pixels per base inch; with `bleed` the sheet includes the ⅛ in bleed on every edge. */
export function drawSide(canvas: HTMLCanvasElement, m: Mailer, side: Side, images: ProofImages, ppi: number, opts: { bleed?: boolean; watermark?: boolean } = {}) {
  const b = BLEED_IN / SIZES[m.size].scale, pad = opts.bleed ? b : 0;
  canvas.width = Math.round((BASE.w + pad * 2) * ppi); canvas.height = Math.round((BASE.h + pad * 2) * ppi);
  const c = canvas.getContext("2d"); if (!c) throw new Error("Canvas unavailable");
  c.fillStyle = PAPER; c.fillRect(0, 0, canvas.width, canvas.height);
  c.setTransform(ppi, 0, 0, ppi, pad * ppi, pad * ppi);
  const els = m.elements.filter((e) => e.side === side);
  for (const e of els) { c.save(); drawElement(c, m, e, images, b); c.restore(); }
  if (opts.watermark) {
    // Even-odd clip leaves the QR code untouched so the test code still scans on the proof.
    c.save(); c.beginPath(); c.rect(-1, -1, BASE.w + 2, BASE.h + 2); for (const e of els) if (e.type === "qr") c.rect(e.x, e.y, e.w, e.h); c.clip("evenodd");
    c.translate(BASE.w / 2, BASE.h / 2); c.rotate(-0.42); c.globalAlpha = 0.34; c.lineWidth = 0.02;
    for (const dy of [-1.1, 0.12, 1.34]) { c.fillStyle = PAPER; line(c, "SAMPLE — NOT FOR PRINT", 0, dy, 27, { weight: 900 }, "center"); c.fillStyle = "#444444"; line(c, "SAMPLE — NOT FOR PRINT", 0.015, dy + 0.015, 27, { weight: 900 }, "center"); }
    c.restore();
  }
}

/** Two-page proof: true trim size, ⅛ in bleed, crop marks and a plain statement of what the file is. */
export async function proofPdf(m: Mailer, images: ProofImages): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const s = SIZES[m.size], slug = 0.5, W = s.w + slug * 2, H = s.h + slug * 2;
  const pdf = new jsPDF({ unit: "in", format: [W, H], orientation: "landscape", compress: true });
  (["front", "back"] as const).forEach((side, i) => {
    if (i) pdf.addPage([W, H], "landscape");
    const canvas = document.createElement("canvas");
    drawSide(canvas, m, side, images, 300 * s.scale, { bleed: true, watermark: true });
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", slug - BLEED_IN, slug - BLEED_IN, s.w + BLEED_IN * 2, s.h + BLEED_IN * 2);
    pdf.setLineWidth(0.005); pdf.setDrawColor(0);
    const near = slug - BLEED_IN - 0.05, x2 = W - slug, y2 = H - slug;
    for (const x of [slug, x2]) { pdf.line(x, 0.1, x, near); pdf.line(x, H - near, x, H - 0.1); }
    for (const y of [slug, y2]) { pdf.line(0.1, y, near, y); pdf.line(W - near, y, W - 0.1, y); }
    pdf.setFontSize(6.5); pdf.setTextColor(0);
    pdf.text(`SAMPLE PROOF, TEST NOT PRODUCTION  |  ${side.toUpperCase()}  |  Trim ${s.w} x ${s.h} in + 0.125 in bleed  |  RGB images at 300 ppi, not a press-ready CMYK file`, W / 2, H - 0.18, { align: "center" });
    const page = pdf.getCurrentPageInfo().pageContext as unknown as Record<string, unknown>, box = (inset: number) => ({ bottomLeftX: inset * 72, bottomLeftY: inset * 72, topRightX: (W - inset) * 72, topRightY: (H - inset) * 72 });
    page["trimBox"] = box(slug); page["bleedBox"] = box(slug - BLEED_IN);
  });
  pdf.setProperties({ title: "Proactive Outreach sample proof", subject: "Sample proof. Not for production." });
  return pdf.output("blob");
}

/** Re-encodes an upload in the browser: checks it is a real picture, caps its size for on-device saving and drops hidden photo data such as location. */
export async function prepareImage(file: Blob, maxPx: number, type: "image/jpeg" | "image/png"): Promise<{ url: string; px: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url), k = Math.min(1, maxPx / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas"); canvas.width = Math.round(img.naturalWidth * k); canvas.height = Math.round(img.naturalHeight * k);
    const c = canvas.getContext("2d"); if (!c || !canvas.width || !canvas.height) throw new Error("Image could not be rendered");
    if (type === "image/jpeg") { c.fillStyle = PAPER; c.fillRect(0, 0, canvas.width, canvas.height); }
    c.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { url: canvas.toDataURL(type, 0.86), px: Math.max(canvas.width, canvas.height) };
  } finally { URL.revokeObjectURL(url); }
}

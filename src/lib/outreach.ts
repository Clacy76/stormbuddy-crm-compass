import { z } from "zod";
import { contentWarnings } from "./stormy-marketing";

/**
 * Proactive Outreach, Phase 1: territory + postcard proof, saved on this device only.
 * Nothing here mails, orders, charges, tracks a scan or counts addresses.
 * Layouts are drawn on a 6 × 4 in base sheet; 6 × 9 has the same ratio and scales by 1.5.
 */
export const BASE = { w: 6, h: 4 } as const;
export const BLEED_IN = 0.125;
export const SAFE_IN = 0.125;
export const QR_MIN_IN = 0.8;
export const QR_RATIO = 1.12;
/** `.invalid` is reserved and can never resolve: the code scans, but opens nothing and collects nothing. */
export const DEMO_QR_TARGET = "https://demo.invalid/stormbuddy-outreach-proof";
export const SIZES = { "4x6": { label: "4 × 6 in", scale: 1, w: 6, h: 4 }, "6x9": { label: "6 × 9 in", scale: 1.5, w: 9, h: 6 } } as const;
export type SizeId = keyof typeof SIZES;

export type Side = "front" | "back";
export type Tone = "ink" | "white" | "paper" | "primary" | "accent" | "onPrimary" | "onAccent";
const FIELDS = ["eyebrow", "headline", "cta", "body", "backHeadline", "phone", "fine"] as const;
export type CopyField = (typeof FIELDS)[number];
const tone = z.enum(["ink", "white", "paper", "primary", "accent", "onPrimary", "onAccent"]);
const num = z.number().finite().min(-1).max(20);
const image = z.string().max(6_000_000).regex(/^data:image\/(png|jpeg);base64,/).nullable();
const hex = z.string().regex(/^#[0-9a-f]{6}$/i);

export const elementSchema = z.object({
  id: z.string().max(60), side: z.enum(["front", "back"]), type: z.enum(["shape", "photo", "text", "points", "logo", "qr", "mailing"]),
  x: num, y: num, w: num, h: num,
  fill: tone.optional(), edge: z.enum(["rect", "rough", "brush", "slant", "slantLeft"]).optional(), focus: z.number().min(0).max(1).optional(),
  field: z.enum(FIELDS).optional(), text: z.string().max(400).optional(), size: z.number().min(5).max(90).optional(), color: tone.optional(),
  italic: z.boolean().optional(), weight: z.union([z.literal(500), z.literal(700), z.literal(900)]).optional(), align: z.enum(["left", "center"]).optional(),
});
export type El = z.infer<typeof elementSchema>;

const copySchema = z.object({ eyebrow: z.string().max(60), headline: z.string().max(120), cta: z.string().max(60), body: z.string().max(400), backHeadline: z.string().max(100), points: z.string().max(200), fine: z.string().max(160) });
export type Copy = z.infer<typeof copySchema>;
export const TEMPLATE_IDS = ["inspection", "maintenance", "neighborhood", "commercial", "referral", "seasonal", "blank"] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];
export const SAMPLE_ART = ["inspection", "neighborhood", "commercial"] as const;
export type SampleArt = (typeof SAMPLE_ART)[number];

export const mailerSchema = z.object({
  template: z.enum(TEMPLATE_IDS), size: z.enum(["4x6", "6x9"]), copy: copySchema, /** Wording as last filled in for the person, so only their own edits survive a layout change. */ base: copySchema,
  brand: z.object({ company: z.string().max(80), phone: z.string().max(30), primary: hex, accent: hex, logo: image }),
  art: image, artPx: z.number().int().min(0).max(20000), elements: z.array(elementSchema).max(60),
});
export type Mailer = z.infer<typeof mailerSchema>;

const shape = (id: string, side: Side, fill: Tone, x: number, y: number, w: number, h: number, edge: NonNullable<El["edge"]> = "rect"): El => ({ id, side, type: "shape", fill, edge, x, y, w, h });
const photo = (x: number, y: number, w: number, h: number, focus = 0.5): El => ({ id: "photo", side: "front", type: "photo", x, y, w, h, focus });
const text = (field: CopyField, side: Side, color: Tone, size: number, x: number, y: number, w: number, h: number, extra: Partial<El> = {}): El => ({ id: field, side, type: "text", field, color, size, x, y, w, h, weight: 900, ...extra });
const points = (color: Tone, size: number, x: number, y: number, w: number, h: number): El => ({ id: "points", side: "front", type: "points", color, size, x, y, w, h, weight: 700 });
const logo = (side: Side, color: Tone, x: number, y: number, w: number, h: number): El => ({ id: `logo-${side}`, side, type: "logo", color, x, y, w, h });
const qr = (x: number, y: number, w = 0.84): El => ({ id: "qr", side: "front", type: "qr", x, y, w, h: +(w * QR_RATIO).toFixed(3) });

/** Every back keeps the right side clear: the print provider supplies address, postage and barcode later. */
const back = (fill: "primary" | "accent", edge: NonNullable<El["edge"]>): El[] => [
  shape("back-paper", "back", "white", 0, 0, 6, 4),
  shape("back-band", "back", fill, 0, 0, 3.2, 1.12, edge),
  text("backHeadline", "back", fill === "primary" ? "onPrimary" : "onAccent", 18, 0.25, 0.2, 2.6, 0.72),
  text("body", "back", "ink", 10, 0.25, 1.25, 2.75, 1.05, { weight: 500 }),
  shape("back-rule", "back", "accent", 0.25, 2.4, 0.7, 0.06),
  text("phone", "back", "ink", 20, 0.25, 2.5, 2.75, 0.4),
  logo("back", "ink", 0.25, 2.98, 1.6, 0.52),
  text("fine", "back", "ink", 6, 0.25, 3.58, 2.75, 0.24, { weight: 500 }),
  { id: "mailing", side: "back", type: "mailing", x: 3.3, y: 0.2, w: 2.55, h: 3.6 },
];

export interface Template { id: TemplateId; name: string; use: string; art: SampleArt; copy: Copy; elements: El[] }
const FINE = "Sample wording. Confirm services, licensing and offer details before printing.";
export const TEMPLATES: readonly Template[] = [
  { id: "inspection", name: "Storm inspection", use: "Offer a look at the roof after rough weather, with no damage claim.", art: "inspection",
    copy: { eyebrow: "Roof inspections", headline: "Your roof deserves a closer look.", cta: "Schedule a roof inspection", points: "Roof inspections\nStorm damage checks\nRepair or replacement", backHeadline: "Know what's going on up there.", body: "From the ground, most roof problems are hard to see. We'll walk your roof, take photos, and show you exactly what we find. If it looks good, we'll tell you that too.", fine: FINE },
    elements: [photo(0, 0, 3.95, 2.95, 0.35), shape("paper", "front", "paper", 3.2, 0, 2.8, 2.95, "rough"), text("headline", "front", "ink", 28, 3.62, 0.22, 2.2, 1.55, { italic: true }), shape("swash", "front", "accent", 3.55, 1.95, 2.2, 0.72, "brush"), text("cta", "front", "onAccent", 14, 3.72, 2.06, 1.86, 0.5, { italic: true, align: "center" }), shape("band", "front", "primary", 0, 2.88, 6, 1.12), logo("front", "onPrimary", 0.25, 3.04, 1.65, 0.75), points("onPrimary", 10, 2.3, 3.04, 2.3, 0.75), qr(4.95, 2.91), ...back("primary", "rect")] },
  { id: "maintenance", name: "Roof maintenance", use: "Seasonless tune-up offer for homes with ageing roofs.", art: "inspection",
    copy: { eyebrow: "Roof maintenance", headline: "Small fixes now. Fewer surprises later.", cta: "Book a roof tune-up", points: "Seals and flashing\nLoose shingles\nGutters and vents", backHeadline: "A little care goes a long way.", body: "Sealant dries out, fasteners back off and flashing lifts long before a leak shows up inside. A maintenance visit finds the small stuff while it is still small.", fine: FINE },
    elements: [photo(2.5, 0, 3.5, 4, 0.3), shape("stripe", "front", "accent", 0, 0, 3.72, 4, "slant"), shape("panel", "front", "primary", 0, 0, 3.55, 4, "slant"), text("eyebrow", "front", "accent", 9, 0.3, 0.28, 2.4, 0.22), text("headline", "front", "onPrimary", 27, 0.3, 0.55, 2.7, 1.6), shape("cta-bar", "front", "accent", 0.3, 2.3, 2.35, 0.46), text("cta", "front", "onAccent", 13, 0.4, 2.38, 2.15, 0.3, { align: "center" }), logo("front", "onPrimary", 0.3, 3.05, 1.7, 0.7), qr(4.95, 2.91), ...back("accent", "rect")] },
  { id: "neighborhood", name: "Neighborhood introduction", use: "A friendly first hello before your crew starts working nearby.", art: "neighborhood",
    copy: { eyebrow: "Hello, neighbor", headline: "Meet the roofers down the road.", cta: "Say hello", points: "Local crew\nClear estimates\nClean job sites", backHeadline: "Good to meet you.", body: "We're a roofing company working in your area. Keep this card on the fridge. When you need a repair, a second opinion or a full replacement, you'll have a name and number ready.", fine: FINE },
    elements: [shape("paper", "front", "paper", 0, 0, 6, 4), photo(0, 0, 6, 2.2, 0.5), shape("rule", "front", "accent", 0, 2.18, 6, 0.09), shape("tag", "front", "primary", 0.25, 1.84, 2.1, 0.46, "brush"), text("eyebrow", "front", "onPrimary", 13, 0.4, 1.94, 1.8, 0.27, { align: "center" }), text("headline", "front", "ink", 27, 0.3, 2.46, 4.35, 0.82), points("ink", 9, 0.3, 3.32, 1.55, 0.52), logo("front", "ink", 2.45, 3.32, 1.9, 0.52), qr(4.95, 2.91), ...back("primary", "slant")] },
  { id: "commercial", name: "Commercial roof inspection", use: "For property managers and building owners with flat roofs.", art: "commercial",
    copy: { eyebrow: "Commercial roofing", headline: "Know your roof before budget season.", cta: "Request a roof survey", points: "Membrane and seams\nDrains and penetrations\nPhoto condition report", backHeadline: "A clear picture of every section.", body: "We survey low-slope and flat roofs, photograph the condition of each section, and give you a written summary you can plan around: what can wait, what can be repaired and what needs a budget line.", fine: FINE },
    elements: [shape("ground", "front", "primary", 0, 0, 6, 4), photo(3.1, 0, 2.9, 4, 0.72), shape("bar", "front", "accent", 3.02, 0, 0.1, 4), text("eyebrow", "front", "accent", 9, 0.3, 0.3, 2.5, 0.22), text("headline", "front", "onPrimary", 23, 0.3, 0.56, 2.55, 1.28), points("onPrimary", 9.5, 0.3, 1.98, 2.55, 0.8), shape("cta-bar", "front", "accent", 0.3, 3.18, 1.55, 0.58), text("cta", "front", "onAccent", 11, 0.38, 3.25, 1.39, 0.44, { align: "center" }), qr(1.98, 2.91), shape("plate", "front", "white", 3.6, 3.05, 2.4, 0.95, "slantLeft"), logo("front", "ink", 4.25, 3.2, 1.55, 0.6), ...back("primary", "rect")] },
  { id: "referral", name: "Referral partner", use: "For realtors, insurance agents, inspectors and trades you work with.", art: "neighborhood",
    copy: { eyebrow: "Referral partners", headline: "You know the homeowner. We know roofs.", cta: "Let's work together", points: "Fast replies\nPhoto reports\nStraight answers", backHeadline: "Send your clients to a roofer who calls back.", body: "Realtors, agents, inspectors and trades: when a client has a roof question, pass it to us. We answer quickly, document what we see and keep you in the loop.", fine: FINE },
    elements: [shape("ground", "front", "accent", 0, 0, 6, 4), shape("panel", "front", "primary", 3.75, 0, 2.25, 4, "slantLeft"), text("eyebrow", "front", "onAccent", 10, 0.3, 0.3, 3, 0.24), text("headline", "front", "onAccent", 33, 0.3, 0.6, 3.35, 2.2), shape("cta-bar", "front", "primary", 0.3, 3.2, 2.5, 0.5), text("cta", "front", "onPrimary", 14, 0.4, 3.29, 2.3, 0.32, { align: "center" }), logo("front", "onPrimary", 4.5, 0.35, 1.3, 0.75), points("onPrimary", 9.5, 4.45, 1.4, 1.4, 1.05), qr(4.95, 2.91), ...back("accent", "slant")] },
  { id: "seasonal", name: "Seasonal checkup", use: "A quick checklist card before the weather turns.", art: "neighborhood",
    copy: { eyebrow: "Seasonal checkup", headline: "Before the season turns, check the roof.", cta: "Get on the schedule", points: "Shingles and ridge caps\nFlashing and vents\nGutters and downspouts\nAttic signs of moisture", backHeadline: "Four checks. One visit.", body: "Season changes are a natural time to look over your roof. We'll work through the checklist on the front, share photos and leave you with a simple list of anything worth fixing.", fine: FINE },
    elements: [shape("paper", "front", "paper", 0, 0, 6, 4), photo(0, 0, 2.5, 3.1, 0.7), shape("plate", "front", "primary", 0, 3.02, 2.5, 0.98), logo("front", "onPrimary", 0.3, 3.15, 1.9, 0.65), shape("edge", "front", "accent", 2.5, 0, 0.09, 4), text("headline", "front", "ink", 25, 2.85, 0.28, 2.9, 1.12), points("ink", 11.5, 2.85, 1.52, 2.9, 1.2), shape("swash", "front", "accent", 2.8, 3.1, 1.98, 0.6, "brush"), text("cta", "front", "onAccent", 13, 2.93, 3.2, 1.72, 0.4, { italic: true, align: "center" }), qr(4.95, 2.91), ...back("accent", "rect")] },
];
export const BLANK: Template = { id: "blank", name: "Design your own", use: "Start from a clean card.", art: "inspection",
  copy: { eyebrow: "", headline: "Your headline here", cta: "Your call to action", points: "", backHeadline: "Your message here", body: "Tell people who you are, where you work and how you can help.", fine: FINE },
  elements: [shape("paper", "front", "paper", 0, 0, 6, 4), shape("band", "front", "primary", 0, 3, 6, 1), text("headline", "front", "ink", 34, 0.3, 0.4, 5.2, 1.3), text("cta", "front", "ink", 16, 0.3, 1.9, 4, 0.4), logo("front", "onPrimary", 0.3, 3.14, 1.8, 0.7), qr(4.95, 2.91), ...back("primary", "rect")] };
export const templateFor = (id: TemplateId): Template => TEMPLATES.find((t) => t.id === id) ?? BLANK;

export const DEFAULT_COLORS = { primary: "#172c47", accent: "#ff783d" } as const;
export function newMailer(company: string, brand: Partial<Mailer["brand"]> = {}): Mailer {
  const t = templateFor("inspection");
  return { template: t.id, size: "6x9", copy: { ...t.copy }, base: { ...t.copy }, brand: { company, phone: "", ...DEFAULT_COLORS, logo: null, ...brand }, art: null, artPx: 0, elements: t.elements.map((e) => ({ ...e })) };
}
/** Switching layouts keeps the brand, artwork and any wording the person already changed. */
export function applyTemplate(m: Mailer, id: TemplateId): Mailer {
  const to = templateFor(id);
  const copy = { ...to.copy };
  for (const key of Object.keys(copy) as (keyof Copy)[]) if (m.copy[key] !== m.base[key]) copy[key] = m.copy[key];
  return { ...m, template: id, copy, base: { ...to.copy }, elements: to.elements.map((e) => ({ ...e })) };
}
export const elementText = (m: Mailer, e: El): string => e.type === "points" ? m.copy.points : e.field === "phone" ? m.brand.phone || "Your phone number" : e.field ? m.copy[e.field] : e.text ?? "";
export const elementName = (e: El): string => ({ shape: "Color block", photo: "Photo", points: "Service list", logo: "Logo", qr: "Demo QR code", mailing: "Mailing panel", text: ({ eyebrow: "Small heading", headline: "Headline", cta: "Call to action", body: "Message", backHeadline: "Back headline", phone: "Phone", fine: "Fine print" } as const)[e.field ?? "body"] })[e.type] + (e.type === "text" && !e.field ? " box" : "");

export function readableOn(color: string): string {
  const c = [1, 3, 5].map((i) => { const v = parseInt(color.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const l = 0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0);
  return l > 0.19 ? "#141414" : "#ffffff";
}
export function toneColor(t: Tone, b: Mailer["brand"]): string {
  return { ink: "#161616", white: "#ffffff", paper: "#f0f4f9", primary: b.primary, accent: b.accent, onPrimary: readableOn(b.primary), onAccent: readableOn(b.accent) }[t];
}

/** Width in base inches of one line at a point size. The browser supplies real font metrics; tests supply a stand-in. */
export type Measure = (line: string, size: number, e: Pick<El, "weight" | "italic">) => number;
export const LINE = 1.08;
export function fitText(value: string, e: El, measure: Measure, minScale = 0.62): { lines: string[]; size: number; overflow: boolean } {
  const start = e.size ?? 12;
  let last = { lines: [] as string[], size: start, overflow: true };
  for (let k = 1; k >= minScale - 0.001; k -= 0.04) {
    const size = start * k, lines: string[] = [];
    let wide = false;
    for (const paragraph of value.split("\n")) {
      let line = "";
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (line && measure(next, size, e) > e.w) { lines.push(line); line = word; } else line = next;
        if (measure(line, size, e) > e.w) wide = true;
      }
      lines.push(line);
    }
    last = { lines, size, overflow: wide || (lines.length * size * LINE) / 72 > e.h };
    if (!last.overflow) return last;
  }
  return last;
}
export const pointLines = (value: string) => value.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 6);
export function fitPoints(value: string, e: El, measure: Measure): { lines: string[]; size: number; overflow: boolean } {
  const lines = pointLines(value), start = e.size ?? 10;
  for (let size = start; size >= start * 0.62; size -= start * 0.04)
    if (lines.length * (size / 72) * 1.3 <= e.h && lines.every((l) => measure(l, size, e) <= e.w - (size / 72) * 1.5)) return { lines, size, overflow: false };
  return { lines, size: start * 0.62, overflow: true };
}

export interface Issue { level: "block" | "warn"; message: string; side?: Side }
const hits = (a: El, b: El) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export function validateMailer(m: Mailer, measure: Measure): Issue[] {
  const scale = SIZES[m.size].scale, safe = SAFE_IN / scale, out: Issue[] = [];
  m.elements.forEach((e, i) => {
    const name = elementName(e), at = `${name} (${e.side})`;
    const block = (message: string) => out.push({ level: "block", message, side: e.side });
    if (e.type === "text" || e.type === "points") {
      const value = elementText(m, e);
      if (!value.trim()) return;
      const fit = e.type === "points" ? fitPoints(value, e, measure) : fitText(value, e, measure);
      if (fit.overflow) block(`${at} does not fit its box. Shorten it or make the box larger.`);
      else if (fit.size * scale < 5.5) out.push({ level: "warn", message: `${at} prints very small (${(fit.size * scale).toFixed(1)} pt).`, side: e.side });
    }
    if (["text", "points", "logo", "qr"].includes(e.type)) {
      if (e.x < safe - 0.001 || e.y < safe - 0.001 || e.x + e.w > BASE.w - safe + 0.001 || e.y + e.h > BASE.h - safe + 0.001) block(`${at} is inside the ⅛ in trim safety margin.`);
      if (m.elements.some((o) => o.type === "mailing" && o.side === e.side && hits(o, e))) block(`${at} covers the reserved mailing panel.`);
    }
    if (e.type === "qr") {
      if (e.w * scale < QR_MIN_IN) block(`The QR code prints at ${(e.w * scale).toFixed(2)} in. Keep it at least ${QR_MIN_IN} in wide.`);
      if (m.elements.slice(i + 1).some((o) => o.side === e.side && hits(o, e))) block("Something is covering the QR code.");
    }
    if (e.type === "photo" && m.art && m.artPx / (Math.max(e.w, e.h) * scale) < 150) out.push({ level: "warn", message: "Your artwork may print soft at this size. Use a larger image or the 4 × 6 card.", side: e.side });
  });
  if (!m.copy.headline.trim()) out.push({ level: "block", message: "Add a headline." });
  if (!m.brand.phone.trim()) out.push({ level: "warn", message: "Add your company phone number." });
  if (!m.art && m.elements.some((e) => e.type === "photo")) out.push({ level: "warn", message: "The photo is sample artwork. Replace it with your own before any real print." });
  const wording = [m.copy.headline, m.copy.cta, m.copy.body, m.copy.backHeadline, ...m.elements.map((e) => e.text ?? "")].join("\n");
  for (const message of contentWarnings(wording, "")) out.push({ level: "warn", message });
  return out;
}

/** Drag / resize, adapted from the DealerIQ design studio: snap to a grid, stay on the sheet, keep the QR square. */
const snap = (n: number) => Math.round(n * 20) / 20;
const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(lo, n), Math.max(lo, hi));
export function dragElement(o: El, mode: "move" | "resize", dx: number, dy: number): El {
  if (o.type === "mailing") return o;
  if (mode === "move") return { ...o, x: clamp(o.x + snap(dx), 0, BASE.w - o.w), y: clamp(o.y + snap(dy), 0, BASE.h - o.h) };
  if (o.type === "qr") { const w = clamp(o.w + snap(Math.max(dx, dy)), 0.4, Math.min(BASE.w - o.x, (BASE.h - o.y) / QR_RATIO)); return { ...o, w, h: +(w * QR_RATIO).toFixed(3) }; }
  return { ...o, w: clamp(o.w + snap(dx), 0.1, BASE.w - o.x), h: clamp(o.h + snap(dy), 0.05, BASE.h - o.y) };
}

export const RATES = { printCents: 75, softwareCents: 10 } as const;
export function estimateCost(input: string): { ok: true; quantity: number; totalCents: number } | { ok: false; error: string } {
  const value = input.trim();
  if (!/^\d+$/.test(value)) return { ok: false, error: "Enter a whole number of postcards." };
  const quantity = Number(value);
  if (quantity < 1) return { ok: false, error: "Enter at least 1 postcard." };
  if (quantity > 250_000) return { ok: false, error: "Enter 250,000 postcards or fewer." };
  return { ok: true, quantity, totalCents: quantity * (RATES.printCents + RATES.softwareCents) };
}
export const dollars = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents % 100 ? 2 : 0 });

export const territorySchema = z.object({ place: z.string().min(1).max(160), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), miles: z.number().min(0.25).max(25), source: z.enum(["search", "map", "knock", "saved"]) });
export type Territory = z.infer<typeof territorySchema>;
export type AreaFrom = "knock" | "saved" | "search";
export interface OutreachSearch { view?: "review"; lat?: number; lng?: number; place?: string; from?: AreaFrom }
export function parseOutreachSearch(s: Record<string, unknown>): OutreachSearch {
  const out: OutreachSearch = {};
  const lat = Number(s["lat"]), lng = Number(s["lng"]);
  if (s["view"] === "review") out.view = "review";
  if (s["lat"] != null && s["lng"] != null && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
    out.lat = lat; out.lng = lng;
    if (typeof s["place"] === "string" && s["place"].trim()) out.place = s["place"].trim().slice(0, 160);
    if (s["from"] === "knock" || s["from"] === "saved" || s["from"] === "search") out.from = s["from"];
  }
  return out;
}
export const territoryFromSearch = (s: OutreachSearch): Territory | null => s.lat == null || s.lng == null ? null : { place: s.place ?? `${s.lat.toFixed(3)}, ${s.lng.toFixed(3)}`, lat: s.lat, lng: s.lng, miles: 1, source: s.from ?? "search" };
export const outreachLink = (z: { place: string; lat: number; lng: number }, from: AreaFrom): OutreachSearch => ({ lat: z.lat, lng: z.lng, place: z.place, from });
/** "123 Main St, Coppell, TX 75019" -> "Coppell". A street address is never put on a card. */
export function areaName(place: string): string {
  const parts = place.split(",").map((p) => p.trim()).filter(Boolean);
  const area = parts.length >= 3 ? parts[parts.length - 2] : parts[0];
  return area && !/\d/.test(area) ? area : "";
}

const RULES: { id: TemplateId; words: RegExp }[] = [
  { id: "commercial", words: /commercial|flat roof|property manager|building|warehouse|office/i },
  { id: "referral", words: /referr|partner|realtor|agent|adjuster/i },
  { id: "seasonal", words: /season|spring|summer|fall|autumn|winter|checkup|check-up|checklist/i },
  { id: "maintenance", words: /mainten|tune|upkeep|gutter|repair/i },
  { id: "neighborhood", words: /introduc|hello|welcome|meet|new to/i },
  { id: "inspection", words: /inspect|storm|hail|wind/i },
];
/** Rule-based starter wording. No AI model or paid service is called, and it never states that a storm or damage happened. */
export function suggestCopy(prompt: string, place: string | null): { template: TemplateId; copy: Copy; matched: boolean } {
  const rule = RULES.find((r) => r.words.test(prompt));
  const template = rule?.id ?? "inspection", copy = { ...templateFor(template).copy }, area = place ? areaName(place) : "";
  if (area) {
    copy.eyebrow = `Serving ${area}`.slice(0, 60);
    copy.body = `${{ commercial: `Managing a building in ${area}?`, referral: `Working with clients in ${area}?` }[template as "commercial" | "referral"] ?? `Own a home in ${area}?`} ${copy.body}`.slice(0, 400);
  }
  return { template, copy, matched: !!rule };
}

export const draftSchema = z.object({
  id: z.string().max(60), name: z.string().min(1).max(120), status: z.enum(["working", "needs_review"]), updatedAt: z.string().max(40),
  territory: territorySchema.nullable(), quantity: z.string().max(12), allEligible: z.boolean().optional(), checks: z.array(z.string().max(20)).max(5), mailer: mailerSchema,
});
export type OutreachDraft = z.infer<typeof draftSchema>;
export interface OutreachStore { working: OutreachDraft | null; drafts: OutreachDraft[] }
export const MAX_DRAFTS = 5;
export const storeKey = (companyId: string, userId: string) => `sb-outreach-v1:${companyId}:${userId}`;
/** Drafts belong to one person in one company. The owner ids are stored inside too, so a copied or renamed key is refused. */
export function readStore(storage: Pick<Storage, "getItem">, companyId: string, userId: string): OutreachStore {
  const empty: OutreachStore = { working: null, drafts: [] };
  try {
    const raw = JSON.parse(storage.getItem(storeKey(companyId, userId)) ?? "null");
    if (!raw || raw.companyId !== companyId || raw.userId !== userId) return empty;
    const working = draftSchema.safeParse(raw.working);
    const drafts = (Array.isArray(raw.drafts) ? raw.drafts : []).flatMap((d: unknown) => { const p = draftSchema.safeParse(d); return p.success ? [p.data] : []; });
    return { working: working.success ? working.data : null, drafts };
  } catch { return empty; }
}
export function writeStore(storage: Pick<Storage, "setItem">, companyId: string, userId: string, store: OutreachStore): boolean {
  try { storage.setItem(storeKey(companyId, userId), JSON.stringify({ companyId, userId, ...store })); return true; } catch { return false; }
}

export const ART_MAX_BYTES = 10 * 1024 * 1024;
export function artworkFileError(file: { type: string; size: number }): string | null {
  if (file.type !== "image/png" && file.type !== "image/jpeg") return "Choose a PNG or JPEG image.";
  if (file.size <= 0) return "That image file is empty.";
  if (file.size > ART_MAX_BYTES) return "Artwork must be 10 MB or smaller.";
  return null;
}

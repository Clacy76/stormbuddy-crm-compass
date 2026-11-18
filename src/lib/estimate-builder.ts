// Guided draft-estimate types, contextual completeness, money math and explicit proposal handoff.
import { round2, toPlainText, totals as proposalTotals, type LineItem, type ProposalDetails } from "@/lib/proposal-builder";

export type EstimateStarterId = "roof_replacement" | "roof_repair" | "siding_replacement" | "custom";
export type MeasurementKind = "roof" | "siding" | "wall" | "roof_lines" | "plan";
export type EstimateStepId = "scope" | "measurements" | "work" | "materials" | "labor" | "pricing" | "review";
export type CostKind = "tearOff" | "disposal" | "access" | "permits" | "other";

export interface EstimateLineItem { desc: string; qty: number; unit: string; materialPrice: number; laborPrice: number }
export interface MeasurementReference { id: string; kind: MeasurementKind; label: string; createdAt: string; quantity?: number; unit?: string }
export interface CostDecision { status: "unset" | "included" | "na"; note: string }

export interface EstimateDetails {
  title: string;
  notes: string;
  items: EstimateLineItem[];
  wastePct: number;
  markupPct: number;
  discount: number;
  taxPct: number;
  measurementRefs: MeasurementReference[];
  currentStep: number;
  scope: { trade: string; projectType: "retail" | "insurance" | "other"; workScope: string; claimNo: string; insuranceNote: string };
  measurement: { mode: "unset" | "saved" | "manual" | "na"; confirmed: boolean; source: string; measuredAt: string; naReason: string };
  photos: { mode: "optional" | "attached" | "unavailable"; ids: string[]; note: string };
  materials: { mode: "items" | "na"; naReason: string };
  labor: { mode: "items" | "na"; naReason: string };
  costs: Record<CostKind, CostDecision>;
  tax: { mode: "unset" | "applicable" | "na"; note: string };
  zeroTotalReason: string;
  assumptions: string;
  planSource?: { planId: string; revision: number; title: string; savedAt: string; areaSqft: number; proposedWallFt: number; doors: number; windows: number; garageOpenings: number };
}

export interface EstimateStepStatus { id: EstimateStepId; label: string; missing: string[] }

export const ESTIMATE_STARTERS: { id: EstimateStarterId; name: string }[] = [
  { id: "roof_replacement", name: "Roof replacement" }, { id: "roof_repair", name: "Roof repair" },
  { id: "siding_replacement", name: "Siding replacement" }, { id: "custom", name: "Custom exterior estimate" },
];
export const COST_LABELS: Record<CostKind, string> = { tearOff: "Tear-off", disposal: "Disposal / haul-off", access: "Property access / safety", permits: "Permits", other: "Other applicable costs" };
const COST_KINDS: CostKind[] = ["tearOff", "disposal", "access", "permits", "other"];
const amount = (value: number) => Math.max(Number.isFinite(Number(value)) ? Number(value) : 0, 0);
const quantity = (value: number | null | undefined) => value != null && Number.isFinite(Number(value)) && Number(value) > 0 ? round2(Number(value)) : 0;
const line = (desc: string, qty: number, unit: string): EstimateLineItem => ({ desc, qty, unit, materialPrice: 0, laborPrice: 0 });
const text = (value: unknown) => typeof value === "string" ? value : "";
const blankCosts = (): Record<CostKind, CostDecision> => ({ tearOff: { status: "unset", note: "" }, disposal: { status: "unset", note: "" }, access: { status: "unset", note: "" }, permits: { status: "unset", note: "" }, other: { status: "unset", note: "" } });

/** Migrates older saved drafts into the guided checklist without losing entered work. */
export function normalizeEstimateDetails(input: EstimateDetails): EstimateDetails {
  const old = input as EstimateDetails & { scope?: Partial<EstimateDetails["scope"]>; measurement?: Partial<EstimateDetails["measurement"]>; photos?: Partial<EstimateDetails["photos"]>; materials?: Partial<EstimateDetails["materials"]>; labor?: Partial<EstimateDetails["labor"]>; costs?: Partial<Record<CostKind, Partial<CostDecision>>>; tax?: Partial<EstimateDetails["tax"]> };
  const costs = blankCosts();
  for (const kind of COST_KINDS) costs[kind] = { status: old.costs?.[kind]?.status ?? "unset", note: text(old.costs?.[kind]?.note) };
  return {
    title: text(old.title), notes: text(old.notes), items: Array.isArray(old.items) ? old.items : [], wastePct: amount(old.wastePct), markupPct: amount(old.markupPct), discount: amount(old.discount), taxPct: amount(old.taxPct),
    measurementRefs: Array.isArray(old.measurementRefs) ? old.measurementRefs : [], currentStep: Math.max(0, Math.min(6, Number(old.currentStep) || 0)),
    scope: { trade: text(old.scope?.trade), projectType: old.scope?.projectType ?? "retail", workScope: text(old.scope?.workScope), claimNo: text(old.scope?.claimNo), insuranceNote: text(old.scope?.insuranceNote) },
    measurement: { mode: old.measurement?.mode ?? "unset", confirmed: old.measurement?.confirmed === true, source: text(old.measurement?.source), measuredAt: text(old.measurement?.measuredAt), naReason: text(old.measurement?.naReason) },
    photos: { mode: old.photos?.mode ?? "optional", ids: Array.isArray(old.photos?.ids) ? old.photos.ids : [], note: text(old.photos?.note) },
    materials: { mode: old.materials?.mode ?? "items", naReason: text(old.materials?.naReason) }, labor: { mode: old.labor?.mode ?? "items", naReason: text(old.labor?.naReason) }, costs,
    tax: { mode: old.tax?.mode ?? "unset", note: text(old.tax?.note) }, zeroTotalReason: text(old.zeroTotalReason), assumptions: text(old.assumptions),
    ...(old.planSource ? { planSource: old.planSource } : {}),
  };
}

/** Measured quantities are used only when supplied; missing measurements remain zero, never a fictional square or job price. */
export function newEstimateDetails(starter: EstimateStarterId, measured?: { roofSquares?: number | null; sidingSquares?: number | null; refs?: MeasurementReference[] }): EstimateDetails {
  const roof = quantity(measured?.roofSquares), siding = quantity(measured?.sidingSquares);
  const items: EstimateLineItem[] = starter === "roof_replacement" ? [line("Tear off existing roof (1 layer)", roof, "sq"), line("Architectural shingles — material and installation", roof, "sq"), line("Synthetic underlayment and ice/water protection", roof, "sq"), line("Drip edge, starter, ridge cap, vents and flashing", 1, "job"), line("Dumpster, haul-off and magnetic nail sweep", 1, "job")]
    : starter === "roof_repair" ? [line("Repair damaged roofing and underlayment", 1, "job"), line("Reseal flashing and pipe boots", 1, "job"), line("Cleanup and haul-off", 1, "job")]
    : starter === "siding_replacement" ? [line("Remove existing siding and prepare walls", siding, "sq"), line("Siding — material and installation", siding, "sq"), line("Trim, flashing, cleanup and haul-off", 1, "job")] : [line("", 1, "job")];
  const refs = measured?.refs ?? [];
  return normalizeEstimateDetails({
    title: ESTIMATE_STARTERS.find((item) => item.id === starter)?.name ?? "Estimate", notes: "Internal draft estimate. Review measurements, scope and pricing before creating a customer proposal.", items, wastePct: 0, markupPct: 0, discount: 0, taxPct: 0, measurementRefs: refs,
    currentStep: 0, scope: { trade: starter === "siding_replacement" ? "siding" : starter === "custom" ? "" : "roofing", projectType: "retail", workScope: "", claimNo: "", insuranceNote: "" },
    measurement: { mode: refs.length ? "saved" : "unset", confirmed: false, source: "", measuredAt: "", naReason: "" }, photos: { mode: "optional", ids: [], note: "" }, materials: { mode: "items", naReason: "" }, labor: { mode: "items", naReason: "" }, costs: blankCosts(), tax: { mode: "unset", note: "" }, zeroTotalReason: "", assumptions: "",
  } as EstimateDetails);
}

export function estimateLineTotal(item: EstimateLineItem) { return round2(amount(item.qty) * round2(amount(item.materialPrice) + amount(item.laborPrice))) }
/** Material + labor; waste on material, markup on lines + waste, discount before tax. */
export function estimateTotals(d: Pick<EstimateDetails, "items" | "wastePct" | "markupPct" | "discount" | "taxPct">) {
  const material = round2(d.items.reduce((sum, item) => sum + round2(amount(item.qty) * amount(item.materialPrice)), 0));
  const base = round2(d.items.reduce((sum, item) => sum + estimateLineTotal(item), 0));
  const labor = round2(base - material), waste = round2(material * (amount(d.wastePct) / 100)), markup = round2((base + waste) * (amount(d.markupPct) / 100));
  const subtotal = round2(base + waste + markup), discount = Math.min(amount(d.discount), subtotal), taxable = round2(subtotal - discount), tax = round2(taxable * (amount(d.taxPct) / 100));
  return { material, labor, waste, markup, subtotal, discount, tax, total: round2(taxable + tax) };
}

/** UI mirror of the server checklist. Optional photos and N/A choices do not force irrelevant data. */
export function estimateChecklist(input: EstimateDetails): EstimateStepStatus[] {
  const d = normalizeEstimateDetails(input), steps: EstimateStepStatus[] = [
    { id: "scope", label: "Customer & scope", missing: [] }, { id: "measurements", label: "Measurements", missing: [] }, { id: "work", label: "Work & photos", missing: [] },
    { id: "materials", label: "Materials", missing: [] }, { id: "labor", label: "Labor & costs", missing: [] }, { id: "pricing", label: "Pricing & tax", missing: [] }, { id: "review", label: "Final review", missing: [] },
  ];
  const missing = (id: EstimateStepId, message: string) => steps.find((step) => step.id === id)!.missing.push(message);
  if (!d.title.trim()) missing("scope", "Enter an estimate title.");
  if (!d.scope.trade.trim()) missing("scope", "Choose the trade or scope type.");
  if (d.scope.projectType === "insurance" && !d.scope.claimNo.trim() && !d.scope.insuranceNote.trim()) missing("scope", "Enter the claim reference or explain why it is unavailable.");
  if (d.measurement.mode === "unset") missing("measurements", "Choose saved measurements, manual verified entry, or N/A.");
  if (d.measurement.mode !== "unset" && !d.measurement.confirmed) missing("measurements", "Confirm the quantities were reviewed for this property.");
  if (d.measurement.mode === "saved") {
    const relevant = d.scope.trade === "roofing" ? d.measurementRefs.some((ref) => ref.kind === "roof") : d.scope.trade === "siding" ? d.measurementRefs.some((ref) => ref.kind === "siding" || ref.kind === "wall") : d.measurementRefs.length > 0;
    if (!relevant) missing("measurements", "Select a saved measurement for this trade or use manual verified entry.");
  }
  if (d.measurement.mode === "manual") {
    if (!d.measurement.source.trim()) missing("measurements", "Enter the manual measurement source.");
    if (!d.measurement.measuredAt) missing("measurements", "Enter the measurement date.");
  }
  if (d.measurement.mode === "na" && !d.measurement.naReason.trim()) missing("measurements", "Explain why measurements are not applicable.");
  if (!d.scope.workScope.trim()) missing("work", "Describe the observed damage or planned work without guessing.");
  if (d.photos.mode === "attached" && !d.photos.ids.length) missing("work", "Select at least one saved lead photo or choose another photo option.");
  if (d.photos.mode === "unavailable" && !d.photos.note.trim()) missing("work", "Explain why applicable photos are unavailable.");
  if (!d.items.length) missing("materials", "Add at least one line item or explain material N/A.");
  d.items.forEach((item, index) => {
    if (!item.desc.trim()) missing("materials", `Describe line ${index + 1}.`);
    if (!(Number(item.qty) > 0)) missing("materials", `Enter a confirmed quantity for line ${index + 1}.`);
    if (!item.unit.trim()) missing("materials", `Enter the unit for line ${index + 1}.`);
  });
  if (d.materials.mode === "items" && !d.items.some((item) => amount(item.materialPrice) > 0)) missing("materials", "Enter applicable material prices or choose material N/A with an explanation.");
  if (d.materials.mode === "na" && !d.materials.naReason.trim()) missing("materials", "Explain why materials are not applicable.");
  if (d.labor.mode === "items" && !d.items.some((item) => amount(item.laborPrice) > 0)) missing("labor", "Enter applicable labor prices or choose labor N/A with an explanation.");
  if (d.labor.mode === "na" && !d.labor.naReason.trim()) missing("labor", "Explain why labor is not applicable.");
  for (const kind of COST_KINDS) {
    const decision = d.costs[kind];
    if (decision.status === "unset") missing("labor", `Mark ${COST_LABELS[kind]} as included or N/A.`);
    if (decision.status === "included" && !decision.note.trim()) missing("labor", `Show where ${COST_LABELS[kind]} is included.`);
  }
  if (d.tax.mode === "unset") missing("pricing", "Choose applicable tax or N/A; do not guess a rate.");
  if (d.tax.mode === "na" && !d.tax.note.trim()) missing("pricing", "Explain why tax is not applicable.");
  if (estimateTotals(d).total === 0 && !d.zeroTotalReason.trim()) missing("pricing", "Explain the legitimate zero total or enter reviewed prices.");
  if (!d.assumptions.trim()) missing("review", "Record assumptions, exclusions, and anything still to verify.");
  const earlierMissing = steps.slice(0, 6).reduce((sum, step) => sum + step.missing.length, 0);
  if (earlierMissing) missing("review", "Complete the applicable checks listed above, then explicitly review the estimate.");
  return steps;
}
export const estimateCanComplete = (d: EstimateDetails) => estimateChecklist(d).every((step) => step.missing.length === 0);

/** Explicit handoff preserves scope and totals; completion is enforced by the database. */
export function proposalDetailsFromEstimate(d: EstimateDetails): ProposalDetails {
  const t = estimateTotals(d), items: LineItem[] = d.items.map((item) => ({ desc: item.desc, qty: amount(item.qty), unit: item.unit, price: round2(amount(item.materialPrice) + amount(item.laborPrice)) }));
  if (t.waste > 0) items.push({ desc: `Material waste (${amount(d.wastePct)}%)`, qty: 1, unit: "allowance", price: t.waste });
  if (t.markup > 0) items.push({ desc: `Estimate markup (${amount(d.markupPct)}%)`, qty: 1, unit: "allowance", price: t.markup });
  return { design: "classic", title: d.title, intro: "Review the scope of work and pricing below. Contact us with any questions before approving a proposal.", items, taxPct: amount(d.taxPct), discount: t.discount, deposit: 0, terms: "Review scope, pricing and terms with the customer before sending any agreement for signature.", warranty: "", validDays: 30 };
}
export function proposalTransferMatches(d: EstimateDetails) { const proposal = proposalDetailsFromEstimate(d), estimate = estimateTotals(d), transferred = proposalTotals(proposal); return transferred.subtotal === estimate.subtotal && transferred.tax === estimate.tax && transferred.total === estimate.total }
export function estimateToPlainText(d: EstimateDetails, usd: (n: number) => string) { return toPlainText(proposalDetailsFromEstimate(d), usd) }

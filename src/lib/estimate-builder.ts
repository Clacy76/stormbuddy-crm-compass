// Draft-estimate types, measured starter scopes, money math and explicit proposal handoff.
import { round2, toPlainText, totals as proposalTotals, type LineItem, type ProposalDetails } from "@/lib/proposal-builder";

export type EstimateStarterId = "roof_replacement" | "roof_repair" | "siding_replacement" | "custom";
export type MeasurementKind = "roof" | "siding" | "wall" | "roof_lines";

export interface EstimateLineItem {
  desc: string;
  qty: number;
  unit: string;
  materialPrice: number;
  laborPrice: number;
}

export interface MeasurementReference {
  id: string;
  kind: MeasurementKind;
  label: string;
  createdAt: string;
  quantity?: number;
  unit?: string;
}

export interface EstimateDetails {
  title: string;
  notes: string;
  items: EstimateLineItem[];
  wastePct: number;
  markupPct: number;
  discount: number;
  taxPct: number;
  measurementRefs: MeasurementReference[];
}

export const ESTIMATE_STARTERS: { id: EstimateStarterId; name: string }[] = [
  { id: "roof_replacement", name: "Roof replacement" },
  { id: "roof_repair", name: "Roof repair" },
  { id: "siding_replacement", name: "Siding replacement" },
  { id: "custom", name: "Custom exterior estimate" },
];

const amount = (value: number) => Math.max(Number.isFinite(Number(value)) ? Number(value) : 0, 0);
const quantity = (value: number | null | undefined) => value != null && Number.isFinite(Number(value)) && Number(value) > 0 ? round2(Number(value)) : 0;
const line = (desc: string, qty: number, unit: string): EstimateLineItem => ({ desc, qty, unit, materialPrice: 0, laborPrice: 0 });

/** Measured quantities are used only when supplied; missing measurements remain zero, never a fictional square or job price. */
export function newEstimateDetails(starter: EstimateStarterId, measured?: { roofSquares?: number | null; sidingSquares?: number | null; refs?: MeasurementReference[] }): EstimateDetails {
  const roof = quantity(measured?.roofSquares);
  const siding = quantity(measured?.sidingSquares);
  const items: EstimateLineItem[] = starter === "roof_replacement" ? [
    line("Tear off existing roof (1 layer)", roof, "sq"),
    line("Architectural shingles — material and installation", roof, "sq"),
    line("Synthetic underlayment and ice/water protection", roof, "sq"),
    line("Drip edge, starter, ridge cap, vents and flashing", 1, "job"),
    line("Dumpster, haul-off and magnetic nail sweep", 1, "job"),
  ] : starter === "roof_repair" ? [
    line("Repair damaged roofing and underlayment", 1, "job"),
    line("Reseal flashing and pipe boots", 1, "job"),
    line("Cleanup and haul-off", 1, "job"),
  ] : starter === "siding_replacement" ? [
    line("Remove existing siding and prepare walls", siding, "sq"),
    line("Siding — material and installation", siding, "sq"),
    line("Trim, flashing, cleanup and haul-off", 1, "job"),
  ] : [line("", 1, "job")];
  return {
    title: ESTIMATE_STARTERS.find((item) => item.id === starter)?.name ?? "Estimate",
    notes: "Internal draft estimate. Review measurements, scope and pricing before creating a customer proposal.",
    items,
    wastePct: 0,
    markupPct: 0,
    discount: 0,
    taxPct: 0,
    measurementRefs: measured?.refs ?? [],
  };
}

export function estimateLineTotal(item: EstimateLineItem) {
  return round2(amount(item.qty) * round2(amount(item.materialPrice) + amount(item.laborPrice)));
}

/**
 * Material + labor are separated for editing. Waste applies to material only;
 * markup applies to line items plus waste. Discount is before tax.
 */
export function estimateTotals(d: Pick<EstimateDetails, "items" | "wastePct" | "markupPct" | "discount" | "taxPct">) {
  const material = round2(d.items.reduce((sum, item) => sum + round2(amount(item.qty) * amount(item.materialPrice)), 0));
  const base = round2(d.items.reduce((sum, item) => sum + estimateLineTotal(item), 0));
  // Keep the displayed material/labor breakdown equal to the proposal-transfer base even with fractional quantities.
  const labor = round2(base - material);
  const waste = round2(material * (amount(d.wastePct) / 100));
  const markup = round2((base + waste) * (amount(d.markupPct) / 100));
  const subtotal = round2(base + waste + markup);
  const discount = Math.min(amount(d.discount), subtotal);
  const taxable = round2(subtotal - discount);
  const tax = round2(taxable * (amount(d.taxPct) / 100));
  return { material, labor, waste, markup, subtotal, discount, tax, total: round2(taxable + tax) };
}

/** The explicit handoff preserves every scope line and the exact estimate total; it creates no signature or invoice state. */
export function proposalDetailsFromEstimate(d: EstimateDetails): ProposalDetails {
  const t = estimateTotals(d);
  const items: LineItem[] = d.items.map((item) => ({
    desc: item.desc,
    qty: amount(item.qty),
    unit: item.unit,
    price: round2(amount(item.materialPrice) + amount(item.laborPrice)),
  }));
  if (t.waste > 0) items.push({ desc: `Material waste (${amount(d.wastePct)}%)`, qty: 1, unit: "allowance", price: t.waste });
  if (t.markup > 0) items.push({ desc: `Estimate markup (${amount(d.markupPct)}%)`, qty: 1, unit: "allowance", price: t.markup });
  return {
    design: "classic",
    title: d.title,
    intro: "Review the scope of work and pricing below. Contact us with any questions before approving a proposal.",
    items,
    taxPct: amount(d.taxPct),
    discount: t.discount,
    deposit: 0,
    terms: "Review scope, pricing and terms with the customer before sending any agreement for signature.",
    warranty: "",
    validDays: 30,
  };
}

export function proposalTransferMatches(d: EstimateDetails) {
  const proposal = proposalDetailsFromEstimate(d);
  const estimate = estimateTotals(d);
  const transferred = proposalTotals(proposal);
  return transferred.subtotal === estimate.subtotal && transferred.tax === estimate.tax && transferred.total === estimate.total;
}

export function estimateToPlainText(d: EstimateDetails, usd: (n: number) => string) {
  return toPlainText(proposalDetailsFromEstimate(d), usd);
}

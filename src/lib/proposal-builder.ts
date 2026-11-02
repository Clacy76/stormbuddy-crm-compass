// Proposal builder: design templates, starter scopes and money math (pure, tested).

export type DesignId = "classic" | "modern" | "bold" | "insurance";
export const DESIGNS: { id: DesignId; name: string; hint: string }[] = [
  { id: "classic", name: "Storm Classic", hint: "Navy header band, clean table" },
  { id: "modern", name: "Modern Clean", hint: "Lots of white space, thin accents" },
  { id: "bold", name: "Bold Banner", hint: "Big color banner and price callout" },
  { id: "insurance", name: "Insurance Detail", hint: "Claim info box, itemized scope" },
];

export interface LineItem { desc: string; qty: number; unit: string; price: number }
export interface ProposalDetails {
  design: DesignId;
  title: string;
  intro: string;
  items: LineItem[];
  taxPct: number;
  discount: number;
  deposit: number;
  terms: string;
  warranty: string;
  validDays: number;
  claimNo?: string;
  carrier?: string;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;
export const lineTotal = (i: LineItem) => round2((Number(i.qty) || 0) * (Number(i.price) || 0));

export function totals(d: Pick<ProposalDetails, "items" | "taxPct" | "discount" | "deposit">) {
  const subtotal = round2(d.items.reduce((s, i) => s + lineTotal(i), 0));
  const discount = Math.min(Math.max(Number(d.discount) || 0, 0), subtotal);
  const taxable = round2(subtotal - discount);
  const tax = round2(taxable * (Math.max(Number(d.taxPct) || 0, 0) / 100));
  const total = round2(taxable + tax);
  const deposit = Math.min(Math.max(Number(d.deposit) || 0, 0), total);
  return { subtotal, discount, tax, total, deposit, balance: round2(total - deposit) };
}

export type StarterId = "replacement" | "repair" | "insurance";
export const STARTERS: { id: StarterId; name: string }[] = [
  { id: "replacement", name: "Full roof replacement" },
  { id: "repair", name: "Roof repair" },
  { id: "insurance", name: "Insurance claim replacement" },
];

/** Starter scope; squares (with waste) from a saved measurement fill quantities when known. */
export function starterItems(id: StarterId, squares?: number | null): LineItem[] {
  const sq = squares && squares > 0 ? round2(squares) : 1;
  if (id === "repair") return [
    { desc: "Replace damaged shingles & underlayment (spot repair)", qty: 1, unit: "job", price: 0 },
    { desc: "Reseal flashing / pipe boots", qty: 1, unit: "job", price: 0 },
    { desc: "Haul-off and cleanup", qty: 1, unit: "job", price: 0 },
  ];
  return [
    { desc: "Tear off existing roof (1 layer)", qty: sq, unit: "sq", price: 0 },
    { desc: "Architectural shingles installed", qty: sq, unit: "sq", price: 0 },
    { desc: "Synthetic underlayment + ice & water at eaves/valleys", qty: sq, unit: "sq", price: 0 },
    { desc: "Drip edge, starter & ridge cap", qty: 1, unit: "job", price: 0 },
    { desc: "Pipe boots & vents replaced", qty: 1, unit: "job", price: 0 },
    { desc: "Dumpster, haul-off & magnetic nail sweep", qty: 1, unit: "job", price: 0 },
    ...(id === "insurance" ? [{ desc: "Supplement / code items (if approved by carrier)", qty: 1, unit: "job", price: 0 }] : []),
  ];
}

export function newDetails(starter: StarterId, squares?: number | null): ProposalDetails {
  return {
    design: starter === "insurance" ? "insurance" : "classic",
    title: STARTERS.find((s) => s.id === starter)!.name,
    intro: "Thank you for the opportunity to inspect your home. Below is our recommended scope of work and pricing.",
    items: starterItems(starter, squares),
    taxPct: 0, discount: 0, deposit: 0,
    terms: "Balance due on completion. Price includes all labor, materials, permits and cleanup listed above.",
    warranty: "Workmanship warranty plus manufacturer material warranty.",
    validDays: 30,
  };
}

/** Plain-text version saved in the proposal body so lists and Stormy can read it. */
export function toPlainText(d: ProposalDetails, usd: (n: number) => string) {
  const t = totals(d);
  return [
    d.intro, "",
    ...d.items.map((i) => `• ${i.desc} — ${i.qty} ${i.unit} × ${usd(i.price)} = ${usd(lineTotal(i))}`),
    "", `Subtotal ${usd(t.subtotal)}`, t.discount ? `Discount −${usd(t.discount)}` : "", t.tax ? `Tax ${usd(t.tax)}` : "",
    `Total ${usd(t.total)}`, t.deposit ? `Deposit ${usd(t.deposit)} · Balance ${usd(t.balance)}` : "",
    "", `Terms: ${d.terms}`, `Warranty: ${d.warranty}`, `Valid for ${d.validDays} days.`,
  ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");
}

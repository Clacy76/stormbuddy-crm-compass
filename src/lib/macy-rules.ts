/** Macy supplement rules (from Storm Buddy Writer Market, plus StormBuddy statuses and price). */
export const MACY_PRICE_CENTS = 12500;
export const SUPPLEMENT_STATUSES = ["Draft", "Awaiting Documents", "Macy Analyzing", "Contractor Review", "Ready for Submission", "Submitted to Adjuster", "Awaiting Response", "Additional Information Requested", "Revised Supplement", "Partially Approved", "Approved", "Denied", "Closed"] as const;
export type SupplementStatus = (typeof SUPPLEMENT_STATUSES)[number];
export type ItemDecision = "approved" | "rejected";

/** The supplement can only be printed once the roofer has confirmed evidence for at least one item and signed the responsibility statement. */
export function canPrint(confirmed: boolean[], attested: boolean): boolean {
  return attested && confirmed.some(Boolean);
}

/** Sum of line totals; items without both a quantity and a unit price are left out. */
export function supplementTotal(items: { quantity: number | null; unitPrice: number | null }[]): number {
  return Math.round(items.reduce((t, i) => t + (i.quantity != null && i.unitPrice != null ? i.quantity * i.unitPrice : 0), 0) * 100) / 100;
}

/** Only items the contractor approved go into the package. */
export function approvedItems<T>(items: T[], decisions: Record<string, ItemDecision>): T[] {
  return items.filter((_, i) => decisions[String(i)] === "approved");
}

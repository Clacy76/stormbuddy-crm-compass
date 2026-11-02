import type { RepDeal } from "./finance-data";

export type PayMood = "green" | "yellow" | "red";

/** A rep's pay bar goes yellow after a week with no sale, red after two weeks. */
export const YELLOW_AFTER_DAYS = 7;
export const RED_AFTER_DAYS = 14;

/** Whole days between a YYYY-MM-DD sale date and `today` (0 = sold today). */
export function daysSinceSale(iso: string, today: Date): number {
  const then = new Date(`${iso}T00:00:00`);
  const a = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const b = Date.UTC(then.getFullYear(), then.getMonth(), then.getDate());
  return Math.round((a - b) / 86_400_000);
}

/** Colour mood for the pay bar: fresh sales are green, a dry week yellow, two dry weeks red. */
export function payMood(lastSale: string | null, today = new Date()): { mood: PayMood; days: number | null } {
  if (!lastSale) return { mood: "red", days: null };
  const days = daysSinceSale(lastSale, today);
  if (days >= RED_AFTER_DAYS) return { mood: "red", days };
  if (days >= YELLOW_AFTER_DAYS) return { mood: "yellow", days };
  return { mood: "green", days };
}

/** Newest recorded date on a deal that actually sold; pending deals don't count as a sale. */
export function latestSaleDate(deals: RepDeal[]): string | null {
  const sold = deals.filter((d) => d.status !== "Pending" && d.paidOn).map((d) => d.paidOn as string);
  return sold.sort().at(-1) ?? null;
}

/** Days left in the month after `now` (end-of-month day itself counts as 0). */
export function daysLeftInMonth(now: Date = new Date()): number {
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return last - now.getDate();
}
/** Storage key for a monthly goal, e.g. "sb-goal-2026-11". */
export const goalKey = (now: Date = new Date()) => `sb-goal-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

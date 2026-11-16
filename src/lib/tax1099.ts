// 1099-NEC rules for the Contractor Tax Center — pure functions so the money
// math stays testable. Amounts are dollars. Nothing here touches the database.
import type { Ledger } from "./stormy-finance";

export const W9_STATUSES = ["Missing", "Requested", "Received", "Verified"] as const;
export type W9Status = (typeof W9_STATUSES)[number];

export const FED_CLASSIFICATIONS = [
  { id: "individual", label: "Individual / sole proprietor" },
  { id: "llc", label: "LLC (not taxed as a corporation)" },
  { id: "partnership", label: "Partnership" },
  { id: "c_corp", label: "C corporation" },
  { id: "s_corp", label: "S corporation" },
] as const;
export type FedClassification = (typeof FED_CLASSIFICATIONS)[number]["id"];

/** How the contractor was actually paid. Card and third-party-network payments
 *  are reported by the payment processor on Form 1099-K, not by us on 1099-NEC. */
export type PaymentMethod = "check" | "ach" | "cash" | "card" | "third_party" | "unrecorded";

export interface ContractorPayment {
  id: string;
  payeeKey: string;
  payee: string;
  date: string; // ISO yyyy-mm-dd
  amount: number;
  method: PaymentMethod;
  job: string | null;
  category: string;
  source: string; // which accounting module it came from (for the audit trail)
}

/** Build tax-source rows only from the selected company's real ledger.
 * A payable and its linked PAY- expense are one payment, never two.
 * Missing payment methods stay unclassified instead of being guessed as ACH/card.
 */
export function contractorPayments(ledger: Ledger): ContractorPayment[] {
  const out: ContractorPayment[] = [];
  const people = ledger.people.filter((person) => person.kind !== "Employee");
  const byName = new Map(people.map((person) => [person.name.trim().toLowerCase(), person]));
  for (const payable of ledger.payables) {
    if (payable.status !== "Paid") continue;
    const person = byName.get(payable.vendor.trim().toLowerCase());
    if (!person) continue;
    out.push({ id: `ap-${payable.id}`, payeeKey: person.id, payee: person.name, date: payable.date, amount: payable.amount, method: "unrecorded", job: null, category: "Subcontract", source: `Payable ${payable.id} · payment method not recorded` });
  }
  const payableIds = new Set(ledger.payables.map((payable) => payable.id));
  for (const expense of ledger.expenses) {
    if (expense.status !== "Paid" || expense.category !== "Labor") continue;
    if (expense.id.startsWith("PAY-") && payableIds.has(`AP-${expense.id.slice(4)}`)) continue;
    const match = /^(?:Payroll|Sales pay|Subcontract labor|Vendor payment):\s*(.+?)(?:\s+[—–-]\s+|$)/.exec(expense.description);
    const person = match ? byName.get(match[1]!.trim().toLowerCase()) : undefined;
    if (!person) continue;
    out.push({ id: `exp-${expense.id}`, payeeKey: person.id, payee: person.name, date: expense.date, amount: expense.amount, method: "unrecorded", job: expense.projectId, category: "Labor", source: `Expense ${expense.id} · payment method not recorded` });
  }
  return out;
}

/** Form 1099-NEC reporting threshold for a tax year. 2026 and later: $2,000
 *  (OBBBA change); earlier years: $600. */
export function necThreshold(year: number) {
  return year >= 2026 ? 2000 : 600;
}

/** Only money paid by check, ACH or cash goes on our 1099-NEC. Card and
 *  third-party-network payments are the processor's job (Form 1099-K). */
export function isNecReportable(method: PaymentMethod) {
  return method === "check" || method === "ach" || method === "cash";
}

/** Payments to corporations are generally exempt from 1099-NEC. */
export function isCorporateExempt(fedClassification: string) {
  return fedClassification === "c_corp" || fedClassification === "s_corp";
}

export interface YearTotals {
  year: number;
  /** Payments that count toward Form 1099-NEC. */
  necTotal: number;
  /** Card / third-party-network payments (reported by the processor on 1099-K). */
  kTotal: number;
  /** Real paid amounts whose method was not recorded; excluded from both tax totals. */
  unclassifiedTotal: number;
  /** All linked paid amounts, including unclassified payments. */
  paidTotal: number;
  payments: ContractorPayment[];
}

/** One contractor's payments for one tax year, split by reporting rule.
 *  Dedupes by payment id so the same cost can never be counted twice. */
export function yearTotals(payments: ContractorPayment[], payeeKey: string, year: number): YearTotals {
  const seen = new Set<string>();
  const mine = payments.filter((p) => {
    if (p.payeeKey !== payeeKey || !p.date.startsWith(String(year))) return false;
    if (seen.has(p.id)) return false;
    seen.add(p.id);
    return true;
  });
  const necTotal = mine.filter((p) => isNecReportable(p.method)).reduce((s, p) => s + p.amount, 0);
  const kTotal = mine.filter((p) => p.method === "card" || p.method === "third_party").reduce((s, p) => s + p.amount, 0);
  const unclassifiedTotal = mine.filter((p) => p.method === "unrecorded").reduce((s, p) => s + p.amount, 0);
  const paidTotal = mine.reduce((sum, payment) => sum + payment.amount, 0);
  return { year, necTotal, kTotal, unclassifiedTotal, paidTotal, payments: mine };
}

export interface NecDecision {
  required: boolean;
  reason: string;
}

/** Does this contractor need a 1099-NEC for the year? */
export function needs1099(t: YearTotals, fedClassification: string): NecDecision {
  if (isCorporateExempt(fedClassification)) {
    return { required: false, reason: "Paid to a corporation — generally exempt from Form 1099-NEC." };
  }
  const threshold = necThreshold(t.year);
  if (t.necTotal >= threshold) {
    return { required: true, reason: `$${t.necTotal.toLocaleString("en-US")} in reportable payments meets the $${threshold.toLocaleString("en-US")} threshold for ${t.year}.` };
  }
  return { required: false, reason: `$${t.necTotal.toLocaleString("en-US")} in reportable payments is under the $${threshold.toLocaleString("en-US")} threshold for ${t.year}.` };
}

/** A TIN is 9 digits, with or without the usual dashes. */
export function validateTin(tin: string, type: "ssn" | "ein") {
  const digits = tin.replace(/\D/g, "");
  if (digits.length !== 9) return { ok: false as const, error: "A tax ID must be exactly 9 digits." };
  if (/^0+$/.test(digits)) return { ok: false as const, error: "That tax ID is not valid." };
  return { ok: true as const, digits, last4: digits.slice(-4), type };
}

/** Ordinary screens only ever show the last four. */
export function maskTin(last4: string, type: string) {
  if (!last4) return "—";
  return type === "ein" ? `••-•••${last4}` : `•••-••-${last4}`;
}

/** What's still missing before a 1099 can be issued for this contractor. */
export function w9Gaps(p: { legal_name: string; address: string; fed_classification: string; tin_last4: string; w9_status: string }) {
  const gaps: string[] = [];
  if (!p.legal_name) gaps.push("Legal name");
  if (!p.address) gaps.push("Address");
  if (!p.fed_classification) gaps.push("Federal tax classification");
  if (!p.tin_last4) gaps.push("Taxpayer ID (SSN or EIN)");
  if (p.w9_status === "Missing" || p.w9_status === "Requested") gaps.push("Signed W-9");
  return gaps;
}

/**
 * Pure accounting rules for the company books (invoices, payments, refunds, credits, aging).
 * This is operational bookkeeping, not a double-entry general ledger.
 */
import type { Expense, Invoice, Payable } from "./finance-data";

export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function invoiceCredits(i: Invoice) { return r2((i.credits ?? []).reduce((s, c) => s + num(c.amount), 0)); }
/** Cash collected: payments (refunds negative) when recorded, otherwise the legacy paid figure. */
export function invoicePaid(i: Invoice) { return i.payments?.length ? r2(i.payments.reduce((s, p) => s + num(p.amount), 0)) : r2(num(i.paid)); }
export function invoiceNet(i: Invoice) { return r2(num(i.billed) - invoiceCredits(i)); }
export function invoiceBalance(i: Invoice) { return r2(invoiceNet(i) - invoicePaid(i)); }
export function invoiceStatus(i: Invoice, today: string): "Paid" | "Partial" | "Overdue" | "Open" | "Credit due" {
  const bal = invoiceBalance(i);
  if (bal < 0) return "Credit due";
  if (bal === 0) return "Paid";
  if (i.due && i.due < today) return "Overdue";
  return invoicePaid(i) > 0 ? "Partial" : "Open";
}

type Result<T> = { ok: true; value: T } | { ok: false; reason: string };

export function newInvoice(input: { id: string; client: string; date: string; due: string; amount: number; jobId?: string | null }, existing: Invoice[]): Result<Invoice> {
  const client = input.client.trim(); const amount = r2(num(input.amount));
  if (!client) return { ok: false, reason: "Add the customer name." };
  if (!DATE.test(input.date) || !DATE.test(input.due)) return { ok: false, reason: "Add an invoice date and a due date." };
  if (input.due < input.date) return { ok: false, reason: "The due date can't be before the invoice date." };
  if (!(amount > 0)) return { ok: false, reason: "The invoice amount must be over zero." };
  const dupe = existing.find((x) => x.client.trim().toLowerCase() === client.toLowerCase() && x.date === input.date && r2(num(x.billed)) === amount);
  if (dupe) return { ok: false, reason: `This looks like invoice ${dupe.id} already on file. Not added twice.` };
  return { ok: true, value: { id: input.id, client, date: input.date, due: input.due, billed: amount, paid: 0, payments: [], credits: [], jobId: input.jobId ?? null } };
}

/** A positive amount is a payment (up to the balance); a negative amount is a refund (up to what was collected). */
export function applyPayment(inv: Invoice, p: { id: string; date: string; amount: number; note?: string; by?: string }): Result<Invoice> {
  const amount = r2(num(p.amount));
  if (!DATE.test(p.date)) return { ok: false, reason: "Add the date the money moved." };
  if (amount === 0) return { ok: false, reason: "Enter an amount other than zero." };
  const paid = invoicePaid(inv), bal = invoiceBalance(inv);
  if (amount > 0 && amount > bal) return { ok: false, reason: `That is more than the ${bal.toFixed(2)} still owed.` };
  if (amount < 0 && -amount > paid) return { ok: false, reason: `You can refund at most the ${paid.toFixed(2)} collected.` };
  // Older invoices stored only a paid total: keep it as an opening receipt so nothing is lost.
  const base = inv.payments?.length ? inv.payments : paid > 0 ? [{ id: `${inv.id}-opening`, date: inv.date, amount: paid, note: "Recorded before dated payments" }] : [];
  const payments = [...base, { ...p, amount }];
  return { ok: true, value: { ...inv, payments, paid: r2(payments.reduce((s, x) => s + x.amount, 0)) } };
}

export function applyCredit(inv: Invoice, c: { id: string; date: string; amount: number; reason: string; by?: string }): Result<Invoice> {
  const amount = r2(num(c.amount));
  if (!DATE.test(c.date)) return { ok: false, reason: "Add the credit date." };
  if (!(amount > 0)) return { ok: false, reason: "The credit must be over zero." };
  if (!c.reason.trim()) return { ok: false, reason: "Say why the credit was given." };
  if (amount > invoiceBalance(inv)) return { ok: false, reason: "A credit can't be larger than what is still owed. Record a refund instead." };
  return { ok: true, value: { ...inv, credits: [...(inv.credits ?? []), { ...c, amount, reason: c.reason.trim() }] } };
}

/** Cash received between two dates (inclusive), by payment date. Legacy totals count on the invoice date. */
export function cashCollected(invoices: Invoice[], from: string, to: string) {
  let total = 0;
  for (const i of invoices) {
    const list = i.payments?.length ? i.payments : num(i.paid) ? [{ date: i.date, amount: num(i.paid) }] : [];
    for (const p of list) if (p.date >= from && p.date <= to) total += num(p.amount);
  }
  return r2(total);
}

/** Cash received per month (YYYY-MM), by payment date. */
export function cashByMonth(invoices: Invoice[]) {
  const m = new Map<string, number>();
  for (const i of invoices) {
    const list = i.payments?.length ? i.payments : num(i.paid) ? [{ date: i.date, amount: num(i.paid) }] : [];
    for (const p of list) if (p.date) m.set(p.date.slice(0, 7), r2((m.get(p.date.slice(0, 7)) ?? 0) + num(p.amount)));
  }
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
}

const days = (a: string, b: string) => Math.floor((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
export type Aging = { current: number; d1_30: number; d31_60: number; d61_90: number; d90: number; total: number };
function bucket(rows: { due: string; amount: number }[], today: string): Aging {
  const a: Aging = { current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90: 0, total: 0 };
  for (const r of rows) {
    if (!(r.amount > 0)) continue;
    const late = r.due ? days(r.due, today) : 0;
    const k = late <= 0 ? "current" : late <= 30 ? "d1_30" : late <= 60 ? "d31_60" : late <= 90 ? "d61_90" : "d90";
    a[k] = r2(a[k] + r.amount); a.total = r2(a.total + r.amount);
  }
  return a;
}
export function arAging(invoices: Invoice[], today: string) { return bucket(invoices.map((i) => ({ due: i.due, amount: invoiceBalance(i) })), today); }

/**
 * What the company owes: open payables plus approved, unpaid expenses that don't already have a
 * matching payable (Stormy payouts create both an expense PAY-x and a payable AP-x — counted once).
 */
export function payablesOwed(expenses: Expense[], payables: Payable[]) {
  const mirrored = new Set(payables.map((p) => p.id.replace(/^AP-/, "PAY-")));
  const rows = payables.filter((p) => p.status !== "Paid").map((p) => ({ due: p.due, amount: r2(num(p.amount)) }));
  for (const e of expenses) if (e.status === "Approved" && !mirrored.has(e.id)) rows.push({ due: e.date, amount: r2(num(e.amount)) });
  return rows;
}
export function apAging(expenses: Expense[], payables: Payable[], today: string) { return bucket(payablesOwed(expenses, payables), today); }

export function bookSummary(expenses: Expense[], invoices: Invoice[]) {
  const invoiced = r2(invoices.reduce((s, i) => s + num(i.billed), 0));
  const credits = r2(invoices.reduce((s, i) => s + invoiceCredits(i), 0));
  const collected = r2(invoices.reduce((s, i) => s + invoicePaid(i), 0));
  const receivable = r2(invoices.reduce((s, i) => s + Math.max(0, invoiceBalance(i)), 0));
  const sum = (st: Expense["status"]) => r2(expenses.filter((e) => e.status === st).reduce((s, e) => s + num(e.amount), 0));
  const costsPaid = sum("Paid"), costsOwed = sum("Approved"), costsPending = sum("Pending approval");
  const netInvoiced = r2(invoiced - credits), costsBooked = r2(costsPaid + costsOwed);
  return { invoiced, credits, netInvoiced, collected, receivable, costsPaid, costsOwed, costsPending, costsBooked, accrualMargin: r2(netInvoiced - costsBooked), cashNet: r2(collected - costsPaid) };
}

/** Unique, collision-resistant id for a new book entry. */
export function bookId(prefix: string) {
  const rand = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rand.toUpperCase()}`;
}

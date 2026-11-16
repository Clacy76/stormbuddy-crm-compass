/**
 * Company books ("books" company record) and owner task list ("tasks" record):
 * the shape shared by the Accounting page and Stormy, plus the pure money and
 * task rules both use. Stormy records payouts in the ledger; it never moves money.
 */
import { cashCollected, invoiceBalance, invoiceNet } from "./accounting-ledger";
import type { Expense, ExpenseCategory, Invoice, JobFinance, Payable, Person } from "./finance-data";

export type LedgerAudit = { at: string; who: string; action: string };
export interface Ledger { people: Person[]; expenses: Expense[]; invoices: Invoice[]; payables: Payable[]; jobs: JobFinance[]; audit: LedgerAudit[] }
export const EMPTY_LEDGER: Ledger = { people: [], expenses: [], invoices: [], payables: [], jobs: [], audit: [] };

/** Older or partial saved records get every list filled in. */
export function normalizeLedger(v: unknown): Ledger {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Ledger>;
  const arr = <T,>(x: T[] | undefined) => (Array.isArray(x) ? x : []);
  return { people: arr(o.people), expenses: arr(o.expenses), invoices: arr(o.invoices), payables: arr(o.payables), jobs: arr(o.jobs), audit: arr(o.audit) };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export interface CrmJobLike { stage?: number | string; value?: number | string }

/** Money picture for a month (YYYY-MM) from the ledger plus CRM job values. Only real recorded numbers. */
export function financeSummary(ledgerIn: unknown, crmJobs: CrmJobLike[], month: string) {
  const l = normalizeLedger(ledgerIn);
  const inM = (d?: string) => !!d && d.startsWith(month);
  const billed = l.invoices.filter((i) => inM(i.date)).reduce((s, i) => s + invoiceNet(i), 0);
  // Cash counts in the month the money arrived, not the month the invoice was written.
  const collected = cashCollected(l.invoices, `${month}-01`, `${month}-31`);
  const receivable = l.invoices.reduce((s, i) => s + Math.max(0, invoiceBalance(i)), 0);
  const monthExp = l.expenses.filter((e) => inM(e.date));
  const spent = monthExp.filter((e) => e.status !== "Pending approval");
  const byCategory: Record<string, number> = {};
  for (const e of spent) byCategory[e.category] = r2((byCategory[e.category] ?? 0) + (Number(e.amount) || 0));
  const expenses = spent.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const payroll = spent.filter((e) => e.category === "Labor").reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const awaitingPayout = l.payables.filter((p) => p.status !== "Paid").reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const pendingApproval = monthExp.filter((e) => e.status === "Pending approval").reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const active = crmJobs.filter((j) => Number(j.stage ?? 0) < 5), invoicedJobs = crmJobs.filter((j) => Number(j.stage ?? 0) === 5);
  const empty = !l.invoices.length && !l.expenses.length && !l.payables.length;
  return {
    month,
    billed: r2(billed), collected: r2(collected), expensesApprovedOrPaid: r2(expenses), expensesByCategory: byCategory, payrollAndLabor: r2(payroll),
    netCashThisMonth: r2(collected - expenses), outstandingReceivables: r2(receivable), unpaidPayouts: r2(awaitingPayout), expensesPendingApproval: r2(pendingApproval),
    activeJobValue: r2(active.reduce((s, j) => s + (Number(j.value) || 0), 0)), invoicedJobValue: r2(invoicedJobs.reduce((s, j) => s + (Number(j.value) || 0), 0)),
    ledgerEntries: l.expenses.length, invoicesOnFile: l.invoices.length,
    note: empty ? "The Accounting ledger is empty, so money in/out can't be calculated yet. Job values come from the CRM." : "Net cash = collected minus approved/paid expenses for the month. Not a tax or accrual profit figure.",
  };
}

export interface PayoutInput { payee: string; amount: number; payeeType: "employee" | "sales_rep" | "subcontractor" | "vendor"; memo?: string | undefined; date: string; jobId?: string | undefined }

/**
 * Adds an approved payroll/payout to the ledger: one expense, one scheduled payable and an audit line.
 * Same key twice = no change (idempotent). Same payee+amount+date already present = duplicate, unless forced.
 * Money is never sent; the payable stays Scheduled until someone marks it Paid after paying outside StormBuddy.
 */
export function recordPayout(ledgerIn: unknown, p: PayoutInput, key: string, who: string, at: string, force = false):
  { ok: true; ledger: Ledger; expenseId: string; payableId: string; already?: boolean } | { ok: false; reason: string; duplicateOf?: string } {
  const l = normalizeLedger(ledgerIn);
  const payee = p.payee.trim(); const amount = r2(Number(p.amount));
  if (!payee) return { ok: false, reason: "Who is being paid?" };
  if (!(amount > 0) || amount > 1_000_000) return { ok: false, reason: "Amount must be over $0 and at most $1,000,000." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date)) return { ok: false, reason: "Date must be YYYY-MM-DD." };
  const tag = key.replace(/[^a-zA-Z0-9]/g, "").slice(-10) || String(Date.now());
  const expenseId = `PAY-${tag}`, payableId = `AP-${tag}`;
  if (l.expenses.some((e) => e.id === expenseId)) return { ok: true, ledger: l, expenseId, payableId, already: true };
  const dupe = l.payables.find((x) => x.vendor.toLowerCase() === payee.toLowerCase() && r2(x.amount) === amount && x.date === p.date);
  if (dupe && !force) return { ok: false, reason: `${payee} already has ${amount} recorded on ${p.date} (${dupe.id}). Ask before adding it again.`, duplicateOf: dupe.id };
  const category: ExpenseCategory = "Labor";
  const label = p.payeeType === "sales_rep" ? "Sales pay" : p.payeeType === "employee" ? "Payroll" : p.payeeType === "subcontractor" ? "Subcontract labor" : "Vendor payment";
  const description = `${label}: ${payee}${p.memo?.trim() ? ` — ${p.memo.trim()}` : ""}`;
  const expense: Expense = { id: expenseId, date: p.date, category, projectId: p.jobId?.trim() || null, description, amount, status: "Approved", createdBy: `Stormy for ${who}`, approvedBy: who };
  const payable: Payable = { id: payableId, vendor: payee, date: p.date, due: p.date, amount, status: "Scheduled" };
  const people = l.people.map((x) => (x.name.toLowerCase() === payee.toLowerCase() ? { ...x, owed: r2(Math.max(0, (Number(x.owed) || 0) - amount)) } : x));
  const audit: LedgerAudit = { at, who, action: `Stormy recorded ${label.toLowerCase()} ${amount.toFixed(2)} to ${payee} (${expenseId}); payout not sent` };
  return { ok: true, expenseId, payableId, ledger: { ...l, people, expenses: [expense, ...l.expenses], payables: [payable, ...l.payables], audit: [audit, ...l.audit] } };
}

// ------------------------------------------------------------------ owner tasks
export interface OwnerTask { id: string; title: string; assignee: string; due?: string; status: "Open" | "Done"; createdBy: string; createdAt: string; doneAt?: string }
export interface TaskList { tasks: OwnerTask[] }
export const normalizeTasks = (v: unknown): TaskList => ({ tasks: Array.isArray((v as TaskList | null)?.tasks) ? (v as TaskList).tasks : [] });

export function addTask(listIn: unknown, t: { title: string; assignee?: string | undefined; due?: string | undefined }, key: string, who: string, at: string) {
  const list = normalizeTasks(listIn);
  const id = `T-${key.replace(/[^a-zA-Z0-9]/g, "").slice(-10)}`;
  if (list.tasks.some((x) => x.id === id)) return { ok: true as const, list, id, already: true };
  const title = t.title.trim();
  if (!title) return { ok: false as const, reason: "What is the task?" };
  if (t.due && !/^\d{4}-\d{2}-\d{2}$/.test(t.due)) return { ok: false as const, reason: "Due date must be YYYY-MM-DD." };
  const task: OwnerTask = { id, title: title.slice(0, 300), assignee: t.assignee?.trim() || who, ...(t.due ? { due: t.due } : {}), status: "Open", createdBy: who, createdAt: at };
  return { ok: true as const, list: { tasks: [task, ...list.tasks] }, id };
}

export function completeTask(listIn: unknown, id: string, at: string) {
  const list = normalizeTasks(listIn);
  if (!list.tasks.some((x) => x.id === id)) return { ok: false as const, reason: "No task with that id." };
  return { ok: true as const, list: { tasks: list.tasks.map((x) => (x.id === id ? { ...x, status: "Done" as const, doneAt: at } : x)) } };
}

/** Open tasks, overdue first, then by due date. */
export function openTasks(listIn: unknown, today: string, assignee?: string) {
  const a = assignee?.toLowerCase();
  return normalizeTasks(listIn).tasks.filter((t) => t.status === "Open" && (!a || t.assignee.toLowerCase().includes(a)))
    .map((t) => ({ ...t, overdue: !!t.due && t.due < today }))
    .sort((x, y) => Number(y.overdue) - Number(x.overdue) || (x.due ?? "9999").localeCompare(y.due ?? "9999"));
}

/** Match either the signed-in display name or email without falling back to everyone's tasks. */
export function assignedOpenTasks(listIn: unknown, today: string, identities: Array<string | undefined>) {
  const wanted = identities.map((identity) => identity?.trim().toLowerCase()).filter((identity): identity is string => !!identity);
  if (!wanted.length) return [];
  return openTasks(listIn, today).filter((task) => wanted.some((identity) => task.assignee.toLowerCase().includes(identity)));
}

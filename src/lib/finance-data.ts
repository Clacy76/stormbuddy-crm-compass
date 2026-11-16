// Types and money rules for the company books. No sample records live here:
// live companies only ever see what they saved.

import { bookSummary, invoiceBalance, r2 } from "./accounting-ledger";

export type Role = "owner" | "sales" | "pm" | "office";

export type CompKind = "hourly" | "daily" | "per square" | "per job" | "commission";

export interface Person {
  id: string;
  name: string;
  kind: "Employee" | "Sales rep" | "Crew" | "Subcontractor";
  comp: CompKind;
  /** Dollars for hourly/daily/per square/per job; percent of booked for commission. */
  rate: number;
  /** What the company owes them so far this period. */
  owed: number;
  status: "Active" | "On leave";
  /** Compensation change waiting for an owner's approval. */
  pendingChange?: string;
  /** Crew name used on the Jobs board, so a project manager can follow their work. */
  crew?: string;
}

export type ExpenseCategory =
  | "Labor"
  | "Materials"
  | "Equipment"
  | "Fuel"
  | "Insurance"
  | "Marketing"
  | "Office"
  | "Other";

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  "Labor", "Materials", "Equipment", "Fuel", "Insurance", "Marketing", "Office", "Other",
];

export interface Expense {
  id: string;
  date: string;
  category: ExpenseCategory;
  /** Job id when the cost belongs to one project, otherwise null. */
  projectId: string | null;
  description: string;
  amount: number;
  status: "Pending approval" | "Approved" | "Paid";
  receipt?: string;
  createdBy: string;
  approvedBy?: string;
}

export interface Invoice {
  id: string;
  client: string;
  date: string;
  due: string;
  billed: number;
  /** Cash collected so far. Kept equal to the payments total when payments exist. */
  paid: number;
  /** Dated cash receipts; a negative amount is a refund. */
  payments?: { id: string; date: string; amount: number; note?: string; by?: string }[];
  /** Credit memos that lower what the customer owes without cash moving. */
  credits?: { id: string; date: string; amount: number; reason: string; by?: string }[];
  jobId?: string | null;
}

export interface Payable {
  id: string;
  vendor: string;
  date: string;
  due: string;
  amount: number;
  status: "Open" | "Scheduled" | "Paid";
}

export interface JobFinance {
  id: string;
  address: string;
  customer: string;
  contract: number;
  budget: number;
  actual: number;
  committed: number;
  costs: { materials: number; labor: number; commissions: number; changeOrders: number; expenses: number };
}

// ---------------------------------------------------------------- money rules

export function jobNumbers(job: JobFinance) {
  const projectedProfit = job.contract - job.actual - job.committed;
  const grossMargin = job.contract > 0 ? (projectedProfit / job.contract) * 100 : 0;
  return { projectedProfit, grossMargin };
}

/** A job is over budget once spent plus committed money passes the approved budget. */
export function isOverBudget(job: JobFinance) {
  return job.actual + job.committed > job.budget;
}

export function overBudgetJobs(jobs: JobFinance[]) {
  return jobs.filter(isOverBudget);
}

/**
 * The same cost should never be entered twice, no matter which screen it came
 * from: same job, same amount, same date and the same description is a duplicate.
 */
export function findDuplicateExpense(list: Expense[], candidate: { date: string; amount: number; description: string; projectId: string | null }) {
  const description = candidate.description.trim().toLowerCase();
  return list.find(
    (e) =>
      e.date === candidate.date &&
      e.amount === candidate.amount &&
      e.projectId === candidate.projectId &&
      e.description.trim().toLowerCase() === description,
  );
}

/** Money only moves after an owner signs off — nothing here pays itself. */
export function canApprove(role: Role) {
  return role === "owner";
}

/** Pay rates and what people are owed: owner and office manager. Approvals stay owner-only. */
export function canSeePayroll(role: Role) {
  return role === "owner" || role === "office";
}

// ---------------------------------------------------------------- sales rep pay

export interface RepDeal {
  jobId: string; rep: string; customer: string; address: string; contract: number;
  /** Paid = commission sent; Owed = job sold, commission not paid yet; Pending = not sold/closed yet. */
  status: "Paid" | "Owed" | "Pending";
  paidOn?: string;
}

/** Commission in dollars, rounded to cents. `rate` is a percent. */
export function commissionFor(contract: number, rate: number) {
  return Math.round(contract * rate) / 100;
}

/** Next months' revenue, continuing the average month-to-month change of the history. */
export function projectRevenue(history: number[], months: number) {
  if (history.length < 2) return Array(months).fill(history[0] ?? 0) as number[];
  const step = (history[history.length - 1]! - history[0]!) / (history.length - 1);
  return Array.from({ length: months }, (_, i) => Math.max(0, Math.round(history[history.length - 1]! + step * (i + 1))));
}

/** Office managers run the books; everyone else sees their own slice. */
export function canSeeAccounting(role: Role) {
  return role === "owner" || role === "office";
}

/**
 * Headline numbers from saved records only. Invoiced revenue (net of credits) is kept apart from
 * cash collected; approved-but-unpaid costs are liabilities, not cash spent. All values rounded to cents.
 */
export function totals(expenseList: Expense[], invoiceList: Invoice[]) {
  const s = bookSummary(expenseList, invoiceList);
  return {
    revenue: s.netInvoiced,
    invoicedGross: s.invoiced,
    credits: s.credits,
    collected: s.collected,
    expenses: s.costsBooked,
    expensesPaid: s.costsPaid,
    approvedUnpaid: s.costsOwed,
    pending: s.costsPending,
    profit: s.accrualMargin,
    outstanding: s.receivable,
    collectionRate: s.netInvoiced > 0 ? r2((s.collected / s.netInvoiced) * 100) : 0,
  };
}

export function financialAlerts(expenseList: Expense[], invoiceList: Invoice[], jobs: JobFinance[], today: string) {
  const alerts: { level: "warn" | "danger"; text: string }[] = [];
  const overdue = invoiceList.filter((i) => invoiceBalance(i) > 0 && i.due < today);
  if (overdue.length) alerts.push({ level: "danger", text: `${overdue.length} invoice${overdue.length === 1 ? "" : "s"} are overdue.` });
  const t = totals(expenseList, invoiceList);
  if (t.revenue > 0 && t.outstanding / t.revenue > 0.4) alerts.push({ level: "warn", text: "Outstanding receivables exceed 40% of billed amount." });
  for (const j of overBudgetJobs(jobs)) {
    const { projectedProfit } = jobNumbers(j);
    alerts.push({ level: "danger", text: `${j.address} is over its approved budget (projected profit $${projectedProfit.toLocaleString()}).` });
  }
  const pending = expenseList.filter((e) => e.status === "Pending approval");
  if (pending.length) alerts.push({ level: "warn", text: `${pending.length} payment${pending.length === 1 ? "" : "s"} waiting for approval.` });
  return alerts;
}

export const money = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function csv(rows: Record<string, string | number>[]) {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]!);
  const escape = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  return [headers.join(","), ...rows.map((r) => headers.map((h) => escape(r[h] ?? "")).join(","))].join("\n");
}

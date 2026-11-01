// Demo data and the money rules for the Financial & Workforce Command Center.
// Everything here is fictional sample data for the prototype.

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
  paid: number;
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

export const people: Person[] = [
  { id: "P-1", name: "Arturo Alvarez", kind: "Crew", comp: "hourly", rate: 24, owed: 11700, status: "Active", crew: "Crew Bravo" },
  { id: "P-2", name: "Dana Whitfield", kind: "Sales rep", comp: "commission", rate: 8, owed: 1704, status: "Active", pendingChange: "Commission 8% → 9%" },
  { id: "P-3", name: "Marcus Lee", kind: "Crew", comp: "per square", rate: 48, owed: 2304, status: "Active", crew: "Crew Alpha" },
  { id: "P-4", name: "Priya Nair", kind: "Employee", comp: "daily", rate: 320, owed: 3200, status: "Active" },
  { id: "P-5", name: "Apex Commercial", kind: "Subcontractor", comp: "per job", rate: 12400, owed: 12400, status: "Active", pendingChange: "Add $900 mobilization fee", crew: "Sub: Apex Commercial" },
  { id: "P-6", name: "Kyle Henderson", kind: "Sales rep", comp: "commission", rate: 6, owed: 0, status: "On leave" },
];

export const expenses: Expense[] = [
  { id: "E-1", date: "2026-09-06", category: "Labor", projectId: null, description: "Payroll: Arturo Alvarez - September 2026 Payroll", amount: 11700, status: "Paid", createdBy: "Priya Nair", approvedBy: "Owner" },
  { id: "E-2", date: "2026-08-10", category: "Labor", projectId: null, description: "Crew day - gutter reset", amount: 545, status: "Paid", createdBy: "Priya Nair", approvedBy: "Owner" },
  { id: "E-3", date: "2026-11-02", category: "Materials", projectId: "J-2207", description: "Architectural shingles + underlayment", amount: 6420, status: "Pending approval", createdBy: "Office" },
  { id: "E-4", date: "2026-11-04", category: "Fuel", projectId: "J-2206", description: "Truck fuel - two weeks", amount: 388, status: "Pending approval", createdBy: "Office" },
  { id: "E-5", date: "2026-11-05", category: "Equipment", projectId: "J-2205", description: "TPO welding machine rental", amount: 1150, status: "Pending approval", createdBy: "Office" },
];

export const invoices: Invoice[] = [
  { id: "INV-1041", client: "Grace Okafor", date: "2026-10-06", due: "2026-10-21", billed: 8200, paid: 0 },
  { id: "INV-1042", client: "Westfield Plaza", date: "2026-10-12", due: "2026-10-27", billed: 6400, paid: 0 },
  { id: "INV-1043", client: "Luis Moreno", date: "2026-10-18", due: "2026-10-31", billed: 3996.03, paid: 0 },
];

export const payables: Payable[] = [
  { id: "AP-201", vendor: "Saddleback Roofing Supply", date: "2026-11-01", due: "2026-11-16", amount: 6420, status: "Open" },
  { id: "AP-202", vendor: "Apex Commercial", date: "2026-11-03", due: "2026-11-18", amount: 12400, status: "Scheduled" },
  { id: "AP-203", vendor: "Hail Stop Equipment", date: "2026-11-05", due: "2026-11-20", amount: 1150, status: "Open" },
];

export const jobFinances: JobFinance[] = [
  {
    id: "J-2207", address: "305 Pine Hollow Rd, Wylie", customer: "Grace Okafor", contract: 21300, budget: 15800, actual: 11720, committed: 6420,
    costs: { materials: 6420, labor: 4300, commissions: 1704, changeOrders: 0, expenses: 388 },
  },
  {
    id: "J-2206", address: "14 Oak Trail, Prosper", customer: "Kyle Henderson", contract: 19950, budget: 14200, actual: 6100, committed: 2400,
    costs: { materials: 3800, labor: 1900, commissions: 1197, changeOrders: 0, expenses: 203 },
  },
  {
    id: "J-2205", address: "880 Market Pl, Plano", customer: "Westfield Plaza", contract: 112400, budget: 84000, actual: 71200, committed: 18600,
    costs: { materials: 41000, labor: 21000, commissions: 6744, changeOrders: 2600, expenses: 856 },
  },
];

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

/** The sales rep this demo signs in as when "Viewing as: Sales rep". */
export const CURRENT_REP = "Dana Whitfield";

export interface RepDeal {
  jobId: string;
  rep: string;
  customer: string;
  address: string;
  contract: number;
  /** Paid = commission sent; Owed = job sold, commission not paid yet; Pending = not sold/closed yet. */
  status: "Paid" | "Owed" | "Pending";
  paidOn?: string;
}

export const repDeals: RepDeal[] = [
  { jobId: "J-2203", rep: "Dana Whitfield", customer: "Priya Nair", address: "220 Elm Creek, Frisco", contract: 18200, status: "Paid", paidOn: "2026-10-15" },
  { jobId: "J-2204", rep: "Dana Whitfield", customer: "Luis Moreno", address: "51 Sunset Ave, Allen", contract: 7600, status: "Paid", paidOn: "2026-10-25" },
  { jobId: "J-2207", rep: "Dana Whitfield", customer: "Grace Okafor", address: "305 Pine Hollow Rd, Wylie", contract: 21300, status: "Owed" },
  { jobId: "J-2202", rep: "Dana Whitfield", customer: "Oakmont HOA", address: "Building C, McKinney", contract: 204000, status: "Pending" },
  { jobId: "J-2206", rep: "Kyle Henderson", customer: "Kyle Henderson", address: "14 Oak Trail, Prosper", contract: 19950, status: "Owed" },
];

/** Commission in dollars, rounded to cents. `rate` is a percent. */
export function commissionFor(contract: number, rate: number) {
  return Math.round(contract * rate) / 100;
}

/** A rep's own pay: only their deals, split into paid, owed and still-pending. */
export function repPay(rep: string, rate: number, deals: RepDeal[]) {
  const mine = deals.filter((d) => d.rep === rep);
  const sum = (s: RepDeal["status"]) => mine.filter((d) => d.status === s).reduce((t, d) => t + commissionFor(d.contract, rate), 0);
  return { deals: mine, paid: sum("Paid"), owed: sum("Owed"), pending: sum("Pending") };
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

/** Only approved or paid costs count as booked money; pending ones are not spent yet. */
export function totals(expenseList: Expense[], invoiceList: Invoice[]) {
  const revenue = invoiceList.reduce((s, i) => s + i.billed, 0);
  const collected = invoiceList.reduce((s, i) => s + i.paid, 0);
  const spent = expenseList.filter((e) => e.status !== "Pending approval").reduce((s, e) => s + e.amount, 0);
  const pending = expenseList.filter((e) => e.status === "Pending approval").reduce((s, e) => s + e.amount, 0);
  const outstanding = revenue - collected;
  return {
    revenue,
    expenses: spent,
    pending,
    profit: revenue - spent,
    outstanding,
    collectionRate: revenue > 0 ? (collected / revenue) * 100 : 0,
  };
}

export function financialAlerts(expenseList: Expense[], invoiceList: Invoice[], jobs: JobFinance[], today = "2026-11-01") {
  const alerts: { level: "warn" | "danger"; text: string }[] = [];
  const overdue = invoiceList.filter((i) => i.paid < i.billed && i.due < today);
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

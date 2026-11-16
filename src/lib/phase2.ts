// Phase 2 rules: earnings, briefings, job profit, scheduling, storm campaigns,
// customer progress and purchasing. All sample records are fictional demo data.
import { money } from "@/lib/finance-data";
import { greetingLabel, greetingPeriodForHour, type GreetingPeriod } from "@/lib/greeting";

export const TODAY = "2026-11-01";

// ============================================================ 1. Earnings
export type CommissionMethod = "pct_contract" | "pct_profit" | "fixed" | "tiered" | "pct_collected";
export const METHOD_LABEL: Record<CommissionMethod, string> = {
  pct_contract: "% of contract", pct_profit: "% of gross profit", fixed: "Fixed per job", tiered: "Tiered", pct_collected: "% of collected",
};
export interface Tier { upTo: number | null; rate: number }
/** Rules are copied onto each commission when it is earned, so later setting changes never rewrite it. */
export interface CommissionRule { method: CommissionMethod; rate: number; fixed?: number; tiers?: Tier[] }
export type ApprovalStatus = "Projected" | "Earned" | "Approved" | "Paid";
export interface Adjustment { at: string; by: string; amount: number; note: string }
export interface Dispute { reason: string; notes: string; submitted: string; response?: string; status: "Open" | "Resolved" | "Rejected" }
export interface Commission {
  id: string; jobId: string; rep: string; customer: string; address: string;
  contract: number; grossProfit: number; collected: number; signedOn: string | null;
  rule: CommissionRule; status: ApprovalStatus; paidOn?: string;
  adjustments: Adjustment[]; dispute?: Dispute;
}

export function tieredAmount(contract: number, tiers: Tier[]) {
  let left = contract, floor = 0, total = 0;
  for (const t of tiers) {
    const cap = t.upTo ?? Infinity;
    const slice = Math.max(0, Math.min(left, cap - floor));
    total += (slice * t.rate) / 100;
    left -= slice; floor = cap;
    if (left <= 0) break;
  }
  return Math.round(total * 100) / 100;
}

export function calcCommission(c: Pick<Commission, "contract" | "grossProfit" | "collected" | "rule">) {
  const r = c.rule;
  const pct = (base: number) => Math.round(base * r.rate) / 100;
  const base =
    r.method === "pct_contract" ? pct(c.contract)
    : r.method === "pct_profit" ? pct(Math.max(0, c.grossProfit))
    : r.method === "pct_collected" ? pct(c.collected)
    : r.method === "fixed" ? r.fixed ?? 0
    : tieredAmount(c.contract, r.tiers ?? []);
  return base;
}
export const commissionTotal = (c: Commission) => calcCommission(c) + c.adjustments.reduce((t, a) => t + a.amount, 0);

export function earningsSummary(list: Commission[], rep: string, opts: { from?: string; to?: string; leadsAssigned: number; goal: number }) {
  const inRange = (d: string | null | undefined) => !!d && (!opts.from || d >= opts.from) && (!opts.to || d <= opts.to);
  const mine = list.filter((c) => c.rep === rep);
  const sum = (s: ApprovalStatus) => mine.filter((c) => c.status === s).reduce((t, c) => t + commissionTotal(c), 0);
  const signed = mine.filter((c) => c.signedOn && inRange(c.signedOn));
  const totalSales = signed.reduce((t, c) => t + c.contract, 0);
  const year = TODAY.slice(0, 4);
  const month = TODAY.slice(0, 7);
  return {
    projected: sum("Projected"), earned: sum("Earned"), approved: sum("Approved"), paid: sum("Paid"),
    thisMonth: mine.filter((c) => c.status !== "Projected" && c.signedOn?.startsWith(month)).reduce((t, c) => t + commissionTotal(c), 0),
    ytd: mine.filter((c) => c.status === "Paid" && c.paidOn?.startsWith(year)).reduce((t, c) => t + commissionTotal(c), 0),
    totalSales, contracts: signed.length,
    avgContract: signed.length ? totalSales / signed.length : 0,
    conversion: opts.leadsAssigned > 0 ? (signed.length / opts.leadsAssigned) * 100 : 0,
    goalProgress: opts.goal > 0 ? Math.min(100, (totalSales / opts.goal) * 100) : 0,
  };
}

/** Only an owner or office manager can approve adjustments or resolve disputes. */
export const canAdjustPay = (role: string) => role === "owner" || role === "office";

const dana: CommissionRule = { method: "pct_contract", rate: 8 };
export const commissionSeed: Commission[] = [
  { id: "C-1", jobId: "J-2203", rep: "Dana Whitfield", customer: "Priya Nair", address: "220 Elm Creek, Frisco", contract: 18200, grossProfit: 6100, collected: 18200, signedOn: "2026-09-28", rule: dana, status: "Paid", paidOn: "2026-10-15", adjustments: [] },
  { id: "C-2", jobId: "J-2204", rep: "Dana Whitfield", customer: "Luis Moreno", address: "51 Sunset Ave, Allen", contract: 7600, grossProfit: 2500, collected: 7600, signedOn: "2026-10-09", rule: dana, status: "Paid", paidOn: "2026-10-25", adjustments: [] },
  { id: "C-3", jobId: "J-2207", rep: "Dana Whitfield", customer: "Grace Okafor", address: "305 Pine Hollow Rd, Wylie", contract: 21300, grossProfit: 3160, collected: 0, signedOn: "2026-11-01", rule: dana, status: "Earned", adjustments: [] },
  { id: "C-4", jobId: "J-2202", rep: "Dana Whitfield", customer: "Oakmont HOA", address: "Building C, McKinney", contract: 204000, grossProfit: 61000, collected: 0, signedOn: null, rule: { method: "tiered", rate: 0, tiers: [{ upTo: 100000, rate: 8 }, { upTo: null, rate: 6 }] }, status: "Projected", adjustments: [] },
  { id: "C-5", jobId: "J-2206", rep: "Kyle Henderson", customer: "Kyle Henderson", address: "14 Oak Trail, Prosper", contract: 19950, grossProfit: 11450, collected: 0, signedOn: "2026-10-20", rule: { method: "pct_contract", rate: 6 }, status: "Approved", adjustments: [] },
];
/** Exact fictional seed fingerprints only. Live companies hide these legacy rows; nothing is deleted. */
export function isCommissionSeedRecord(row: Commission) {
  return commissionSeed.some((seed) => row.jobId === seed.jobId && row.rep === seed.rep && row.customer === seed.customer && row.address === seed.address && row.contract === seed.contract && row.grossProfit === seed.grossProfit);
}

export const REP_GOAL = 75000;
export const REP_LEADS_ASSIGNED = 9;
export const repActivity = { followUpsDue: 3, appointments: 2, inspections: 4, proposalsSent: 5 };

// ============================================================ 2. Briefing
export interface BriefItem { id: string; text: string; link: string }
export interface BriefData {
  newLeads: number; activeJobs: number; overdueInvoices: number; overBudget: string[];
  deliveriesToday: number; stormHits: number; overdueFollowUps: number; payrollPending: number;
  messagesWaiting: number; docsAwaiting: number; jobsToday: number; inspections: number;
  repOwed: number; repPending: number; goalPct: number; proposalsAwaiting: number;
}
export function buildBriefing(role: string, d: BriefData, period: GreetingPeriod = greetingPeriodForHour(new Date().getHours())): { greeting: string; items: BriefItem[] } {
  const items: BriefItem[] = [];
  const add = (ok: unknown, id: string, text: string, link: string) => { if (ok) items.push({ id, text, link }); };
  if (role === "sales") {
    add(d.overdueFollowUps, "fu", `${d.overdueFollowUps} follow-up(s) overdue`, "/dashboard/leads");
    add(d.proposalsAwaiting, "prop", `${d.proposalsAwaiting} proposal(s) awaiting signature`, "/dashboard/proposals");
    add(d.repOwed || d.repPending, "pay", `${money(d.repOwed)} earned, ${money(d.repPending)} projected commission`, "/dashboard/accounting");
    add(true, "goal", `Monthly goal ${d.goalPct.toFixed(0)}% reached`, "/dashboard/accounting");
    add(d.stormHits, "storm", `${d.stormHits} lead(s) hit by recent hail`, "/dashboard/storm");
  } else if (role === "pm") {
    add(d.jobsToday, "jobs", `${d.jobsToday} job(s) scheduled today`, "/dashboard/production");
    add(d.deliveriesToday, "del", `${d.deliveriesToday} material delivery(ies) today`, "/dashboard/purchasing");
    add(d.inspections, "insp", `${d.inspections} upcoming inspection(s)`, "/dashboard/production");
    add(d.overBudget.length, "budget", `Budget exception: ${d.overBudget.join(", ")}`, "/dashboard/job-profit");
  } else if (role === "office") {
    add(d.messagesWaiting, "msg", `${d.messagesWaiting} customer message(s) awaiting reply`, "/dashboard/chat");
    add(d.docsAwaiting, "docs", `${d.docsAwaiting} document(s) awaiting signature`, "/dashboard/agreements");
    add(d.overdueInvoices, "inv", `${d.overdueInvoices} invoice(s) overdue`, "/dashboard/accounting");
    add(d.payrollPending, "payroll", `${d.payrollPending} payroll approval(s) pending`, "/dashboard/accounting");
  } else {
    add(d.newLeads, "leads", `${d.newLeads} new lead(s)`, "/dashboard/leads");
    add(d.overdueInvoices, "inv", `${d.overdueInvoices} overdue invoice(s)`, "/dashboard/accounting");
    add(d.overBudget.length, "budget", `${d.overBudget.length} job(s) over budget: ${d.overBudget.join(", ")}`, "/dashboard/job-profit");
    add(d.deliveriesToday, "del", `${d.deliveriesToday} material delivery(ies) today`, "/dashboard/purchasing");
    add(d.stormHits, "storm", `${d.stormHits} storm opportunity(ies)`, "/dashboard/storm");
    add(d.payrollPending, "payroll", `${d.payrollPending} payroll change(s) need approval`, "/dashboard/accounting");
  }
  const greeting = role === "owner" || !role
    ? `${greetingLabel(period)}. You have ${d.activeJobs} active jobs, ${d.newLeads} new leads and ${d.overdueInvoices} overdue invoices.`
    : `${greetingLabel(period)}. ${items.length} item(s) need your attention today.`;
  return { greeting, items };
}

// ============================================================ 3. Job profit
export interface JobCost {
  id: string; address: string; customer: string; original: number; changeOrders: number; changeOrdersBilled: number;
  estMaterials: number; actMaterials: number; estLabor: number; actLabor: number;
  subs: number; subInvoiceReceived: boolean; commissions: number; permits: number;
  committed: number; remaining: number; budget: number; invoiced: number; collected: number;
}
export function jobProfit(j: JobCost) {
  const current = j.original + j.changeOrders;
  const actual = j.actMaterials + j.actLabor + j.subs + j.commissions + j.permits;
  const forecastTotal = actual + j.committed + j.remaining;
  const profit = current - forecastTotal;
  const margin = current > 0 ? (profit / current) * 100 : null;
  return { current, actual, forecastTotal, profit, margin, outstanding: j.invoiced - j.collected, budgetUsed: j.budget > 0 ? ((actual + j.committed) / j.budget) * 100 : null };
}
export interface Thresholds { warn: number; critical: number; targetMargin: number }
export const DEFAULT_THRESHOLDS: Thresholds = { warn: 80, critical: 95, targetMargin: 25 };
export function budgetAlerts(j: JobCost, t: Thresholds) {
  const p = jobProfit(j), out: { level: "warn" | "critical"; text: string }[] = [];
  if (p.budgetUsed !== null) {
    if (p.budgetUsed > 100) out.push({ level: "critical", text: `Costs exceed approved budget (${p.budgetUsed.toFixed(0)}%)` });
    else if (p.budgetUsed >= t.critical) out.push({ level: "critical", text: `Reached ${t.critical}% of budget` });
    else if (p.budgetUsed >= t.warn) out.push({ level: "warn", text: `Reached ${t.warn}% of budget` });
  }
  if (p.margin !== null && p.margin < t.targetMargin) out.push({ level: "warn", text: `Margin ${p.margin.toFixed(1)}% below ${t.targetMargin}% target` });
  if (j.actMaterials > j.estMaterials) out.push({ level: "warn", text: `Materials ${money(j.actMaterials - j.estMaterials)} over estimate` });
  if (j.actLabor > j.estLabor) out.push({ level: "warn", text: `Labor ${money(j.actLabor - j.estLabor)} over estimate` });
  return out;
}
export function profitTips(j: JobCost) {
  const tips: string[] = [];
  if (j.changeOrders > j.changeOrdersBilled) tips.push(`${money(j.changeOrders - j.changeOrdersBilled)} in approved change orders not yet billed.`);
  if (j.subs > 0 && !j.subInvoiceReceived) tips.push("Subcontractor invoice missing — costs may be understated.");
  if (j.invoiced - j.collected > 0) tips.push(`${money(j.invoiced - j.collected)} still owed by the customer.`);
  if (j.estLabor > 0 && j.actLabor / j.estLabor > 1.1) tips.push(`Labor running ${((j.actLabor / j.estLabor - 1) * 100).toFixed(0)}% over estimate.`);
  return tips;
}
export const jobCostSeed: JobCost[] = [
  { id: "J-2207", address: "305 Pine Hollow Rd, Wylie", customer: "Grace Okafor", original: 21300, changeOrders: 0, changeOrdersBilled: 0, estMaterials: 6000, actMaterials: 6420, estLabor: 4500, actLabor: 4300, subs: 0, subInvoiceReceived: true, commissions: 1704, permits: 388, committed: 3300, remaining: 900, budget: 15800, invoiced: 8200, collected: 0 },
  { id: "J-2206", address: "14 Oak Trail, Prosper", customer: "Kyle Henderson", original: 19950, changeOrders: 0, changeOrdersBilled: 0, estMaterials: 5200, actMaterials: 3800, estLabor: 3000, actLabor: 1900, subs: 0, subInvoiceReceived: true, commissions: 1197, permits: 203, committed: 2400, remaining: 2500, budget: 14200, invoiced: 0, collected: 0 },
  { id: "J-2205", address: "880 Market Pl, Plano", customer: "Westfield Plaza", original: 109800, changeOrders: 2600, changeOrdersBilled: 0, estMaterials: 38000, actMaterials: 41000, estLabor: 18000, actLabor: 21000, subs: 12400, subInvoiceReceived: false, commissions: 6744, permits: 856, committed: 6200, remaining: 3000, budget: 84000, invoiced: 6400, collected: 0 },
];

// ============================================================ 4. Scheduling
export type EventKind = "Install" | "Inspection" | "Delivery" | "Subcontractor" | "Milestone" | "QC";
export interface SchedEvent { id: string; jobId: string; kind: EventKind; date: string; crew?: string; orderConfirmed?: boolean; approved?: boolean; note: string }
export interface Conflict { ids: string[]; text: string }
export function detectConflicts(events: SchedEvent[], crews: string[]): Conflict[] {
  const out: Conflict[] = [];
  const work = events.filter((e) => e.crew);
  for (let i = 0; i < work.length; i++) for (let k = i + 1; k < work.length; k++) {
    const a = work[i]!, b = work[k]!;
    if (a.crew === b.crew && a.date === b.date) out.push({ ids: [a.id, b.id], text: `${a.crew} double-booked on ${a.date} (${a.jobId} and ${b.jobId})` });
  }
  for (const e of events) {
    if (e.crew && !crews.includes(e.crew)) out.push({ ids: [e.id], text: `${e.crew} is not available for ${e.jobId}` });
    if (e.kind === "Install") {
      const del = events.find((d) => d.kind === "Delivery" && d.jobId === e.jobId);
      if (!del) out.push({ ids: [e.id], text: `${e.jobId} install has no material delivery scheduled` });
      else {
        if (del.date > e.date) out.push({ ids: [e.id, del.id], text: `${e.jobId} materials arrive ${del.date}, after install ${e.date}` });
        if (!del.orderConfirmed) out.push({ ids: [del.id], text: `${e.jobId} material order not confirmed` });
      }
      if (e.approved === false) out.push({ ids: [e.id], text: `${e.jobId} is missing required approval` });
    }
  }
  return out;
}
export const CREWS = ["Crew Alpha", "Crew Bravo", "Sub: Apex Commercial"];
export const scheduleSeed: SchedEvent[] = [
  { id: "S-1", jobId: "J-2207", kind: "Delivery", date: "2026-11-03", orderConfirmed: true, note: "ABC Supply — shingles" },
  { id: "S-2", jobId: "J-2207", kind: "Install", date: "2026-11-04", crew: "Crew Bravo", approved: true, note: "Tear-off and install" },
  { id: "S-3", jobId: "J-2206", kind: "Delivery", date: "2026-11-05", orderConfirmed: false, note: "SRS — shingles" },
  { id: "S-4", jobId: "J-2206", kind: "Install", date: "2026-11-04", crew: "Crew Bravo", approved: true, note: "Full replacement" },
  { id: "S-5", jobId: "J-2205", kind: "Subcontractor", date: "2026-11-06", crew: "Sub: Apex Commercial", note: "TPO membrane" },
  { id: "S-6", jobId: "J-2202", kind: "Inspection", date: "2026-11-02", note: "HOA adjuster meeting" },
  { id: "S-7", jobId: "J-2205", kind: "QC", date: "2026-11-09", note: "Quality-control walk" },
];

// ============================================================ 5. Storm campaigns
export interface Campaign {
  id: string; name: string; stormDate: string; territory: string; reps: string[];
  canvassed: number; contacts: number; leads: number; inspections: number; proposals: number; contracts: number;
  contractValue: number; collected: number; expenses: number | null; grossProfit: number | null;
}
export function campaignStats(c: Campaign) {
  const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : 0);
  const roi = c.expenses && c.expenses > 0 && c.grossProfit !== null ? ((c.grossProfit - c.expenses) / c.expenses) * 100 : null;
  return { leadToInspection: pct(c.inspections, c.leads), inspectionToContract: pct(c.contracts, c.inspections), avgContract: c.contracts ? c.contractValue / c.contracts : 0, roi };
}
export const campaignSeed: Campaign[] = [
  { id: "SC-1", name: "Frisco hail — Oct 12", stormDate: "2026-10-12", territory: "Frisco / Little Elm", reps: ["Dana Whitfield", "Kyle Henderson"], canvassed: 420, contacts: 168, leads: 41, inspections: 22, proposals: 15, contracts: 7, contractValue: 118400, collected: 25800, expenses: 6200, grossProfit: 38900 },
  { id: "SC-2", name: "Plano wind — Oct 28", stormDate: "2026-10-28", territory: "Plano East", reps: ["Dana Whitfield"], canvassed: 150, contacts: 52, leads: 12, inspections: 5, proposals: 2, contracts: 0, contractValue: 0, collected: 0, expenses: null, grossProfit: null },
];

// ============================================================ 6. Customer progress
export const MILESTONES = ["Inspection scheduled", "Inspection completed", "Estimate prepared", "Proposal approved", "Materials ordered", "Installation scheduled", "Work in progress", "Quality-control review", "Work completed", "Final payment and closeout"];
export interface CustomerJob { jobId: string; customer: string; address: string; reached: number; share: { documents: boolean; invoices: boolean; appointments: boolean } }
export const customerJobSeed: CustomerJob[] = [
  { jobId: "J-2207", customer: "Grace Okafor", address: "305 Pine Hollow Rd, Wylie", reached: 6, share: { documents: true, invoices: true, appointments: true } },
  { jobId: "J-2206", customer: "Kyle Henderson", address: "14 Oak Trail, Prosper", reached: 4, share: { documents: true, invoices: false, appointments: true } },
  { jobId: "J-2205", customer: "Westfield Plaza", address: "880 Market Pl, Plano", reached: 7, share: { documents: false, invoices: true, appointments: true } },
];
/** What a customer may see. Internal costs, margins and commissions are never part of it. */
export function customerView(j: CustomerJob) {
  return { jobId: j.jobId, address: j.address, milestones: MILESTONES.map((m, i) => ({ name: m, done: i < j.reached, current: i === j.reached })), ...j.share };
}

// ============================================================ 7. Purchasing
export interface PurchaseOrder { id: string; jobId: string; supplier: string; items: string; estimate: number; ordered: number; status: "Draft" | "Ordered" | "Confirmed" | "Delivered" | "Delayed"; delivery: string }
export const poSeed: PurchaseOrder[] = [
  { id: "PO-501", jobId: "J-2207", supplier: "ABC Supply", items: "32 sq architectural shingles, underlayment", estimate: 6000, ordered: 6420, status: "Confirmed", delivery: "2026-11-03" },
  { id: "PO-502", jobId: "J-2206", supplier: "SRS", items: "28 sq shingles, ridge cap", estimate: 5200, ordered: 3800, status: "Ordered", delivery: "2026-11-05" },
  { id: "PO-503", jobId: "J-2205", supplier: "QXO", items: "TPO membrane 60mil, adhesive", estimate: 38000, ordered: 41000, status: "Delayed", delivery: "2026-11-07" },
];
export function purchasingSummary(list: PurchaseOrder[]) {
  const bySupplier: Record<string, { spend: number; orders: number; variance: number }> = {};
  for (const p of list) {
    const s = (bySupplier[p.supplier] ??= { spend: 0, orders: 0, variance: 0 });
    s.spend += p.ordered; s.orders++; s.variance += p.ordered - p.estimate;
  }
  return { total: list.reduce((t, p) => t + p.ordered, 0), overEstimate: list.filter((p) => p.ordered > p.estimate), bySupplier };
}

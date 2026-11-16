import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AlertTriangle, Download, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { demoPageMeta } from "@/lib/page-meta";
import {
  EXPENSE_CATEGORIES, csv, canApprove, canSeeAccounting, canSeePayroll, financialAlerts, findDuplicateExpense,
  jobNumbers, isOverBudget, money, 
  totals, CURRENT_REP, repDeals, repPay, commissionFor, projectRevenue,
  type Expense, type ExpenseCategory, type Invoice, type JobFinance, type Payable, type Person, type Role,
} from "@/lib/finance-data";
import { suggestCategory } from "@/lib/finance-ai.functions";
import { useDashRole, usePerms } from "@/lib/dash-role";
import { EarningsCenter, CommissionReviews } from "@/components/app/EarningsCenter";
import { TaxCenter1099 } from "@/components/app/TaxCenter1099";
import { QuickBooksPanel } from "@/components/app/QuickBooksPanel";
import { Restricted } from "@/components/app/P2";
import { useCompany } from '@/lib/company';
import { useCompanyRecord } from '@/lib/company-records';
import { EMPTY_LEDGER, normalizeLedger, type Ledger } from '@/lib/stormy-finance';

export const Route = createFileRoute("/_authenticated/dashboard/accounting")({
  head: () => demoPageMeta("Accounting", "Company finances, workforce obligations and job profitability in one place."),
  component: AccountingPage,
});

const TODAY = new Date().toISOString().slice(0, 10);
const PERIOD = new Date().toLocaleString("en-US", { month: "long", year: "numeric" });

type Audit = { at: string; who: string; action: string };

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function AccountingPage() {
  const shown = useDashRole();
  const perms = usePerms();
  const books = perms("accounting") !== "none";
  const reviews = perms("commissions", "approve") !== "none" || perms("commissions") === "company";
  if (!books && !reviews && perms("commissions") !== "none") return <EarningsCenter />;
  if (!books && !reviews) return <Restricted what="company books and payroll" />;
  const role: Role = shown === "owner" ? "owner" : "office";
  return (
    <div className="flex flex-col gap-4">
      {books && <Books role={role} payroll={perms("payroll") !== "none"} />}
      {reviews && <CommissionReviews role={role} />}
    </div>
  );
}

function Books({ role, payroll }: { role: Role; payroll: boolean }) {
  const { active } = useCompany();
  const companyId = active.companyId;
  const [rawLedger, setLedger] = useCompanyRecord<Ledger>("books", EMPTY_LEDGER);
  const ledger = useMemo(() => normalizeLedger(rawLedger), [rawLedger]);
  const lens = <K extends keyof Ledger>(k: K) => (v: Ledger[K] | ((prev: Ledger[K]) => Ledger[K])) =>
    setLedger((prev) => { const l = normalizeLedger(prev); return { ...l, [k]: typeof v === "function" ? (v as (p: Ledger[K]) => Ledger[K])(l[k]) : v }; });
  const { people, expenses, invoices, payables, jobs, audit } = ledger;
  const setPeople = lens("people"), setExpenses = lens("expenses"), setInvoices = lens("invoices"), setAudit = lens("audit");
  const [aiBusy, setAiBusy] = useState(false);
  const [receipts, setReceipts] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ date: TODAY, category: "Materials" as ExpenseCategory, projectId: "none", description: "", amount: "" });


  const t = useMemo(() => totals(expenses, invoices), [expenses, invoices]);
  const alerts = useMemo(() => financialAlerts(expenses, invoices, jobs, TODAY), [expenses, invoices, jobs]);
  const revenueByMonth = useMemo(() => {
    const byMonth = new Map<string, number>();
    invoices.forEach((invoice) => { if (invoice.date) byMonth.set(invoice.date.slice(0, 7), (byMonth.get(invoice.date.slice(0, 7)) ?? 0) + invoice.billed); });
    return [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-6).map(([month, value]) => ({ month, label: new Date(`${month}-02T00:00:00Z`).toLocaleString("en-US", { month: "short", timeZone: "UTC" }), value }));
  }, [invoices]);
  const pendingPayments = expenses.filter((e) => e.status === "Pending approval");

  const log = (action: string) => setAudit((prev) => [{ at: new Date().toISOString().slice(0, 16).replace("T", " "), who: role === "owner" ? "Owner" : `${role} user`, action }, ...prev]);

  const addExpense = () => {
    const amount = Number(form.amount);
    if (!form.description.trim() || !amount || amount <= 0) {
      toast.error("Add a description and an amount over zero.");
      return;
    }
    const projectId = form.projectId === "none" ? null : form.projectId;
    const dupe = findDuplicateExpense(expenses, { date: form.date, amount, description: form.description, projectId });
    if (dupe) {
      toast.error(`That cost is already in the ledger as ${dupe.id}. Not added twice.`);
      return;
    }
    const id = `E-${Date.now().toString().slice(-4)}`;
    setExpenses((prev) => [{ id, date: form.date, category: form.category, projectId, description: form.description.trim(), amount, status: "Pending approval", createdBy: role === "owner" ? "Owner" : `${role} user` }, ...prev]);
    log(`Recorded ${form.category} expense ${money(amount)}${projectId ? ` on ${projectId}` : ""}`);
    setForm({ ...form, description: "", amount: "" });
    toast.success("Expense recorded — waiting for approval");
  };

  const attachReceipt = (expenseId: string, file: File) => {
    if (!active.isSandbox) { toast.warning("Receipt file storage is not connected. The expense was not changed and the file was not saved."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      setReceipts((prev) => ({ ...prev, [expenseId]: String(reader.result) }));
      setExpenses((prev) => prev.map((e) => (e.id === expenseId ? { ...e, receipt: file.name } : e)));
      log(`Attached receipt ${file.name} to ${expenseId}`);
      toast.success("Sandbox receipt preview attached");
    };
    reader.readAsDataURL(file);
  };

  const approve = (e: Expense) => {
    if (!canApprove(role)) return;
    setExpenses((prev) => prev.map((x) => (x.id === e.id ? { ...x, status: "Approved", approvedBy: "Owner" } : x)));
    log(`Approved ${e.id} ${money(e.amount)}`);
    toast.success(`${e.id} approved`);
  };

  const pay = (e: Expense) => {
    if (!canApprove(role) || e.status !== "Approved") return;
    setExpenses((prev) => prev.map((x) => (x.id === e.id ? { ...x, status: "Paid" } : x)));
    log(`Paid ${e.id} ${money(e.amount)}`);
    toast.success(`${e.id} paid`);
  };

  const markPayablePaid = (p: Payable) => {
    if (!canApprove(role)) return;
    setLedger((prev) => { const l = normalizeLedger(prev); return { ...l,
      payables: l.payables.map((x) => (x.id === p.id ? { ...x, status: "Paid" } : x)),
      expenses: l.expenses.map((x) => (x.id === p.id.replace(/^AP-/, "PAY-") ? { ...x, status: "Paid" } : x)) }; });
    log(`Marked ${p.id} paid to ${p.vendor} ${money(p.amount)}`);
    toast.success(`${p.vendor} marked paid`);
  };

  const recordPayment = (inv: Invoice) => {
    if (!canApprove(role)) return;
    setInvoices((prev) => prev.map((x) => (x.id === inv.id ? { ...x, paid: x.billed } : x)));
    log(`Recorded payment ${money(inv.billed - inv.paid)} on ${inv.id}`);
    toast.success(`${inv.id} marked paid`);
  };

  /** Removes a pending pay change without leaving an undefined key behind. */
  const clearChange = (x: Person): Person => {
    const { pendingChange, ...rest } = x;
    void pendingChange;
    return rest;
  };

  const approveComp = (p: Person) => {
    if (!canApprove(role) || !p.pendingChange) return;
    setPeople((prev) => prev.map((x) => (x.id === p.id ? { ...clearChange(x), rate: x.comp === "commission" ? x.rate + 1 : x.rate + 50 } : x)));
    log(`Approved compensation change for ${p.name}`);
    toast.success(`${p.name}'s pay change approved`);
  };

  const declineComp = (p: Person) => {
    if (!canApprove(role) || !p.pendingChange) return;
    setPeople((prev) => prev.map((x) => (x.id === p.id ? clearChange(x) : x)));
    log(`Declined compensation change for ${p.name}`);
    toast(`${p.name}'s pay change declined`);
  };

  return (
    <Tabs defaultValue="overview" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-bold text-ink">Accounting Management</h2>
          <p className="mt-1 text-sm text-muted-foreground">Consolidated ledger, payroll, budgets and collections for your organization.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">Collection rate {t.collectionRate.toFixed(1)}%</Badge>
          <Badge variant="outline">Current period · {PERIOD}</Badge>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Revenue" value={money(t.revenue)} note="Billed this period" />
        <Kpi label="Expenses" value={money(t.expenses)} note={`${expenses.length} ledger entries`} />
        <Kpi label="Profit" value={money(t.profit)} note="Revenue minus expenses" />
        <Kpi label="Outstanding" value={money(t.outstanding)} note="Not yet collected" />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="rounded-lg border border-border bg-card p-4 lg:col-span-2">
          <p className="font-display text-sm font-bold text-ink">Financial alerts</p>
          <p className="text-xs text-muted-foreground">Items requiring management review</p>
          <ul className="mt-3 flex flex-col gap-2">
            {alerts.length === 0 && <li className="text-sm text-muted-foreground">Nothing needs your attention.</li>}
            {alerts.map((a) => (
              <li key={a.text} className="flex items-start gap-2 text-sm">
                <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${a.level === "danger" ? "text-destructive" : "text-warning"}`} />
                <span>{a.text}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="font-display text-sm font-bold text-ink">Quick actions</p>
          <div className="mt-3 flex flex-col gap-2">
            <Button size="sm" onClick={() => toast("Use the Record expense button in the Accounting tab")}><Plus className="h-3.5 w-3.5" /> Record expense</Button>
            <Button size="sm" variant="outline" onClick={() => toast(`${pendingPayments.length} payment${pendingPayments.length === 1 ? "" : "s"} waiting for approval`)}>Review {pendingPayments.length} payments</Button>
            <Button size="sm" variant="outline" onClick={() => download("expenses.csv", csv(expenses.map((e) => ({ date: e.date, category: e.category, project: e.projectId ?? "", description: e.description, amount: e.amount, status: e.status }))))}>
              <Download className="h-3.5 w-3.5" /> Export expenses
            </Button>
          </div>
        </div>
      </div>

      <TabsList className="w-fit">
        <TabsTrigger value="overview">Overview</TabsTrigger>
        <TabsTrigger value="workforce">Workforce</TabsTrigger>
        <TabsTrigger value="jobs">Job Finances</TabsTrigger>
        <TabsTrigger value="accounting">Accounting</TabsTrigger>
        {canSeeAccounting(role) && <TabsTrigger value="tax">1099 Center</TabsTrigger>}
        {canSeeAccounting(role) && <TabsTrigger value="quickbooks">QuickBooks</TabsTrigger>}
        {canSeeAccounting(role) && <TabsTrigger value="projections">Projections</TabsTrigger>}
      </TabsList>

      {canSeeAccounting(role) && (
        <TabsContent value="quickbooks" className="flex flex-col gap-3">
          <QuickBooksPanel />
        </TabsContent>
      )}

      {canSeeAccounting(role) && (
        <TabsContent value="tax" className="flex flex-col gap-3">
          <TaxCenter1099 ledger={ledger} />
        </TabsContent>
      )}

      {canSeeAccounting(role) && (
        <TabsContent value="projections" className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Kpi label="Expected collections" value={money(t.outstanding)} note="Open invoices still to come in" />
            <Kpi label="Projected job profit" value={money(jobs.reduce((s, j) => s + jobNumbers(j).projectedProfit, 0))} note="Active jobs once finished" />
            <Kpi label="Net cash next 30 days" value={money(t.outstanding - payables.filter((p) => p.status !== "Paid").reduce((s, p) => s + p.amount, 0))} note="Collections minus bills due" />
          </div>
          <section className="rounded-lg border border-border bg-card p-4">
            <p className="font-display text-sm font-bold text-ink">Revenue forecast</p>
            <p className="text-xs text-muted-foreground">Actual billed invoices from up to 6 saved months, plus a simple trend estimate only when history exists</p>
            <div className="mt-4 flex h-40 items-end gap-2">
              {revenueByMonth.length === 0 ? <p className="self-center text-sm text-muted-foreground">No invoice history yet. The forecast starts after you record invoices.</p> : (() => { const hist = revenueByMonth.map((row) => row.value); const next = hist.length >= 2 ? projectRevenue(hist, 3) : []; const all = [...revenueByMonth.map((row) => ({ v: row.value, label: row.label, f: false })), ...next.map((v, i) => ({ v, label: `+${i + 1} mo`, f: true }))]; const max = Math.max(...all.map((a) => a.v), 1); return all.map((a, i) => (
                <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <span className="text-[10px] text-muted-foreground">{money(a.v)}</span>
                  <div className={`w-full rounded-t ${a.f ? "border-2 border-dashed border-primary bg-primary/20" : "bg-primary/70"}`} style={{ height: `${Math.max(2, (a.v / max) * 100)}%` }} />
                  <span className="text-[10px] text-muted-foreground">{a.label}</span>
                </div>
              )); })()}
            </div>
          </section>
        </TabsContent>
      )}

      <TabsContent value="overview" className="grid gap-3 lg:grid-cols-2">
        <section className="rounded-lg border border-border bg-card p-4">
          <p className="font-display text-sm font-bold text-ink">Revenue performance</p>
          <p className="text-xs text-muted-foreground">Billed revenue by month</p>
          <div className="mt-4 flex h-40 items-end gap-2">
            {revenueByMonth.length === 0 ? <p className="self-center text-sm text-muted-foreground">No billed invoices recorded yet.</p> : revenueByMonth.map((row) => (
              <div key={row.month} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="text-[10px] text-muted-foreground">{money(row.value)}</span>
                <div className="w-full rounded-t bg-primary/70" style={{ height: `${Math.max(2, (row.value / Math.max(...revenueByMonth.map((item) => item.value), 1)) * 100)}%` }} />
                <span className="text-[10px] text-muted-foreground">{row.label}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="rounded-lg border border-border bg-card p-4">
          <p className="font-display text-sm font-bold text-ink">Cash collections</p>
          <p className="text-xs text-muted-foreground">Monthly payments received on invoices</p>
          <p className="mt-6 text-sm text-muted-foreground">No collection data available for this period.</p>
          <p className="mt-2 text-xs text-muted-foreground">Record a payment in the Accounting tab and it shows up here.</p>
        </section>
      </TabsContent>

      <TabsContent value="workforce" className="flex flex-col gap-3">
        {!payroll && (
          <p className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
            Pay rates and what people are owed are limited to the owner. You can still see who is on the team and what needs approving.
          </p>
        )}
        <div className="rounded-lg border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Pay structure</TableHead>
                {payroll && <TableHead>Owed this period</TableHead>}
                <TableHead>Status</TableHead>
                <TableHead>Pending approval</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {people.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell>{p.kind}</TableCell>
                  <TableCell>{payroll ? (p.comp === "commission" ? `${p.rate}% of booked` : p.comp === "per job" ? `$${p.rate.toLocaleString()} per job` : `$${p.rate}/${p.comp === "hourly" ? "hr" : p.comp === "daily" ? "day" : "square"}`) : "Restricted"}</TableCell>
                  {payroll && <TableCell>{money(p.owed)}</TableCell>}
                  <TableCell>{p.status}</TableCell>
                  <TableCell>
                    {p.pendingChange ? (
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-xs">{p.pendingChange}</span>
                        <Button size="sm" variant="outline" disabled={!canApprove(role)} onClick={() => approveComp(p)}>Approve</Button>
                        <Button size="sm" variant="ghost" disabled={!canApprove(role)} onClick={() => declineComp(p)}>Decline</Button>
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </TabsContent>

      <TabsContent value="jobs" className="flex flex-col gap-3">
        {jobs.map((j) => {
          const { projectedProfit, grossMargin } = jobNumbers(j);
          const over = isOverBudget(j);
          return (
            <section key={j.id} className={`rounded-lg border bg-card p-4 ${over ? "border-destructive" : "border-border"}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-display text-base font-bold text-ink">{j.address}</p>
                  <p className="text-xs text-muted-foreground">{j.id} · {j.customer}</p>
                </div>
                {over && <Badge variant="destructive">Over approved budget</Badge>}
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
                <Cell label="Contract" value={money(j.contract)} />
                <Cell label="Budget" value={money(j.budget)} />
                <Cell label="Actual costs" value={money(j.actual)} />
                <Cell label="Committed" value={money(j.committed)} />
                <Cell label="Projected profit" value={money(projectedProfit)} />
                <Cell label="Gross margin" value={`${grossMargin.toFixed(1)}%`} />
              </div>
              <div className="mt-3 grid gap-2 text-xs text-muted-foreground sm:grid-cols-5">
                <span>Materials {money(j.costs.materials)}</span>
                <span>Labor {money(j.costs.labor)}</span>
                <span>Commissions {money(j.costs.commissions)}</span>
                <span>Change orders {money(j.costs.changeOrders)}</span>
                <span>Expenses {money(j.costs.expenses)}</span>
              </div>
            </section>
          );
        })}
      </TabsContent>

      <TabsContent value="accounting" className="flex flex-col gap-4">
        {!canSeeAccounting(role) ? (
          <p className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
            The books are limited to the owner and office manager. Job profitability is on the Job Finances tab.
          </p>
        ) : (
          <>
            <section className="rounded-lg border border-border bg-card p-4">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="font-display text-sm font-bold text-ink">Expense ledger</p>
                  <p className="text-xs text-muted-foreground">Categorized operating costs and vendor payments · Booked {money(t.expenses)} · {money(t.pending)} waiting for approval</p>
                </div>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
                <Field label="Date"><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
                <Field label="Category">
                  <div className="flex gap-1">
                    <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v as ExpenseCategory })}>
                      <SelectTrigger className="flex-1"><SelectValue /></SelectTrigger>
                      <SelectContent>{EXPENSE_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                    </Select>
                    <Button size="sm" variant="outline" disabled={aiBusy} onClick={async () => {
                      if (!form.description.trim()) { toast.error("Describe the cost first, then ask for a category."); return; }
                      setAiBusy(true);
                      try {
                        const { category } = await suggestCategory({ data: { companyId,description: form.description } });
                        setForm((f) => ({ ...f, category }));
                        toast.success(`Suggested category: ${category}`);
                      } catch {
                        toast.error("The category suggestion did not come through. Pick one yourself.");
                      } finally {
                        setAiBusy(false);
                      }
                    }}>{aiBusy ? "Thinking…" : "Suggest"}</Button>
                  </div>
                </Field>
                <Field label="Project">
                  <Select value={form.projectId} onValueChange={(v) => setForm({ ...form, projectId: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No project</SelectItem>
                      {jobs.map((j) => <SelectItem key={j.id} value={j.id}>{j.id} · {j.address}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Description" className="lg:col-span-2"><Input value={form.description} placeholder="What was bought or paid" onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
                <Field label="Amount"><Input type="number" value={form.amount} placeholder="0.00" onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
              </div>
              <Button size="sm" className="mt-3" onClick={addExpense}><Plus className="h-3.5 w-3.5" /> Record expense</Button>
              <p className="mt-2 text-xs text-muted-foreground">New entries wait for the owner's approval before anything is paid.</p>

              <div className="mt-4 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Project</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Receipt</TableHead>
                      <TableHead>Approval</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {expenses.map((e) => (
                      <TableRow key={e.id}>
                        <TableCell>{e.date}</TableCell>
                        <TableCell>{e.category}</TableCell>
                        <TableCell>{e.projectId ?? "—"}</TableCell>
                        <TableCell className="max-w-64 truncate">{e.description}</TableCell>
                        <TableCell>{money(e.amount)}</TableCell>
                        <TableCell>{e.status}</TableCell>
                        <TableCell>
                          {e.receipt ? (
                            <span className="flex items-center gap-2">
                              {receipts[e.id] && <img src={receipts[e.id]} alt="" className="h-8 w-8 rounded object-cover" />}
                              <span className="text-xs text-muted-foreground">{e.receipt}</span>
                            </span>
                          ) : active.isSandbox ? (
                            <label className="cursor-pointer text-xs text-primary hover:underline">
                              Preview attachment
                              <input type="file" accept="image/*" className="sr-only" onChange={(ev) => { const f = ev.target.files?.[0]; if (f) attachReceipt(e.id, f); }} />
                            </label>
                          ) : <span className="text-xs text-muted-foreground">File storage not connected</span>}
                        </TableCell>
                        <TableCell>
                          <span className="flex items-center gap-1">
                            {e.status === "Pending approval" && <Button size="sm" variant="outline" disabled={!canApprove(role)} onClick={() => approve(e)}>Approve</Button>}
                            {e.status === "Approved" && <Button size="sm" disabled={!canApprove(role)} onClick={() => pay(e)}>Pay</Button>}
                            {e.status === "Paid" && <span className="text-xs text-muted-foreground">by {e.approvedBy ?? "Owner"}</span>}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </section>

            <div className="grid gap-3 lg:grid-cols-2">
              <section className="rounded-lg border border-border bg-card p-4">
                <p className="font-display text-sm font-bold text-ink">Accounts receivable & collections</p>
                <p className="text-xs text-muted-foreground">Invoices, what is overdue and what has been collected</p>
                <Table className="mt-3">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Invoice</TableHead>
                      <TableHead>Client</TableHead>
                      <TableHead>Due</TableHead>
                      <TableHead>Billed</TableHead>
                      <TableHead>Paid</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invoices.map((i) => (
                      <TableRow key={i.id}>
                        <TableCell className="font-medium">{i.id}</TableCell>
                        <TableCell>{i.client}</TableCell>
                        <TableCell>{i.due}</TableCell>
                        <TableCell>{money(i.billed)}</TableCell>
                        <TableCell>{money(i.paid)}</TableCell>
                        <TableCell>
                          <span className="flex flex-wrap items-center gap-2">
                            {i.paid >= i.billed ? <Badge variant="outline">Paid</Badge> : i.due < TODAY ? <Badge variant="destructive">Overdue</Badge> : <Badge variant="demo">Open</Badge>}
                            {i.paid < i.billed && <Button size="sm" variant="outline" disabled={!canApprove(role)} onClick={() => recordPayment(i)}>Record payment</Button>}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </section>

              <section className="rounded-lg border border-border bg-card p-4">
                <p className="font-display text-sm font-bold text-ink">Accounts payable</p>
                <p className="text-xs text-muted-foreground">What the company owes vendors</p>
                <Table className="mt-3">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Vendor</TableHead>
                      <TableHead>Due</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payables.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium">{p.vendor}</TableCell>
                        <TableCell>{p.due}</TableCell>
                        <TableCell>{money(p.amount)}</TableCell>
                        <TableCell>{p.status}{p.status !== "Paid" && canApprove(role) && <Button size="sm" variant="outline" className="ml-2 h-7" onClick={() => markPayablePaid(p)}>Mark paid</Button>}</TableCell>
                      </TableRow>
                    ))}
                    {!payables.length && <TableRow><TableCell colSpan={4} className="text-sm text-muted-foreground">No bills or payouts recorded yet.</TableCell></TableRow>}
                  </TableBody>
                </Table>
                <p className="mt-2 text-xs text-muted-foreground">Mark a payout paid only after you have paid it outside StormBuddy. Payments are scheduled here but never sent automatically.</p>
              </section>
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              <section className="rounded-lg border border-border bg-card p-4">
                <p className="font-display text-sm font-bold text-ink">Exports</p>
                <p className="text-xs text-muted-foreground">Download what your accountant needs</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => download("expenses.csv", csv(expenses.map((e) => ({ date: e.date, category: e.category, project: e.projectId ?? "", description: e.description, amount: e.amount, status: e.status, created_by: e.createdBy, approved_by: e.approvedBy ?? "" }))))}>Expenses</Button>
                  <Button size="sm" variant="outline" onClick={() => download("invoices.csv", csv(invoices.map((i) => ({ invoice: i.id, client: i.client, billed: i.billed, paid: i.paid, due: i.due }))))}>Invoices</Button>
                  <Button size="sm" variant="outline" onClick={() => download("payroll.csv", csv(people.map((p) => ({ name: p.name, type: p.kind, pay_structure: p.comp, rate: p.rate, owed: p.owed }))))}>Payroll</Button>
                  <Button size="sm" variant="outline" onClick={() => download("job-finances.csv", csv(jobs.map((j) => ({ job: j.id, address: j.address, contract: j.contract, budget: j.budget, actual: j.actual, committed: j.committed, projected_profit: jobNumbers(j).projectedProfit }))))}>Job finances</Button>
                </div>
              </section>

              <section className="rounded-lg border border-border bg-card p-4">
                <p className="font-display text-sm font-bold text-ink">Audit trail</p>
                <p className="text-xs text-muted-foreground">Who created, approved and paid what</p>
                <ul className="mt-3 max-h-56 overflow-y-auto text-xs">
                  {audit.map((a, i) => (
                    <li key={i} className="flex justify-between gap-3 border-b border-border py-1.5 last:border-0">
                      <span>{a.action}</span>
                      <span className="shrink-0 text-muted-foreground">{a.who} · {a.at}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </>
        )}
      </TabsContent>
    </Tabs>
  );
}


function Kpi({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-2xl font-extrabold text-ink">{value}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>
    </div>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border px-2 py-1.5">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-sm font-semibold text-ink">{value}</p>
    </div>
  );
}

function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</Label>
      <div className="mt-1">{children}</div>
    </div>
  );
}

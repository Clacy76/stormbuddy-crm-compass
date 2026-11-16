import { describe, expect, it } from "vitest";
import { canApprove, canSeeAccounting, canSeePayroll, findDuplicateExpense, financialAlerts, isOverBudget, jobNumbers, totals, commissionFor, projectRevenue, type Expense, type Invoice, type JobFinance } from "./finance-data";

const exp = (id: string, amount: number, status: Expense["status"], date = "2026-11-03"): Expense => ({ id, date, category: "Materials", projectId: null, description: `cost ${id}`, amount, status, createdBy: "Owner" });
const expenses = [exp("E1", 100.1, "Paid"), exp("E2", 200.2, "Approved"), exp("E3", 50, "Pending approval")];
const invoices: Invoice[] = [
  { id: "I1", client: "A", date: "2026-11-01", due: "2026-10-30", billed: 1000, paid: 0, payments: [{ id: "p", date: "2026-11-02", amount: 400 }], credits: [{ id: "c", date: "2026-11-02", amount: 100, reason: "goodwill" }] },
  { id: "I2", client: "B", date: "2026-11-01", due: "2026-12-30", billed: 500, paid: 500 },
];
const job: JobFinance = { id: "J", address: "1 Main", customer: "C", contract: 10000, budget: 7000, actual: 5000, committed: 2500, costs: { materials: 0, labor: 0, commissions: 0, changeOrders: 0, expenses: 0 } };

describe("financial rules", () => {
  it("separates invoiced, collected, paid costs and costs still owed", () => {
    const t = totals(expenses, invoices);
    expect(t.revenue).toBe(1400);          // 1500 billed − 100 credit
    expect(t.collected).toBe(900);         // 400 + legacy 500
    expect(t.outstanding).toBe(500);       // 1000 − 100 − 400
    expect(t.expenses).toBe(300.3);        // paid + approved, rounded to cents
    expect(t.expensesPaid).toBe(100.1);
    expect(t.approvedUnpaid).toBe(200.2);
    expect(t.pending).toBe(50);
    expect(t.profit).toBe(1099.7);
  });
  it("refuses a cost that is already in the ledger", () => {
    expect(findDuplicateExpense(expenses, { date: "2026-11-03", amount: 100.1, description: " COST e1 ", projectId: null })).toBeTruthy();
    expect(findDuplicateExpense(expenses, { date: "2026-11-03", amount: 100.1, description: "cost E1", projectId: "J" })).toBeFalsy();
  });
  it("catches jobs that pass their approved budget", () => {
    expect(isOverBudget(job)).toBe(true);
    expect(jobNumbers(job).projectedProfit).toBe(2500);
  });
  it("keeps payroll and payment approval with the owner", () => {
    expect(canSeePayroll("office")).toBe(true); expect(canSeePayroll("sales")).toBe(false);
    expect(canApprove("office")).toBe(false); expect(canApprove("owner")).toBe(true);
    expect(canSeeAccounting("sales")).toBe(false);
  });
  it("flags overdue only while a balance remains, using the real date", () => {
    const texts = financialAlerts(expenses, invoices, [], "2026-11-16").map((a) => a.text);
    expect(texts.some((x) => x.includes("1 invoice are overdue"))).toBe(true);
  });
  it("commission and projection math", () => {
    expect(commissionFor(10000, 8)).toBe(800);
    expect(projectRevenue([100, 110, 120], 2)).toEqual([130, 140]);
  });
});

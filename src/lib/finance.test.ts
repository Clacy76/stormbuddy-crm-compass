import { describe, expect, it } from "vitest";
import {
  canApprove, canSeeAccounting, canSeePayroll, expenses, findDuplicateExpense, financialAlerts,
  invoices, isOverBudget, jobFinances, jobNumbers, totals, repPay, repDeals, commissionFor, projectRevenue,
} from "./finance-data";

describe("financial rules", () => {
  it("books only approved or paid costs", () => {
    const t = totals(expenses, invoices);
    expect(t.expenses).toBe(12245);
    expect(t.profit).toBeCloseTo(6351.03, 2);
    expect(t.outstanding).toBeCloseTo(18596.03, 2);
    expect(t.collectionRate).toBe(0);
    expect(t.pending).toBe(7958);
  });

  it("refuses a cost that is already in the ledger", () => {
    expect(findDuplicateExpense(expenses, { date: "2026-08-10", amount: 545, description: "  Crew day - gutter reset  ", projectId: null })).toBeTruthy();
    expect(findDuplicateExpense(expenses, { date: "2026-08-10", amount: 545, description: "Crew day - gutter reset", projectId: "J-2206" })).toBeFalsy();
    expect(findDuplicateExpense(expenses, { date: "2026-08-10", amount: 546, description: "Crew day - gutter reset", projectId: null })).toBeFalsy();
  });

  it("catches jobs that pass their approved budget", () => {
    expect(isOverBudget(jobFinances[2]!)).toBe(true);
    expect(isOverBudget(jobFinances[1]!)).toBe(false);
    expect(jobNumbers(jobFinances[0]!).projectedProfit).toBe(3160);
  });

  it("keeps payroll and payment approval with the owner", () => {
    expect(canSeePayroll("owner")).toBe(true);
    expect(canSeePayroll("office")).toBe(true);
    expect(canSeePayroll("sales")).toBe(false);
    expect(canSeePayroll("pm")).toBe(false);
    expect(canApprove("pm")).toBe(false);
    expect(canSeeAccounting("office")).toBe(true);
    expect(canSeeAccounting("sales")).toBe(false);
  });

  it("warns about overdue invoices and payments waiting for approval", () => {
    const texts = financialAlerts(expenses, invoices, jobFinances, "2026-11-01").map((a) => a.text);
    expect(texts.some((x) => x.includes("3 invoices are overdue"))).toBe(true);
    expect(texts.some((x) => x.includes("3 payments waiting for approval"))).toBe(true);
    expect(texts.some((x) => x.includes("over its approved budget"))).toBe(true);
  });

  it("a sales rep sees only their own commission, split paid / owed / pending", () => {
    const p = repPay("Dana Whitfield", 8, repDeals);
    expect(p.deals.every((d) => d.rep === "Dana Whitfield")).toBe(true);
    expect(p.paid).toBe(2064);
    expect(p.owed).toBe(1704);
    expect(p.pending).toBe(16320);
    expect(commissionFor(10000, 8)).toBe(800);
  });

  it("projects revenue from the average monthly change", () => {
    expect(projectRevenue([100, 110, 120], 2)).toEqual([130, 140]);
  });
});

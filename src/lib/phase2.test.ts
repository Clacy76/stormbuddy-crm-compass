import { describe, expect, it } from "vitest";
import {
  budgetAlerts, buildBriefing, calcCommission, campaignStats, commissionSeed, customerView, customerJobSeed, DEFAULT_THRESHOLDS,
  detectConflicts, earningsSummary, isCommissionSeedRecord, jobProfit, jobCostSeed, scheduleSeed, CREWS, tieredAmount, canAdjustPay,
} from "./phase2";

describe("phase 2 rules", () => {
  it("hides only exact fictional commission fingerprints in live companies", () => {
    expect(isCommissionSeedRecord({ ...commissionSeed[0]!, id: "database-uuid" })).toBe(true);
    expect(isCommissionSeedRecord({ ...commissionSeed[0]!, id: "real", customer: "Actual Customer" })).toBe(false);
    expect(isCommissionSeedRecord({ ...commissionSeed[0]!, id: "real", contract: 18201 })).toBe(false);
  });
  it("calculates each commission method", () => {
    const base = { contract: 20000, grossProfit: 6000, collected: 5000 };
    expect(calcCommission({ ...base, rule: { method: "pct_contract", rate: 8 } })).toBe(1600);
    expect(calcCommission({ ...base, rule: { method: "pct_profit", rate: 10 } })).toBe(600);
    expect(calcCommission({ ...base, rule: { method: "pct_collected", rate: 10 } })).toBe(500);
    expect(calcCommission({ ...base, rule: { method: "fixed", rate: 0, fixed: 750 } })).toBe(750);
    expect(tieredAmount(204000, [{ upTo: 100000, rate: 8 }, { upTo: null, rate: 6 }])).toBe(14240);
  });
  it("keeps earned commissions on their own saved rule", () => {
    const c = commissionSeed[0]!;
    expect(calcCommission(c)).toBe(1456);
  });
  it("splits a rep's pay into projected, earned, approved and paid", () => {
    const s = earningsSummary(commissionSeed, "Dana Whitfield", { leadsAssigned: 9, goal: 75000 });
    expect(s.paid).toBe(2064);
    expect(s.earned).toBe(1704);
    expect(s.approved).toBe(0);
    expect(s.projected).toBe(14240);
    expect(s.contracts).toBe(3);
  });
  it("only owner and office can adjust pay", () => {
    expect(canAdjustPay("owner")).toBe(true);
    expect(canAdjustPay("sales")).toBe(false);
  });
  it("job profit follows the spec formulas", () => {
    const p = jobProfit(jobCostSeed[2]!);
    expect(p.current).toBe(112400);
    expect(p.profit).toBe(112400 - p.forecastTotal);
    expect(jobProfit({ ...jobCostSeed[0]!, original: 0, changeOrders: 0 }).margin).toBeNull();
  });
  it("raises budget alerts at thresholds", () => {
    expect(budgetAlerts(jobCostSeed[2]!, DEFAULT_THRESHOLDS).some((a) => a.text.startsWith("Costs exceed"))).toBe(true);
  });
  it("detects double-booked crews and late deliveries", () => {
    const c = detectConflicts(scheduleSeed, CREWS).map((x) => x.text);
    expect(c.some((t) => t.includes("Crew Bravo double-booked on 2026-11-04"))).toBe(true);
    expect(c.some((t) => t.includes("J-2206 materials arrive 2026-11-05"))).toBe(true);
  });
  it("only reports ROI when costs are known", () => {
    expect(campaignStats({ leads: 0, inspections: 0, contracts: 0, contractValue: 0, expenses: null, grossProfit: null } as never).roi).toBeNull();
  });
  it("customer view never includes costs", () => {
    expect(Object.keys(customerView(customerJobSeed[0]!))).not.toContain("contract");
  });
  it("sales briefing points to pay, not company books", () => {
    const b = buildBriefing("sales", { newLeads: 5, activeJobs: 3, overdueInvoices: 3, overBudget: [], deliveriesToday: 0, stormHits: 0, overdueFollowUps: 2, payrollPending: 1, messagesWaiting: 0, docsAwaiting: 0, jobsToday: 0, inspections: 0, repOwed: 10, repPending: 5, goalPct: 50, proposalsAwaiting: 1 });
    expect(b.items.some((i) => i.id === "inv")).toBe(false);
  });
});

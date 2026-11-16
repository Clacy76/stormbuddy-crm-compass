import { describe, expect, it } from "vitest";
import { contractorPayments, isNecReportable, maskTin, necThreshold, needs1099, validateTin, w9Gaps, yearTotals, type ContractorPayment } from "./tax1099";
import { EMPTY_LEDGER } from "./stormy-finance";

const pay = (over: Partial<ContractorPayment>): ContractorPayment => ({
  id: "X-1", payeeKey: "P-5", payee: "Apex Commercial", date: "2026-06-01",
  amount: 1000, method: "check", job: null, category: "Labor", source: "test", ...over,
});

describe("1099-NEC rules", () => {
  it("uses only real non-employee ledger payments and never doubles a payable plus its expense", () => {
    const ledger = { ...EMPTY_LEDGER,
      people: [{ id: "P-5", name: "Apex Commercial", kind: "Subcontractor" as const, comp: "per job" as const, rate: 1000, owed: 0, status: "Active" as const }],
      expenses: [{ id: "PAY-ABC", date: "2026-06-01", category: "Labor" as const, projectId: null, description: "Subcontract labor: Apex Commercial", amount: 2500, status: "Paid" as const, createdBy: "Owner" }],
      payables: [{ id: "AP-ABC", vendor: "Apex Commercial", date: "2026-06-01", due: "2026-06-01", amount: 2500, status: "Paid" as const }],
    };
    const payments = contractorPayments(ledger);
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({ id: "ap-AP-ABC", amount: 2500, method: "unrecorded" });
    const totals = yearTotals(payments, "P-5", 2026);
    expect(totals.paidTotal).toBe(2500);
    expect(totals.unclassifiedTotal).toBe(2500);
    expect(totals.necTotal).toBe(0);
    expect(totals.kTotal).toBe(0);
  });

  it("excludes employees and unlinked descriptions rather than inventing a contractor", () => {
    const ledger = { ...EMPTY_LEDGER,
      people: [{ id: "P-1", name: "Employee", kind: "Employee" as const, comp: "hourly" as const, rate: 20, owed: 0, status: "Active" as const }],
      expenses: [{ id: "E-1", date: "2026-06-01", category: "Labor" as const, projectId: null, description: "Payroll: Employee", amount: 500, status: "Paid" as const, createdBy: "Owner" }],
    };
    expect(contractorPayments(ledger)).toEqual([]);
  });
  it("uses the $2,000 threshold for 2026 and $600 before", () => {
    expect(necThreshold(2026)).toBe(2000);
    expect(necThreshold(2027)).toBe(2000);
    expect(necThreshold(2025)).toBe(600);
  });

  it("counts check/ach/cash toward 1099-NEC but not card or third-party network", () => {
    expect(isNecReportable("check")).toBe(true);
    expect(isNecReportable("ach")).toBe(true);
    expect(isNecReportable("cash")).toBe(true);
    expect(isNecReportable("card")).toBe(false);
    expect(isNecReportable("third_party")).toBe(false);
  });

  it("splits a contractor's year into NEC-reportable and 1099-K amounts, ignoring other years and payees", () => {
    const t = yearTotals([
      pay({ id: "a", amount: 1500, method: "check" }),
      pay({ id: "b", amount: 800, method: "card" }),
      pay({ id: "c", amount: 900, date: "2025-12-31" }),
      pay({ id: "d", amount: 500, payeeKey: "P-1" }),
    ], "P-5", 2026);
    expect(t.necTotal).toBe(1500);
    expect(t.kTotal).toBe(800);
    expect(t.unclassifiedTotal).toBe(0);
    expect(t.paidTotal).toBe(2300);
    expect(t.payments).toHaveLength(2);
  });

  it("never counts the same payment id twice", () => {
    const t = yearTotals([pay({ id: "a" }), pay({ id: "a" })], "P-5", 2026);
    expect(t.necTotal).toBe(1000);
  });

  it("requires a 1099 at or over the threshold, and exempts corporations", () => {
    const over = yearTotals([pay({ id: "a", amount: 2000 })], "P-5", 2026);
    expect(needs1099(over, "individual").required).toBe(true);
    expect(needs1099(over, "c_corp").required).toBe(false);
    const under = yearTotals([pay({ id: "a", amount: 1999.99 })], "P-5", 2026);
    expect(needs1099(under, "individual").required).toBe(false);
  });

  it("validates a TIN as 9 digits and keeps only the last four", () => {
    expect(validateTin("12-3456789", "ein")).toEqual({ ok: true, digits: "123456789", last4: "6789", type: "ein" });
    expect(validateTin("123-45-6789", "ssn").ok).toBe(true);
    expect(validateTin("12345", "ssn").ok).toBe(false);
    expect(validateTin("000-00-0000", "ssn").ok).toBe(false);
  });

  it("masks tax IDs so ordinary screens never show a full number", () => {
    expect(maskTin("6789", "ssn")).toBe("•••-••-6789");
    expect(maskTin("6789", "ein")).toBe("••-•••6789");
    expect(maskTin("", "ssn")).toBe("—");
  });

  it("flags missing W-9 information", () => {
    expect(w9Gaps({ legal_name: "", address: "", fed_classification: "", tin_last4: "", w9_status: "Missing" })).toHaveLength(5);
    expect(w9Gaps({ legal_name: "Apex", address: "1 Main St", fed_classification: "llc", tin_last4: "6789", w9_status: "Verified" })).toHaveLength(0);
  });
});

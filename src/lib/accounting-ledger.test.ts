import { describe, expect, it } from "vitest";
import { apAging, applyCredit, applyPayment, arAging, bookSummary, cashCollected, invoiceBalance, invoicePaid, invoiceStatus, newInvoice } from "./accounting-ledger";
import type { Expense, Invoice, Payable } from "./finance-data";

const inv = (): Invoice => newInvoice({ id: "INV-1", client: "Smith", date: "2026-11-01", due: "2026-11-15", amount: 1000.005 }, []).ok ? (newInvoice({ id: "INV-1", client: "Smith", date: "2026-11-01", due: "2026-11-15", amount: 1000 }, []) as { value: Invoice }).value : (null as never);

describe("invoices", () => {
  it("validates and dedupes new invoices", () => {
    expect(newInvoice({ id: "x", client: "", date: "2026-11-01", due: "2026-11-02", amount: 5 }, []).ok).toBe(false);
    expect(newInvoice({ id: "x", client: "A", date: "2026-11-05", due: "2026-11-02", amount: 5 }, []).ok).toBe(false);
    expect(newInvoice({ id: "x", client: "A", date: "2026-11-01", due: "2026-11-02", amount: 0 }, []).ok).toBe(false);
    expect(newInvoice({ id: "y", client: "smith ", date: "2026-11-01", due: "2026-11-20", amount: 1000 }, [inv()]).ok).toBe(false);
  });
  it("records partial payments and never more than the balance", () => {
    const a = applyPayment(inv(), { id: "p1", date: "2026-11-03", amount: 250.555 });
    expect(a.ok).toBe(true); if (!a.ok) return;
    expect(invoicePaid(a.value)).toBe(250.56);
    expect(invoiceBalance(a.value)).toBe(749.44);
    expect(invoiceStatus(a.value, "2026-11-10")).toBe("Partial");
    expect(invoiceStatus(a.value, "2026-11-16")).toBe("Overdue");
    expect(applyPayment(a.value, { id: "p2", date: "2026-11-04", amount: 800 }).ok).toBe(false);
    expect(applyPayment(a.value, { id: "p2", date: "bad", amount: 1 }).ok).toBe(false);
    expect(applyPayment(a.value, { id: "p2", date: "2026-11-04", amount: Number.NaN }).ok).toBe(false);
  });
  it("refunds reduce cash only up to what was collected", () => {
    const a = applyPayment(inv(), { id: "p1", date: "2026-11-03", amount: 1000 }); if (!a.ok) throw 0;
    expect(invoiceStatus(a.value, "2026-12-01")).toBe("Paid");
    expect(applyPayment(a.value, { id: "r", date: "2026-11-05", amount: -1200 }).ok).toBe(false);
    const r = applyPayment(a.value, { id: "r", date: "2026-11-05", amount: -200 }); if (!r.ok) throw 0;
    expect(invoicePaid(r.value)).toBe(800); expect(invoiceBalance(r.value)).toBe(200);
  });
  it("credits lower what is owed without counting as cash", () => {
    const c = applyCredit(inv(), { id: "c", date: "2026-11-02", amount: 150, reason: "Shingle color" }); if (!c.ok) throw 0;
    expect(invoiceBalance(c.value)).toBe(850); expect(invoicePaid(c.value)).toBe(0);
    expect(applyCredit(inv(), { id: "c", date: "2026-11-02", amount: 50, reason: " " }).ok).toBe(false);
    expect(applyCredit(inv(), { id: "c", date: "2026-11-02", amount: 1001, reason: "x" }).ok).toBe(false);
  });
  it("keeps a legacy paid total as an opening receipt", () => {
    const legacy: Invoice = { id: "OLD", client: "Z", date: "2026-10-01", due: "2026-10-31", billed: 500, paid: 300 };
    const a = applyPayment(legacy, { id: "p", date: "2026-11-02", amount: 100 }); if (!a.ok) throw 0;
    expect(invoicePaid(a.value)).toBe(400); expect(a.value.payments).toHaveLength(2);
  });
});

describe("cash, aging and liabilities", () => {
  it("counts cash in the month it arrived", () => {
    const a = applyPayment(inv(), { id: "p", date: "2026-12-02", amount: 300 }); if (!a.ok) throw 0;
    expect(cashCollected([a.value], "2026-11-01", "2026-11-30")).toBe(0);
    expect(cashCollected([a.value], "2026-12-01", "2026-12-31")).toBe(300);
  });
  it("buckets receivables by days past due", () => {
    const a = arAging([inv()], "2026-12-20");
    expect(a.d31_60).toBe(1000); expect(a.total).toBe(1000);
    expect(arAging([inv()], "2026-11-10").current).toBe(1000);
  });
  it("counts a Stormy payout (expense + payable) once in what is owed", () => {
    const e: Expense[] = [{ id: "PAY-1", date: "2026-11-01", category: "Labor", projectId: null, description: "crew", amount: 400, status: "Approved", createdBy: "x" },
      { id: "E-2", date: "2026-11-01", category: "Fuel", projectId: null, description: "fuel", amount: 60, status: "Approved", createdBy: "x" }];
    const p: Payable[] = [{ id: "AP-1", vendor: "Crew", date: "2026-11-01", due: "2026-11-10", amount: 400, status: "Scheduled" }];
    expect(apAging(e, p, "2026-11-05").total).toBe(460);
  });
  it("summary rounds to cents and keeps pending costs out", () => {
    const s = bookSummary([{ id: "a", date: "2026-11-01", category: "Other", projectId: null, description: "a", amount: 0.1, status: "Paid", createdBy: "x" }, { id: "b", date: "2026-11-01", category: "Other", projectId: null, description: "b", amount: 0.2, status: "Paid", createdBy: "x" }, { id: "c", date: "2026-11-01", category: "Other", projectId: null, description: "c", amount: 9, status: "Pending approval", createdBy: "x" }], []);
    expect(s.costsPaid).toBe(0.3); expect(s.costsBooked).toBe(0.3); expect(s.costsPending).toBe(9);
  });
});

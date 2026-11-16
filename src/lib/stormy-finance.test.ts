import { describe, expect, it } from "vitest";
import { addTask, assignedOpenTasks, completeTask, EMPTY_LEDGER, financeSummary, openTasks, recordPayout } from "./stormy-finance";

const base = { payee: "Johnny", amount: 6000, payeeType: "sales_rep" as const, date: "2026-11-07" };

describe("recordPayout", () => {
  it("records $6,000 to Johnny as an approved Labor expense and a scheduled (unpaid) payable", () => {
    const r = recordPayout(EMPTY_LEDGER, base, "call_abc123", "Owner", "2026-11-07 15:00");
    if (!r.ok) throw new Error(r.reason);
    expect(r.ledger.expenses[0]).toMatchObject({ amount: 6000, category: "Labor", status: "Approved" });
    expect(r.ledger.payables[0]).toMatchObject({ vendor: "Johnny", amount: 6000, status: "Scheduled" });
    expect(r.ledger.audit).toHaveLength(1);
  });
  it("same tool call twice adds nothing", () => {
    const a = recordPayout(EMPTY_LEDGER, base, "k1", "Owner", "t"); if (!a.ok) throw 0;
    const b = recordPayout(a.ledger, base, "k1", "Owner", "t"); if (!b.ok) throw 0;
    expect(b.already).toBe(true); expect(b.ledger.expenses).toHaveLength(1);
  });
  it("same payee, amount and date from a new request is flagged as duplicate", () => {
    const a = recordPayout(EMPTY_LEDGER, base, "k1", "Owner", "t"); if (!a.ok) throw 0;
    expect(recordPayout(a.ledger, base, "k2", "Owner", "t").ok).toBe(false);
    expect(recordPayout(a.ledger, base, "k2", "Owner", "t", true).ok).toBe(true);
  });
  it("rejects zero amounts", () => { expect(recordPayout(EMPTY_LEDGER, { ...base, amount: 0 }, "k", "O", "t").ok).toBe(false); });
});

describe("financeSummary", () => {
  it("net cash is collected minus approved expenses for the month", () => {
    const a = recordPayout(EMPTY_LEDGER, { ...base, payee: "Labor Co", amount: 5000, payeeType: "subcontractor" }, "k", "O", "t"); if (!a.ok) throw 0;
    const l = { ...a.ledger, invoices: [{ id: "I1", client: "x", date: "2026-11-02", due: "2026-12-01", billed: 20000, paid: 12000 }] };
    const s = financeSummary(l, [{ stage: 2, value: 15000 }], "2026-11");
    expect(s.collected).toBe(12000); expect(s.expensesApprovedOrPaid).toBe(5000); expect(s.netCashThisMonth).toBe(7000);
    expect(s.outstandingReceivables).toBe(8000); expect(s.unpaidPayouts).toBe(5000); expect(s.activeJobValue).toBe(15000);
  });
});

describe("tasks", () => {
  it("adds, lists overdue first, and completes", () => {
    const a = addTask({ tasks: [] }, { title: "Call adjuster", due: "2026-11-01" }, "a", "Owner", "t"); if (!a.ok) throw 0;
    const b = addTask(a.list, { title: "Order dumpster", due: "2026-11-20", assignee: "Priya" }, "b", "Owner", "t"); if (!b.ok) throw 0;
    expect(openTasks(b.list, "2026-11-07").map((t) => t.title)).toEqual(["Call adjuster", "Order dumpster"]);
    const c = completeTask(b.list, a.id, "t"); if (!c.ok) throw 0;
    expect(openTasks(c.list, "2026-11-07")).toHaveLength(1);
  });
  it("counts open tasks assigned by either display name or email, never everyone when identity is missing", () => {
    const a = addTask({ tasks: [] }, { title: "Name task", assignee: "Curtis Lacy" }, "name", "Owner", "t"); if (!a.ok) throw 0;
    const b = addTask(a.list, { title: "Email task", assignee: "clacy@tothpros.com" }, "email", "Owner", "t"); if (!b.ok) throw 0;
    const c = addTask(b.list, { title: "Someone else", assignee: "Other Rep" }, "other", "Owner", "t"); if (!c.ok) throw 0;
    expect(assignedOpenTasks(c.list, "2026-11-16", ["Curtis Lacy", "clacy@tothpros.com"]).map((task) => task.title)).toEqual(["Email task", "Name task"]);
    expect(assignedOpenTasks(c.list, "2026-11-16", [undefined, ""])).toEqual([]);
  });
});

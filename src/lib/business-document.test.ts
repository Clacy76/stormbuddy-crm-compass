import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { authorizeBusinessMail, makeBusinessPdf, readBusinessDocument } from "./business-document.server";

function client({ member = true, permission = true, row = null as unknown } = {}) {
  const filters: Array<[string, unknown]> = [];
  const query = { select: vi.fn(() => query), eq: vi.fn((key: string, value: unknown) => { filters.push([key, value]); return query; }), maybeSingle: vi.fn(async () => ({ data: row, error: null })) };
  const rpc = vi.fn(async (name: string) => ({ data: name === "is_member" ? member : permission, error: null }));
  const from = vi.fn(() => query);
  return { context: { supabase: { rpc, from } as unknown as SupabaseClient, userId: "user-a" }, rpc, from, filters };
}
describe("business PDF authorization and saved source", () => {
  it("denies nonmembers before reading any company record", async () => {
    const db = client({ member: false }); await expect(authorizeBusinessMail(db.context, "other-company", { kind: "invoice", id: "invoice-a" })).rejects.toThrow(/not a member/); expect(db.from).not.toHaveBeenCalled();
  });
  it("denies missing document permission before record reads", async () => {
    const db = client({ permission: false }); await expect(authorizeBusinessMail(db.context, "company-a", { kind: "document", id: "doc-a" })).rejects.toThrow(/permission/); expect(db.from).not.toHaveBeenCalled();
  });
  it.each(["proposal", "estimate", "invoice", "document"] as const)("checks saved %s in the active company through caller RLS", async (kind) => {
    const db = client(); await expect(authorizeBusinessMail(db.context, "company-a", { kind, id: "record-a" })).rejects.toThrow();
    expect(db.filters).toContainEqual(["company_id", "company-a"]);
    expect(db.rpc).toHaveBeenCalledWith("has_perm", { _company: "company-a", _area: kind === "invoice" ? "accounting" : "proposals", _action: "edit" });
  });
  it("rejects inaccessible lead associations before sending", async () => {
    const db = client(); await expect(authorizeBusinessMail(db.context, "company-a", undefined, "lead-other")).rejects.toThrow(/record access/);
    expect(db.filters).toContainEqual(["rec_id", "lead-other"]); expect(db.filters).toContainEqual(["company_id", "company-a"]);
  });
  it("does not invent invoice rows when unsaved", async () => {
    const db = client({ row: { data: { invoices: [] } } }); await expect(readBusinessDocument(db.context, "company-a", { kind: "invoice", id: "missing" })).rejects.toThrow(/saved company books/);
  });
  it("preserves saved invoice payments, credits and balance", async () => {
    const db = client({ row: { data: { invoices: [{ id: "invoice-a", client: "Fictional buyer", date: "2026-11-24", due: "2026-12-24", billed: 1000, payments: [{ id: "p1", date: "2026-11-24", amount: 250 }], credits: [{ id: "c1", date: "2026-11-24", amount: 100, reason: "Adjustment" }] }] } } });
    const document = await readBusinessDocument(db.context, "company-a", { kind: "invoice", id: "invoice-a" });
    expect(document.text).toContain("Balance $650.00"); expect(document.text).toContain("Credits $100.00"); expect(document.text).toContain("Payments less refunds $250.00");
  });
  it("makes deterministic PDF attachments for reopened saved reviews", async () => {
    const document = { title: "Draft estimate", customer: "Fictional buyer", email: "", text: "Saved total $650.00", signature: null };
    const first = await makeBusinessPdf("Fictional Roofing", document); const second = await makeBusinessPdf("Fictional Roofing", document);
    expect(first.base64).toBe(second.base64); expect(atob(first.base64).slice(0, 5)).toBe("%PDF-"); expect(first.type).toBe("application/pdf");
    expect(atob(first.base64)).toContain("Saved total $650.00");
  });
});
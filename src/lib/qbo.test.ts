import { describe, expect, it } from "vitest";
import {
  buildInvoicePayload,
  classifyPaymentStatus,
  dedupeKey,
  detectConflict,
  qboConfigured,
  retryDelaySeconds,
} from "./qbo";

describe("qboConfigured", () => {
  it("reports missing secrets truthfully", () => {
    const r = qboConfigured({});
    expect(r.configured).toBe(false);
    expect(r.missing).toEqual(["QBO_CLIENT_ID", "QBO_CLIENT_SECRET", "QBO_TOKEN_KEY"]);
  });
  it("is configured when all three secrets exist", () => {
    expect(qboConfigured({ QBO_CLIENT_ID: "a", QBO_CLIENT_SECRET: "b", QBO_TOKEN_KEY: "c" }).configured).toBe(true);
  });
});

describe("buildInvoicePayload", () => {
  const base = {
    docNumber: "INV-1041",
    customerQboId: "58",
    txnDate: "2026-11-06",
    lines: [{ description: "Architectural shingles", quantity: 2, unitPrice: 4100, itemLocalKey: "materials" }],
    itemMap: { materials: "12" },
  };
  it("builds a sales-item invoice with computed amounts", () => {
    const p = buildInvoicePayload(base) as { Line: Array<{ Amount: number; SalesItemLineDetail: { ItemRef: { value: string } } }>; CustomerRef: { value: string } };
    expect(p.CustomerRef.value).toBe("58");
    expect(p.Line[0]!.Amount).toBe(8200);
    expect(p.Line[0]!.SalesItemLineDetail.ItemRef.value).toBe("12");
  });
  it("rejects unmapped items instead of guessing", () => {
    expect(() => buildInvoicePayload({ ...base, itemMap: {} })).toThrow(/no mapped QuickBooks item/);
  });
  it("rejects an unmapped customer", () => {
    expect(() => buildInvoicePayload({ ...base, customerQboId: "" })).toThrow(/not mapped/);
  });
  it("rejects empty lines and non-positive quantities", () => {
    expect(() => buildInvoicePayload({ ...base, lines: [] })).toThrow(/no lines/);
    expect(() =>
      buildInvoicePayload({ ...base, lines: [{ description: "x", quantity: 0, unitPrice: 1, itemLocalKey: "materials" }] }),
    ).toThrow(/positive/);
  });
});

describe("dedupeKey / retry", () => {
  it("is stable per entity version so retries never duplicate", () => {
    expect(dedupeKey("export", "invoice", "INV-1", 3)).toBe("export:invoice:INV-1:v3");
    expect(dedupeKey("export", "invoice", "INV-1", 3)).toBe(dedupeKey("export", "invoice", "INV-1", 3));
    expect(dedupeKey("export", "invoice", "INV-1", 4)).not.toBe(dedupeKey("export", "invoice", "INV-1", 3));
  });
  it("backs off exponentially with a 60 minute cap", () => {
    expect(retryDelaySeconds(1)).toBe(60);
    expect(retryDelaySeconds(2)).toBe(120);
    expect(retryDelaySeconds(3)).toBe(240);
    expect(retryDelaySeconds(20)).toBe(3600);
  });
});

describe("classifyPaymentStatus", () => {
  it("maps QBO balance semantics", () => {
    expect(classifyPaymentStatus(0, 8200)).toBe("paid");
    expect(classifyPaymentStatus(4000, 8200)).toBe("partial");
    expect(classifyPaymentStatus(8200, 8200)).toBe("open");
  });
});

describe("detectConflict", () => {
  const exportedAt = "2026-11-01T00:00:00Z";
  it("flags changes on both sides since the last export", () => {
    expect(
      detectConflict({ exportedAt, localUpdatedAt: "2026-11-02T00:00:00Z", qboUpdatedAt: "2026-11-03T00:00:00Z" }),
    ).toBe("changed_in_both_systems");
  });
  it("stays quiet when only one side changed (no loop, no conflict)", () => {
    expect(detectConflict({ exportedAt, localUpdatedAt: "2026-11-02T00:00:00Z", qboUpdatedAt: "2026-10-31T00:00:00Z" })).toBeNull();
    expect(detectConflict({ exportedAt, localUpdatedAt: "2026-10-30T00:00:00Z", qboUpdatedAt: "2026-11-02T00:00:00Z" })).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { isSampleRecord } from "./crm-seed-filter";

describe("sample record filter", () => {
  it("hides an exact built-in sample lead", () => {
    expect(isSampleRecord("leads", { id: "L-1042", name: "Maria Delgado", address: "418 Cedar Ridge Dr, Plano TX", status: "Won" })).toBe(true);
  });
  it("keeps a real customer even with a reused id or same name", () => {
    expect(isSampleRecord("leads", { id: "L-1042", name: "Real Person", address: "418 Cedar Ridge Dr, Plano TX" })).toBe(false);
    expect(isSampleRecord("leads", { id: "L-5001", name: "Maria Delgado", address: "418 Cedar Ridge Dr, Plano TX" })).toBe(false);
  });
  it("hides sample jobs, appointments and vendors only on exact match", () => {
    expect(isSampleRecord("jobs", { id: "J-2207", customer: "Grace Okafor", address: "305 Pine Hollow Rd, Wylie" })).toBe(true);
    expect(isSampleRecord("appointments", { id: "E-1", title: "Roof inspection", client: "Maria Delgado" })).toBe(true);
    expect(isSampleRecord("appointments", { id: "E-1", title: "Roof inspection", client: "Someone Real" })).toBe(false);
    expect(isSampleRecord("vendors", { id: "V-1", name: "Cedar Fence Works", email: "taylor@example.com" })).toBe(true);
  });
});

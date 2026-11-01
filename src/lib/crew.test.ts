import { describe, expect, it } from "vitest";
import { crewOrderView, emailMatches, tokenOk } from "./crew";

const order = { id: "o1", po: "PO-1", supplier: "ABC Supply", status: "draft", delivery_date: "2026-11-05", delivery_time: "AM", method: "Delivery", address: "1 Main", notes: "", crew_received_at: null,
  items: [{ name: "Shingles", brand: "GAF", qty: 30, unit: "bundle", price: 41.5 }] };

describe("crew portal rules", () => {
  it("never shows prices to crews", () => {
    expect(JSON.stringify(crewOrderView(order, { supplier: true }))).not.toContain("41.5");
  });
  it("hides the supplier unless the contractor shares it", () => {
    expect(crewOrderView(order, {}).supplier).toBe("");
    expect(crewOrderView(order, { supplier: true }).supplier).toBe("ABC Supply");
  });
  it("labels a draft list as not yet ordered", () => {
    expect(crewOrderView(order, {}).submitted).toBe(false);
    expect(crewOrderView({ ...order, status: "submitted" }, {}).submitted).toBe(true);
  });
  it("requires the invited email (case-insensitive) and a well-formed token", () => {
    expect(emailMatches("lead@crew.com", " Lead@Crew.com ")).toBe(true);
    expect(emailMatches("lead@crew.com", "other@crew.com")).toBe(false);
    expect(emailMatches("lead@crew.com", "")).toBe(false);
    expect(tokenOk("short")).toBe(false);
  });
});

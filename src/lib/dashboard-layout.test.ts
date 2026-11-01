import { describe, expect, it } from "vitest";
import { layoutFor, nextActions } from "./dashboard-layout";

describe("dashboard layouts", () => {
  it("advanced shows every section for every role", () => {
    for (const r of ["owner", "sales", "pm", "office"] as const) expect(layoutFor(r, "advanced").blocks).toHaveLength(7);
  });
  it("sales reps get the largest map in advanced", () => expect(layoutFor("sales", "advanced").mapSize).toBe("lg"));
  it("simple office view hides the map", () => expect(layoutFor("office", "simple").blocks).not.toContain("map"));
  it("hail-hit leads are the top next action", () => {
    const a = nextActions({ leads: [], hitLeadNames: ["Ann"], eventsToday: [], role: "owner" });
    expect(a[0]!.title).toContain("Ann");
  });
});

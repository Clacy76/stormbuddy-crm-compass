import { describe, expect, it } from "vitest";
import { completeCurrentStage, customerProgress, customerStages, defaultRoadmap, normalizeRoadmap, roadmapStatusText, setCurrent } from "./roadmap";

describe("customer roadmap", () => {
  it("has the 11 HarborShield stages", () => {
    expect(defaultRoadmap()).toHaveLength(11);
  });
  it("marks earlier stages done when a later one becomes current", () => {
    const r = setCurrent(defaultRoadmap(), "materials", "2026-11-01");
    expect(r.filter((s) => s.status === "done").map((s) => s.id)).toEqual(["inspection_scheduled", "inspection_completed", "estimate_prepared", "insurance", "approval"]);
    expect(r.find((s) => s.id === "materials")?.status).toBe("current");
  });
  it("hides stages the contractor hid or skipped from the homeowner", () => {
    const r = defaultRoadmap().map((s) => (s.id === "insurance" ? { ...s, status: "skipped" as const } : s.id === "qc" ? { ...s, visible: false } : s));
    const ids = customerStages(r).map((s) => s.id);
    expect(ids).not.toContain("insurance");
    expect(ids).not.toContain("qc");
    expect(ids).toHaveLength(9);
  });
  it("skipped stages stay skipped when moving forward", () => {
    const r = setCurrent(defaultRoadmap().map((s) => (s.id === "insurance" ? { ...s, status: "skipped" as const } : s)), "scheduled");
    expect(r.find((s) => s.id === "insurance")?.status).toBe("skipped");
    expect(customerProgress(r)).toBe(Math.round((5 / 10) * 100));
  });
  it("fills missing stages in old saved roadmaps", () => {
    expect(normalizeRoadmap([{ id: "qc", label: "x", status: "done", visible: false }])).toHaveLength(11);
  });
  it("completes the first open step and advances the customer to the next", () => {
    const next = completeCurrentStage(defaultRoadmap(), "2026-11-17");
    expect(next[0]).toMatchObject({ id: "inspection_scheduled", status: "done", date: "2026-11-17" });
    expect(next[1]).toMatchObject({ id: "inspection_completed", status: "current" });
    expect(roadmapStatusText(next)).toBe("Project update: “Inspection scheduled” is complete. Next step: Inspection completed.");
  });
  it("finishes the roadmap without inventing another step", () => {
    const final = defaultRoadmap().map((stage, index) => ({ ...stage, status: index < 10 ? "done" as const : "current" as const }));
    const done = completeCurrentStage(final, "2026-11-17");
    expect(done.every((stage) => stage.status === "done")).toBe(true);
    expect(roadmapStatusText(done)).toContain("closed out");
  });
});

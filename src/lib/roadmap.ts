// Customer-facing job roadmap shared between StormBuddy (contractor) and HarborShield 360 (homeowner).
export type StageStatus = "upcoming" | "current" | "done" | "skipped";
export interface RoadmapStage { id: string; label: string; status: StageStatus; visible: boolean; date?: string }
export interface RoadmapUpdate { at: string; text: string }

export const DEFAULT_STAGES: { id: string; label: string }[] = [
  { id: "inspection_scheduled", label: "Inspection scheduled" },
  { id: "inspection_completed", label: "Inspection completed" },
  { id: "estimate_prepared", label: "Estimate prepared" },
  { id: "insurance", label: "Insurance coordination" },
  { id: "approval", label: "Customer approval" },
  { id: "materials", label: "Materials ordered" },
  { id: "scheduled", label: "Work scheduled" },
  { id: "in_progress", label: "Work in progress" },
  { id: "qc", label: "Quality-control inspection" },
  { id: "completed", label: "Job completed" },
  { id: "warranty", label: "Warranty & final documents delivered" },
];

export function defaultRoadmap(): RoadmapStage[] {
  return DEFAULT_STAGES.map((s) => ({ ...s, status: "upcoming", visible: true }));
}

/** Fill in any missing default stages so old saved roadmaps still show every stage. */
export function normalizeRoadmap(saved: unknown): RoadmapStage[] {
  const list = Array.isArray(saved) ? (saved as RoadmapStage[]) : [];
  return DEFAULT_STAGES.map((d) => {
    const s = list.find((x) => x && x.id === d.id);
    return s ? { ...d, status: s.status ?? "upcoming", visible: s.visible !== false, ...(s.date ? { date: s.date } : {}) } : { ...d, status: "upcoming" as const, visible: true };
  });
}

/** Mark one stage current: everything before it (not skipped) becomes done, everything after upcoming. */
export function setCurrent(stages: RoadmapStage[], id: string, today = new Date().toISOString().slice(0, 10)): RoadmapStage[] {
  const idx = stages.findIndex((s) => s.id === id);
  if (idx < 0) return stages;
  return stages.map((s, i) => {
    if (s.status === "skipped") return s;
    if (i < idx) return { ...s, status: "done", date: s.date ?? today };
    if (i === idx) return { ...s, status: "current", date: today };
    const { date: _d, ...rest } = s;
    return { ...rest, status: "upcoming" };
  });
}

/** Complete the current (or first open) stage and move the next open stage to current. */
export function completeCurrentStage(stages: RoadmapStage[], today = new Date().toISOString().slice(0, 10)): RoadmapStage[] {
  const current = stages.findIndex((s) => s.status === "current");
  const firstOpen = stages.findIndex((s) => s.status !== "done" && s.status !== "skipped");
  const index = current >= 0 ? current : firstOpen;
  if (index < 0) return stages;
  const next = stages.findIndex((s, i) => i > index && s.status !== "skipped");
  const nextId = next >= 0 ? stages[next]?.id : undefined;
  if (nextId) return setCurrent(stages, nextId, today);
  return stages.map((s, i) => i === index ? { ...s, status: "done", date: s.date ?? today } : s);
}

/** Customer-safe wording from saved roadmap stages; money and internal notes are never included. */
export function roadmapStatusText(stages: RoadmapStage[]): string {
  const visible = customerStages(stages);
  const done = [...visible].reverse().find((s) => s.status === "done");
  if (!done) return "";
  const next = visible.find((s) => s.status === "current" || s.status === "upcoming");
  return next ? `Project update: “${done.label}” is complete. Next step: ${next.label}.` : `Project update: “${done.label}” is complete. Your project is closed out — thank you!`;
}

/** What the homeowner sees: only visible, non-skipped stages. */
export function customerStages(stages: RoadmapStage[]): RoadmapStage[] {
  return stages.filter((s) => s.visible && s.status !== "skipped");
}

export function customerProgress(stages: RoadmapStage[]): number {
  const c = customerStages(stages);
  if (!c.length) return 0;
  return Math.round((c.filter((s) => s.status === "done").length / c.length) * 100);
}

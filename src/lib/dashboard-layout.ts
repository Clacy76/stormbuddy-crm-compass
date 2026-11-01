import type { Lead } from "@/lib/demo-data";

export type DashRole = "owner" | "sales" | "pm" | "office";
export type DashMode = "simple" | "advanced";
export type DashBlock = "kpis" | "map" | "schedule" | "pipeline" | "revenue" | "leadStatus" | "harbor";
export type MapSize = "lg" | "md" | "sm";

export const ROLES: { id: DashRole; label: string }[] = [
  { id: "owner", label: "Owner" },
  { id: "sales", label: "Sales rep" },
  { id: "pm", label: "Project manager" },
  { id: "office", label: "Office manager" },
];

const ALL: DashBlock[] = ["kpis", "map", "schedule", "pipeline", "revenue", "leadStatus", "harbor"];
const ADVANCED: Record<DashRole, DashBlock[]> = {
  owner: ["kpis", "map", "pipeline", "revenue", "schedule", "leadStatus", "harbor"],
  sales: ["kpis", "map", "schedule", "leadStatus", "pipeline", "harbor", "revenue"],
  pm: ["kpis", "pipeline", "schedule", "map", "revenue", "leadStatus", "harbor"],
  office: ["kpis", "schedule", "revenue", "leadStatus", "map", "pipeline", "harbor"],
};
const SIMPLE: Record<DashRole, DashBlock[]> = {
  owner: ["kpis", "map", "schedule"],
  sales: ["kpis", "map", "schedule"],
  pm: ["kpis", "pipeline", "schedule"],
  office: ["kpis", "schedule"],
};
const MAP_SIZE: Record<DashMode, Record<DashRole, MapSize>> = {
  advanced: { owner: "md", sales: "lg", pm: "sm", office: "sm" },
  simple: { owner: "sm", sales: "md", pm: "sm", office: "sm" },
};

/** Which dashboard sections show, in what order, and how big the storm map is, for a role + view. Advanced always shows every section. */
export function layoutFor(role: DashRole, mode: DashMode): { blocks: DashBlock[]; mapSize: MapSize } {
  const order = mode === "advanced" ? [...ADVANCED[role], ...ALL.filter((b) => !ADVANCED[role].includes(b))] : SIMPLE[role];
  return { blocks: order, mapSize: MAP_SIZE[mode][role] };
}

export const MAP_HEIGHT: Record<MapSize, number> = { lg: 600, md: 440, sm: 300 };

export interface NextAction { id: string; title: string; detail: string; to: "/dashboard/storm" | "/dashboard/leads" | "/dashboard/calendar" | "/dashboard/jobs"; urgency: "high" | "medium" | "low" }

/** The contractor's most important next steps, most urgent first. */
export function nextActions(input: { leads: Lead[]; hitLeadNames: string[]; eventsToday: { title: string; client: string; time: string }[]; role: DashRole }): NextAction[] {
  const out: NextAction[] = [];
  for (const n of input.hitLeadNames.slice(0, 2)) out.push({ id: `hit-${n}`, title: `Call ${n} — hail hit their home`, detail: "Storm opportunity · reach out before other roofers do", to: "/dashboard/storm", urgency: "high" });
  const fresh = input.leads.filter((l) => l.status === "New");
  if (fresh.length) out.push({ id: "new", title: `Contact ${fresh.length} new lead${fresh.length > 1 ? "s" : ""}`, detail: `Start with ${fresh[0]!.name}`, to: "/dashboard/leads", urgency: "high" });
  const proposals = input.leads.filter((l) => l.status === "Proposal");
  if (proposals.length) out.push({ id: "prop", title: `Follow up on ${proposals.length} open proposal${proposals.length > 1 ? "s" : ""}`, detail: `${proposals[0]!.name} is waiting`, to: "/dashboard/leads", urgency: "medium" });
  for (const e of input.eventsToday.slice(0, 1)) out.push({ id: `ev-${e.title}`, title: e.title, detail: `${e.client} · ${e.time}`, to: "/dashboard/calendar", urgency: "medium" });
  if (input.role === "pm") out.push({ id: "jobs", title: "Review jobs in progress", detail: "Move jobs to the next stage", to: "/dashboard/jobs", urgency: "low" });
  return out;
}

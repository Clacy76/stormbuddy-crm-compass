import type { Lead } from "@/lib/demo-data";

import type { Role } from "@/lib/permissions";
export type DashRole = Role;
export type DashMode = "simple" | "advanced";
export type DashBlock = "kpis" | "map" | "schedule" | "pipeline" | "revenue" | "leadStatus" | "harbor";
export type MapSize = "lg" | "md" | "sm";

export const ROLES: { id: DashRole; label: string }[] = [
  { id: "owner", label: "Owner" },
  { id: "sales", label: "Sales rep" },
  { id: "pm", label: "Project manager" },
  { id: "office", label: "Office manager" },
  { id: "sales_manager", label: "Sales manager" },
  { id: "crew", label: "Crew / subcontractor" },
  { id: "admin", label: "Company administrator" },
];

const ALL: DashBlock[] = ["kpis", "map", "schedule", "pipeline", "revenue", "leadStatus", "harbor"];
const ADVANCED: Record<DashRole, DashBlock[]> = {
  owner: ["kpis", "map", "pipeline", "revenue", "schedule", "leadStatus", "harbor"],
  sales: ["kpis", "map", "schedule", "leadStatus", "pipeline", "harbor", "revenue"],
  pm: ["kpis", "pipeline", "schedule", "map", "revenue", "leadStatus", "harbor"],
  office: ["kpis", "schedule", "revenue", "leadStatus", "map", "pipeline", "harbor"],
  sales_manager: ["kpis", "map", "leadStatus", "pipeline", "schedule", "harbor", "revenue"],
  crew: ["schedule", "pipeline"],
  admin: ["kpis", "schedule"],
};
const SIMPLE: Record<DashRole, DashBlock[]> = {
  owner: ["kpis", "map", "schedule"],
  sales: ["kpis", "map", "schedule"],
  pm: ["kpis", "pipeline", "schedule"],
  office: ["kpis", "schedule"],
  sales_manager: ["kpis", "map", "leadStatus"],
  crew: ["schedule"],
  admin: ["kpis"],
};
const MAP_SIZE: Record<DashMode, Record<DashRole, MapSize>> = {
  advanced: { owner: "md", sales: "lg", pm: "sm", office: "sm", sales_manager: "lg", crew: "sm", admin: "sm" },
  simple: { owner: "sm", sales: "md", pm: "sm", office: "sm", sales_manager: "md", crew: "sm", admin: "sm" },
};

/** Which dashboard sections show, in what order, and how big the storm map is, for a role + view. Advanced always shows every section. */
export function layoutFor(role: DashRole, mode: DashMode): { blocks: DashBlock[]; mapSize: MapSize } {
  const limited = role === "crew" || role === "admin";
  const order = mode === "advanced" && !limited ? [...ADVANCED[role], ...ALL.filter((b) => !ADVANCED[role].includes(b))] : mode === "advanced" ? ADVANCED[role] : SIMPLE[role];
  return { blocks: order, mapSize: MAP_SIZE[mode][role] };
}

export const MAP_HEIGHT: Record<MapSize, number> = { lg: 600, md: 440, sm: 300 };

export interface NextAction { id: string; title: string; detail: string; to: "/dashboard/storm" | "/dashboard/leads" | "/dashboard/calendar" | "/dashboard/jobs"; urgency: "high" | "medium" | "low"; /** When set, the action opens that lead's own page instead of a list. */ leadId?: string | undefined }

/** The contractor's most important next steps, most urgent first. Lead actions open the lead itself. */
export function nextActions(input: { leads: Lead[]; hitLeadNames: string[]; eventsToday: { title: string; client: string; time: string }[]; role: DashRole }): NextAction[] {
  const out: NextAction[] = [];
  for (const n of input.hitLeadNames.slice(0, 2)) {
    const lead = input.leads.find((l) => l.name === n);
    out.push({ id: `hit-${n}`, title: `Call ${n} — hail hit their home`, detail: "Storm opportunity · reach out before other roofers do", to: "/dashboard/storm", urgency: "high", leadId: lead?.id });
  }
  const fresh = input.leads.filter((l) => l.status === "New");
  if (fresh.length) out.push({ id: "new", title: `Contact ${fresh.length} new lead${fresh.length > 1 ? "s" : ""}`, detail: `Start with ${fresh[0]!.name}`, to: "/dashboard/leads", urgency: "high", leadId: fresh[0]!.id });
  const proposals = input.leads.filter((l) => l.status === "Proposal");
  if (proposals.length) out.push({ id: "prop", title: `Follow up on ${proposals.length} open proposal${proposals.length > 1 ? "s" : ""}`, detail: `${proposals[0]!.name} is waiting`, to: "/dashboard/leads", urgency: "medium", leadId: proposals[0]!.id });
  for (const e of input.eventsToday.slice(0, 1)) out.push({ id: `ev-${e.title}`, title: e.title, detail: `${e.client} · ${e.time}`, to: "/dashboard/calendar", urgency: "medium" });
  if (input.role === "pm") out.push({ id: "jobs", title: "Review jobs in progress", detail: "Move jobs to the next stage", to: "/dashboard/jobs", urgency: "low" });
  return out;
}

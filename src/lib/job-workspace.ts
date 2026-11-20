// Pure rules for the lead/job workspace: road map milestones, next action, sections.
// A milestone only counts as done when a real record proves it.

export type Section = "overview" | "inspection" | "sales" | "production" | "warranty" | "financials" | "documents";
export type MilestoneStatus = "done" | "current" | "blocked" | "upcoming";
export type JobType = "retail" | "insurance";

export interface WorkspaceFacts {
  hasAppointment: boolean;
  hasHealthReport: boolean;
  hasMeasurements: boolean;
  hasEstimate?: boolean;
  hasProposal: boolean;
  docSent: boolean;
  docSigned: boolean;
  docProblem: boolean; // expired or voided signing request
  claimFiled: boolean;
  job: { stage: number; crew: string } | null; // stage index in Sold..Invoiced
}

export interface Milestone { id: string; label: string; section: Section; status: MilestoneStatus; note?: string }

const BASE: { id: string; label: string; section: Section; done: (f: WorkspaceFacts) => boolean; blocked?: (f: WorkspaceFacts) => string | null; types?: JobType[] }[] = [
  { id: "inspection", label: "Inspection scheduled", section: "inspection", done: (f) => f.hasAppointment },
  { id: "report", label: "Property Inspection", section: "inspection", done: (f) => f.hasHealthReport },
  { id: "measure", label: "Measurements", section: "inspection", done: (f) => f.hasMeasurements },
  { id: "claim", label: "Insurance claim", section: "sales", done: (f) => f.claimFiled, types: ["insurance"] },
  { id: "estimate", label: "Draft estimate", section: "sales", done: (f) => !!f.hasEstimate },
  { id: "proposal", label: "Proposal", section: "sales", done: (f) => f.hasProposal },
  { id: "signature", label: "Contract signed", section: "sales", done: (f) => f.docSigned, blocked: (f) => (f.docProblem && !f.docSigned ? "Signing link expired or voided" : null) },
  { id: "materials", label: "Materials ordered", section: "production", done: (f) => (f.job?.stage ?? -1) >= 1 },
  { id: "crew", label: "Crew scheduled", section: "production", done: (f) => (f.job?.stage ?? -1) >= 2, blocked: (f) => (f.job && f.job.stage >= 1 && f.job.crew === "Unassigned" ? "No crew assigned" : null) },
  { id: "build", label: "Install", section: "production", done: (f) => (f.job?.stage ?? -1) >= 4 },
  { id: "qc", label: "Quality check", section: "production", done: (f) => (f.job?.stage ?? -1) >= 5 },
  { id: "invoice", label: "Invoice sent", section: "financials", done: (f) => (f.job?.stage ?? -1) >= 5 },
];

export function milestones(f: WorkspaceFacts, type: JobType = "retail"): Milestone[] {
  let currentSet = false;
  return BASE.filter((m) => !m.types || m.types.includes(type)).map((m) => {
    if (m.done(f)) return { id: m.id, label: m.label, section: m.section, status: "done" as const };
    const why = m.blocked?.(f) ?? null;
    if (!currentSet) { currentSet = true; return why ? { id: m.id, label: m.label, section: m.section, status: "blocked" as const, note: why } : { id: m.id, label: m.label, section: m.section, status: "current" as const }; }
    return { id: m.id, label: m.label, section: m.section, status: why ? "blocked" as const : "upcoming" as const, ...(why ? { note: why } : {}) };
  });
}

const ACTIONS: Record<string, string> = {
  inspection: "Schedule inspection", report: "Complete property inspection", measure: "Get measurements",
  claim: "File insurance claim", estimate: "Create estimate", proposal: "Create proposal from estimate", signature: "Request signature",
  materials: "Order materials", crew: "Schedule crew", build: "Track install", qc: "Complete QC", invoice: "Send invoice",
};

/** First milestone not done → the one thing to do next. */
export function nextAction(ms: Milestone[]): { id: string; label: string; section: Section } | null {
  const m = ms.find((x) => x.status === "current" || x.status === "blocked");
  return m ? { id: m.id, label: ACTIONS[m.id] ?? m.label, section: m.section } : null;
}

export function progress(ms: Milestone[]): number {
  return ms.length ? Math.round((ms.filter((m) => m.status === "done").length / ms.length) * 100) : 0;
}

/** Which section each role lands on first. Sections still need permission checks. */
export function defaultSection(role: string): Section {
  if (role === "sales" || role === "sales_manager") return "inspection";
  if (role === "pm" || role === "crew") return "production";
  if (role === "office") return "documents";
  return "overview";
}

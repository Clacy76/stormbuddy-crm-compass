/**
 * Stormy skill registry and intent router. Pure data + functions so the chat
 * server, the Stormy page and tests share one source of truth.
 *
 * Status meanings (shown to users exactly as labeled):
 *  - working:    Stormy can do it now with a real tool.
 *  - draft:      Stormy writes text for a person to review and send/post themselves.
 *  - handoff:    Stormy opens the right screen or specialist; a person finishes there.
 *  - planned:    not built yet — Stormy says so and points at the page if one exists.
 */
import type { Action, Area } from "./permissions";

export type SkillStatus = "working" | "draft" | "handoff" | "planned";
export type SkillCategory =
  | "navigation" | "lead_generation" | "sales_follow_up" | "proposals" | "appointments" | "storm"
  | "operations" | "reports" | "social" | "executive" | "training" | "supplements";

/** Action kinds that always need a person's explicit approval; Stormy never does these itself. */
export const CONFIRM_KINDS = ["outbound_message", "order", "spending", "approval", "supplement_submit", "adjuster_correspondence", "irreversible"] as const;
export type ConfirmKind = (typeof CONFIRM_KINDS)[number];

export interface StormySkill {
  id: SkillCategory;
  label: string;
  status: SkillStatus;
  summary: string;
  /** Chat tools this skill uses. Each must exist in the server tool set. */
  tools: string[];
  /** Permission needed to use the tools; null = any company member. */
  perm: { area: Area; action: Action } | null;
  page?: string;
  /** Things in this area that stay with a person (never automated by Stormy). */
  needsPerson?: ConfirmKind[];
  limits?: string;
  keywords: string[];
}

export const STORMY_SKILLS: StormySkill[] = [
  { id: "navigation", label: "Find my way around", status: "working", summary: "Opens any StormBuddy screen you ask for.", tools: ["openPage"], perm: null, keywords: ["open", "take me", "show me", "go to", "where is", "navigate"] },
  { id: "storm", label: "Storm intelligence", status: "working", summary: "Checks if an address was hit by hail and summarizes recent hail reports.", tools: ["checkHail", "stormSummary"], perm: null, page: "/dashboard/storm", keywords: ["hail", "storm", "hit", "weather", "radar", "wind"] },
  { id: "lead_generation", label: "Lead generation", status: "working", summary: "Adds new leads you give it. Buying leads stays on the Lead Generation page.", tools: ["addLead"], perm: { area: "leads", action: "create" }, page: "/dashboard/lead-generation", needsPerson: ["spending"], limits: "Cannot purchase leads or contact lead providers.", keywords: ["new lead", "add lead", "prospect", "lead gen", "lead generation", "buy leads", "canvass", "knock"] },
  { id: "sales_follow_up", label: "Sales follow-up", status: "draft", summary: "Reviews your leads and writes follow-up texts or emails for you to send.", tools: ["listLeads"], perm: { area: "leads", action: "view" }, page: "/dashboard/leads", needsPerson: ["outbound_message"], limits: "Never sends messages itself.", keywords: ["follow up", "follow-up", "pipeline", "my leads", "text the", "email the", "call back"] },
  { id: "proposals", label: "Proposals", status: "working", summary: "Pulls the lead, photos, measurements and hail history, then saves a proposal draft.", tools: ["gatherProposalFacts", "createProposal"], perm: { area: "proposals", action: "create" }, page: "/dashboard/proposals", needsPerson: ["outbound_message"], limits: "Sending for signature is done by a person in Documents.", keywords: ["proposal", "estimate", "quote", "bid"] },
  { id: "appointments", label: "Appointments", status: "working", summary: "Books inspections, follow-ups and meetings on the calendar.", tools: ["addAppointment"], perm: { area: "appointments", action: "create" }, page: "/dashboard/calendar", keywords: ["appointment", "schedule", "book", "calendar", "inspection", "meeting"] },
  { id: "operations", label: "Jobs, crews & materials", status: "handoff", summary: "Creates a job from a closed deal; opens crews, schedule and material orders for you to finish.", tools: ["addJob"], perm: { area: "jobs", action: "create" }, page: "/dashboard/jobs", needsPerson: ["order", "spending"], limits: "Never places material orders. QXO ordering is not connected.", keywords: ["job", "crew", "material", "order", "schedule production", "supplier", "qxo", "delivery"] },
  { id: "reports", label: "Business reports", status: "working", summary: "Answers sales, leads, jobs, pipeline and appointment questions from your records.", tools: ["companyReport"], perm: { area: "leads", action: "view" }, page: "/dashboard/analytics", keywords: ["how many", "report", "sales this month", "revenue", "how are we doing", "numbers"] },
  { id: "social", label: "Social content drafts", status: "draft", summary: "Writes social post drafts for you to copy and post.", tools: [], perm: null, needsPerson: ["outbound_message"], limits: "No social accounts are connected; nothing is posted.", keywords: ["social", "facebook", "instagram", "post", "caption", "tiktok"] },
  { id: "executive", label: "Executive tasks", status: "planned", summary: "Task lists and delegation for owners.", tools: [], perm: null, limits: "Not built yet.", keywords: ["task", "to-do", "todo", "delegate", "remind me"] },
  { id: "training", label: "SBU training guidance", status: "handoff", summary: "Explains how StormBuddy works and opens Academy and the manuals.", tools: ["openPage"], perm: null, page: "/dashboard/academy", keywords: ["how do i", "training", "academy", "manual", "guide", "learn", "sbu"] },
  { id: "supplements", label: "Macy Supplements hand-off", status: "handoff", summary: "Gathers the job and claim details you can see and opens Macy Supplements.", tools: ["handoffToMacy"], perm: { area: "jobs", action: "view" }, page: "/dashboard/supplements", needsPerson: ["supplement_submit", "adjuster_correspondence", "spending"], limits: "Stormy cannot submit a supplement, pay for one, or write to an adjuster.", keywords: ["supplement", "macy", "maisie", "maisy", "macey", "adjuster", "claim", "xactimate"] },
];

export const STATUS_LABEL: Record<SkillStatus, string> = { working: "Working", draft: "Drafts only", handoff: "Opens the right screen", planned: "Planned" };

/** Pick the best skill for a sentence. Longest matching keyword wins; null when nothing matches. */
export function routeIntent(text: string): StormySkill | null {
  const t = ` ${text.toLowerCase()} `;
  let best: { s: StormySkill; len: number } | null = null;
  for (const s of STORMY_SKILLS) for (const k of s.keywords) if (t.includes(k) && (!best || k.length > best.len)) best = { s, len: k.length };
  return best?.s ?? null;
}

export type PermCheck = (area: Area, action: Action) => boolean;

/** Tools the signed-in user may use. Skills whose permission fails contribute no tools. */
export function allowedTools(can: PermCheck): Set<string> {
  const out = new Set<string>();
  for (const s of STORMY_SKILLS) if (s.status !== "planned" && (!s.perm || can(s.perm.area, s.perm.action))) s.tools.forEach((t) => out.add(t));
  return out;
}

/** True for anything Stormy must leave to a person. */
export const needsConfirmation = (kind: string): boolean => (CONFIRM_KINDS as readonly string[]).includes(kind);

/** The capability list given to the model, so it never claims more than the registry says. */
export function skillPrompt(allowed: Set<string>): string {
  return STORMY_SKILLS.map((s) => {
    const usable = s.tools.length === 0 || s.tools.every((t) => allowed.has(t));
    const state = !usable ? "NOT AVAILABLE to this user (no permission)" : STATUS_LABEL[s.status];
    return `- ${s.label} [${state}]: ${s.summary}${s.limits ? ` Limit: ${s.limits}` : ""}${s.page ? ` Page: ${s.page}` : ""}`;
  }).join("\n");
}

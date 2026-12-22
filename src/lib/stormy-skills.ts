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
  | "navigation" | "jobs" | "pipeline" | "lead_generation" | "sales_follow_up" | "estimates" | "proposals" | "appointments" | "storm"
  | "operations" | "reports" | "prospecting" | "social" | "executive" | "training" | "supplements" | "storm_response" | "marketing" | "leads" | "measurements" | "finance";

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
  /** Stricter permission for individual tools (e.g. writes) inside this skill. */
  toolPerm?: Record<string, { area: Area; action: Action }>;
  /** Tools that change data; the chat asks the user to confirm before they run. */
  writes?: string[];
  page?: string;
  /** Things in this area that stay with a person (never automated by Stormy). */
  needsPerson?: ConfirmKind[];
  limits?: string;
  keywords: string[];
}

export const STORMY_SKILLS: StormySkill[] = [
  { id: "storm_response", label: "First on the Door coordination", status: "working", summary: "Reads authorized monitored property alerts and held response drafts, highlights blockers and links to contractor review.", tools: ["stormResponsePlan"], perm: { area: "leads", action: "view" }, page: "/dashboard/first-on-the-door", needsPerson: ["outbound_message"], limits: "Never sends, books automatically, purchases tiers or exchanges private agent chats. Partner connection pending; prices are proposed only. Core roofer alerts remain included.", keywords: ["first on the door", "storm response", "harborshield coordination", "concierge coordination"] },
  { id: "leads", label: "Leads: find, open, update", status: "working", summary: "Finds leads by name, address or phone, opens the full lead on screen, and updates lead fields after you confirm. Checks for an existing lead at the address before creating one.", tools: ["findLead", "openLead", "updateLead", "addLeadNote", "prepareImportedLeadNavigation", "confirmImportedLeadNavigation"], perm: { area: "leads", action: "view" }, toolPerm: { updateLead: { area: "leads", action: "edit" }, addLeadNote: { area: "leads", action: "edit" } }, writes: ["updateLead"], page: "/dashboard/leads", limits: "Deleting leads stays on the Leads page.", keywords: ["pull up", "open lead", "find lead", "look up", "lookup", "update lead", "change status", "lead for"] },
  { id: "measurements", label: "Roof measurement", status: "working", summary: "Runs the built-in roof scan for a lead after you confirm and saves it to that lead, including solar data when Google has it.", tools: ["measureRoofForLead"], perm: { area: "leads", action: "edit" }, writes: ["measureRoofForLead"], page: "/dashboard/measurements", needsPerson: ["spending"], limits: "Uses the company's included measurement allowance after verifying active CRM access. Siding, walls, roof lines and solar estimates are finished in the lead's More measurements panel. Some homes have no Google roof data.", keywords: ["measure", "measurement", "roof scan", "squares", "run roof"] },
  { id: "navigation", label: "Find my way around", status: "working", summary: "Opens any StormBuddy screen you ask for.", tools: ["openPage", "openLeadReport"], perm: null, keywords: ["pull measurements", "measurements", "property inspection", "health report", "open", "take me", "show me", "go to", "where is", "navigate"] },
  { id: "storm", label: "Storm intelligence", status: "working", summary: "Checks if an address was hit by hail and summarizes recent hail reports.", tools: ["checkHail", "stormSummary", "hailHistory"], perm: null, page: "/dashboard/storm", limits: "Hail history by address is radar (about 2 years). Wind reports are today/yesterday only.", keywords: ["hail history", "hail report", "hail", "storm", "hit", "weather", "radar", "wind"] },
  { id: "prospecting", label: "Team prospecting plan", status: "working", summary: "Recommends a distinct Where to Knock area per authorized sales rep for a day, with storm date, radar-estimated hail size, assumed window and suggested activity targets, then links to the Daily Team Plan for a manager to review.", tools: ["prospectingPlan"], perm: { area: "leads", action: "view" }, page: "/dashboard/plan", needsPerson: ["approval", "outbound_message"], limits: "Read-only. Never saves, publishes, assigns or sends; a manager saves a draft or publishes in the Daily Team Plan editor. Areas are radar estimates and territory navigation targets — not damage, eligibility, routing or a door list. Windows are assumptions; verify each policy. Reps see only their own view.", keywords: ["where should", "where to knock", "prospect tomorrow", "prospect today", "salespeople", "sales team knock", "territories", "territory", "who knocks where"] },
  { id: "lead_generation", label: "Lead generation", status: "working", summary: "Adds new leads you give it after you confirm. Buying leads stays on the Lead Generation page.", tools: ["addLead"], perm: { area: "leads", action: "create" }, writes: ["addLead"], page: "/dashboard/lead-generation", needsPerson: ["spending"], limits: "Cannot purchase leads or contact lead providers.", keywords: ["new lead", "add lead", "prospect", "lead gen", "lead generation", "buy leads", "canvass", "knock"] },
  { id: "pipeline", label: "Pipeline Q&A", status: "working", summary: "Counts leads by stage, upcoming appointments, saved proposals, sold jobs and follow-ups due, with rep and stage filters.", tools: ["pipelineQuestion"], perm: { area: "leads", action: "view" }, page: "/dashboard/leads", limits: "Proposal accept/decline status isn't tracked.", keywords: ["pipeline", "how many leads", "lead stage", "open proposals", "sold jobs", "follow-ups due", "who should i call"] },
  { id: "sales_follow_up", label: "Sales follow-up", status: "working", summary: "Finds follow-ups due and writes texts or emails for you to send.", tools: ["pipelineQuestion", "listLeads"], perm: { area: "leads", action: "view" }, page: "/dashboard/leads", needsPerson: ["outbound_message"], limits: "Never sends messages itself.", keywords: ["follow up", "follow-up", "my leads", "text the", "email the", "call back"] },
  { id: "estimates", label: "Guided estimates", status: "working", summary: "Finds an authorized lead and opens its saved guided estimate checklist with contextual required steps and exact draft progress.", tools: ["findLead", "openEstimate"], perm: { area: "proposals", action: "create" }, page: "/dashboard/estimates", limits: "Stormy asks only for missing facts and never invents data, completes review, or turns an estimate into a proposal. Server checks require explicit human completion first.", keywords: ["estimate", "quote", "bid"] },
  { id: "proposals", label: "Proposals", status: "working", summary: "Pulls the lead, photos, measurements and hail history, then saves a proposal draft.", tools: ["gatherProposalFacts", "createProposal"], perm: { area: "proposals", action: "create" }, page: "/dashboard/proposals", needsPerson: ["outbound_message"], limits: "Sending for signature is done by a person in Documents. Estimate requests use the separate Estimates skill.", keywords: ["proposal"] },
  { id: "appointments", label: "Scheduling", status: "working", summary: "Reads the calendar, suggests open times, flags conflicts, and books or moves appointments after you confirm.", tools: ["calendarAvailability", "addAppointment", "rescheduleAppointment"], perm: { area: "appointments", action: "view" }, toolPerm: { addAppointment: { area: "appointments", action: "create" }, rescheduleAppointment: { area: "appointments", action: "edit" } }, writes: ["addAppointment", "rescheduleAppointment"], page: "/dashboard/calendar", limits: "Assumes 1-hour appointments, 8am–6pm, unless told otherwise. Crew calendars aren't included.", keywords: ["appointment", "schedule", "book", "calendar", "inspection", "meeting", "reschedule", "move my", "free time", "am i free", "available", "conflict"] },
  { id: "jobs", label: "Job summaries", status: "working", summary: "Status, milestones, crew, start date, blockers and next action for your jobs.", tools: ["jobSummaries", "operationsLookup"], perm: { area: "jobs", action: "view" }, page: "/dashboard/jobs", limits: "Jobs don't store task lists; 'upcoming' comes from stage, start date and calendar.", keywords: ["job status", "job summary", "jobs", "blocker", "blocked", "milestone", "crew on", "what's next on"] },
  { id: "operations", label: "Create jobs · crews & materials", status: "handoff", summary: "Creates a job from a closed deal after you confirm; opens schedule and material orders for you to finish.", tools: ["addJob"], perm: { area: "jobs", action: "create" }, writes: ["addJob"], page: "/dashboard/materials", needsPerson: ["order", "spending", "approval"], limits: "Only the company owner may add, edit, approve, pay, invite or assign crews/vendors. Approved-vendor lookups are read-only. Material ordering through Stormy is deferred; never places orders.", keywords: ["create job", "crew", "material", "order", "supplier", "qxo", "delivery"] },
  { id: "reports", label: "Business reports", status: "working", summary: "Leads, sources, win rate, active and invoiced job value, proposals and appointments — and says plainly which numbers aren't tracked.", tools: ["businessReport"], perm: { area: "leads", action: "view" }, page: "/dashboard/analytics", limits: "Money in/out, payroll and net cash come from the Company money skill.", keywords: ["how many sales", "report", "sales this month", "how are we doing", "numbers", "win rate"] },
  { id: "marketing", label: "Stormy Marketing Center", status: "working", summary: "Reads company marketing drafts, approvals and calendar; generates and saves original local content using approved brand facts when the separate paid marketing entitlement is active.", tools: ["openPage", "marketingWorkspace", "draftMarketingContent"], perm: { area: "campaigns", action: "view" }, toolPerm: { draftMarketingContent: { area: "campaigns", action: "edit" } }, page: "/dashboard/marketing", needsPerson: ["outbound_message", "spending", "approval"], limits: "Optional marketing add-on, not the $75 operations assistant or phone agents. Proposed Starter $99/Pro $199/Growth $349; no checkout or automatic publishing. Official tenant OAuth clients are unconfigured. Never approves, publishes, sends, charges or creates accounts; no ranking or lead promises. Human review and manual export available.", keywords: ["marketing", "email blast", "email campaign", "newsletter", "mass email", "bulk email", "website", "seo", "blog", "brand profile", "review response", "google business", "linkedin"] },
  { id: "social", label: "Social content drafts", status: "working", summary: "Writes social post drafts for you to copy and post.", tools: [], perm: null, needsPerson: ["outbound_message"], limits: "No social accounts are connected; nothing is posted.", keywords: ["social", "facebook", "instagram", "post", "caption", "tiktok"] },
  { id: "executive", label: "Executive tasks", status: "working", summary: "Keeps the company task list: adds tasks, assigns them to team members with due dates, lists what is open or overdue, and marks tasks done after you confirm.", tools: ["listTasks", "addTask", "completeTask"], perm: null, writes: ["addTask", "completeTask"], page: "/dashboard/stormy", limits: "Owners, office, project and sales managers can add or close tasks; everyone in the company can read them. No reminder texts or emails are sent.", keywords: ["task", "to-do", "todo", "delegate", "remind me", "assign"] },
  { id: "finance", label: "Company money & payroll", status: "working", summary: "Tells owners what the company is billing, collecting, spending and netting from the Accounting ledger, and records payroll or payouts (employees, sales reps, labor companies, vendors) in the ledger after you confirm.", tools: ["financeReport", "recordPayroll"], perm: { area: "accounting", action: "view" }, toolPerm: { recordPayroll: { area: "payroll", action: "create" } }, writes: ["recordPayroll"], page: "/dashboard/accounting", needsPerson: ["spending"], limits: "Never sends money. Payouts are recorded as Scheduled; someone pays outside StormBuddy and marks them Paid. Numbers are only as complete as the Accounting ledger.", keywords: ["how much money", "making", "profit", "expenses", "payroll", "pay ", "ledger", "cash", "collected", "receivable", "revenue"] },
  { id: "training", label: "SBU training guidance", status: "working", summary: "Recommends Academy and the right manuals for your role and topic.", tools: ["trainingPaths", "openPage"], limits: "Course progress isn't synced; individual lesson links inside the Academy aren't wired yet.", perm: null, page: "/dashboard/academy", keywords: ["how do i", "training", "academy", "manual", "guide", "learn", "sbu"] },
  { id: "supplements", label: "Stormy Supplements", status: "working", summary: "Finds the exact job and its open supplement, reopens the draft, shows the saved evidence with its source and what is missing, and after you confirm starts the analysis (powered by Macy specialist analysis). You review every line.", tools: ["macyStatus", "startMacyAnalysis", "handoffToMacy"], perm: { area: "jobs", action: "view" }, toolPerm: { startMacyAnalysis: { area: "jobs", action: "edit" } }, writes: ["startMacyAnalysis"], page: "/dashboard/supplements", needsPerson: ["supplement_submit", "adjuster_correspondence", "spending"], limits: "Sends only the carrier estimate and notes saved on the draft and, if you choose, roof measurements saved on its linked lead. Photos, files and price sheets are added by you in the editor; Stormy never examines saved photo contents. Stormy cannot start a draft, approve lines, pay, submit a supplement, or write to an adjuster. Re-runs of reviewed supplements happen on the Supplements page.", keywords: ["supplement", "supplements", "carrier estimate", "macy", "maisie", "maisy", "macey", "adjuster", "claim", "xactimate"] }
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
  for (const s of STORMY_SKILLS) {
    if (s.status === "planned" || (s.perm && !can(s.perm.area, s.perm.action))) continue;
    for (const t of s.tools) { const p = s.toolPerm?.[t]; if (!p || can(p.area, p.action)) out.add(t); }
  }
  return out;
}

/** Tools that change records and must be confirmed in the chat before running. */
export const WRITE_TOOLS = new Set(STORMY_SKILLS.flatMap((s) => s.writes ?? []));

/** True for anything Stormy must leave to a person. */
export const needsConfirmation = (kind: string): boolean => (CONFIRM_KINDS as readonly string[]).includes(kind);

/** The capability list given to the model, so it never claims more than the registry says. */
export function skillPrompt(allowed: Set<string>): string {
  return STORMY_SKILLS.map((s) => {
    const usable = s.tools.length === 0 || s.tools.some((t) => allowed.has(t));
    const state = !usable ? "NOT AVAILABLE to this user (no permission)" : STATUS_LABEL[s.status];
    return `- ${s.label} [${state}]: ${s.summary}${s.limits ? ` Limit: ${s.limits}` : ""}${s.page ? ` Page: ${s.page}` : ""}${usable && s.tools.some((t) => !allowed.has(t)) ? ` (not allowed for this user: ${s.tools.filter((t) => !allowed.has(t)).join(", ")})` : ""}`;
  }).join("\n");
}

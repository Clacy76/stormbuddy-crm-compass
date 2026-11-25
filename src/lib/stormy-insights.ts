/**
 * Pure read-side logic behind Stormy's job, pipeline, report, scheduling and
 * training answers. Inputs are records the user is already allowed to read
 * (the server fetches them as the user, so database rules apply).
 */
import type { Role } from "./permissions";

export const JOB_STAGES = ["Sold", "Materials", "Scheduled", "In Progress", "Inspection", "Invoiced"] as const;
export interface JobRec { id: string; customer?: string; address?: string; type?: string; stage?: number; crew?: string; value?: number; start?: string }
export interface LeadRec { id: string; name?: string; address?: string; status?: string; rep?: string; value?: number; created?: string; source?: string }
export interface EventRec { id: string; leadId?: string; title?: string; date?: string; time?: string; category?: string; client?: string; duration?: number }
export interface ProposalRec { id: number | string; customer?: string; address?: string; created_at?: string; lead_rec_id?: string | null }

const lc = (s?: string) => (s ?? "").toLowerCase();
const matches = (q: string, ...f: (string | undefined)[]) => !q || f.some((x) => lc(x).includes(lc(q)));

// ---------------------------------------------------------------- jobs
export function jobSummary(j: JobRec) {
  const stage = Math.max(0, Math.min(5, Number(j.stage ?? 0)));
  const blockers: string[] = [];
  const crew = (j.crew ?? "").trim();
  if (!crew || /unassigned/i.test(crew)) blockers.push("No crew assigned");
  if (!j.start || /tbd/i.test(j.start)) blockers.push("No start date set");
  if (!Number(j.value)) blockers.push("No contract value entered");
  const done = stage === 5;
  const next = done ? "Collect payment and close out"
    : blockers.includes("No crew assigned") ? "Assign a crew"
    : blockers.includes("No start date set") ? "Set the start date"
    : `Move to ${JOB_STAGES[stage + 1]}`;
  return {
    id: j.id, customer: j.customer ?? "", address: j.address ?? "", scope: j.type ?? "",
    status: JOB_STAGES[stage], milestonesDone: JOB_STAGES.slice(0, stage + 1), nextMilestone: done ? null : JOB_STAGES[stage + 1],
    crew: crew || "Unassigned", start: j.start || "TBD", value: Number(j.value) || 0, blockers, nextAction: next,
  };
}

export function summarizeJobs(jobs: JobRec[], f: { query?: string | undefined; status?: string | undefined; onlyBlocked?: boolean | undefined } = {}) {
  const all = jobs.map(jobSummary);
  const list = all.filter((j) => matches(f.query ?? "", j.id, j.customer, j.address, j.crew) && (!f.status || lc(j.status) === lc(f.status)) && (!f.onlyBlocked || j.blockers.length > 0));
  const byStatus = Object.fromEntries(JOB_STAGES.map((s) => [s, all.filter((j) => j.status === s).length]));
  return { total: all.length, matched: list.length, byStatus, jobs: list.slice(0, 25), truncated: list.length > 25,
    notTracked: "Individual task lists and per-crew calendars are not stored on jobs; upcoming work comes from stage, start date and calendar items." };
}

// ---------------------------------------------------------------- pipeline
export const LEAD_STAGES = ["New", "Contacted", "Inspection", "Proposal", "Won", "Lost"] as const;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

export function upcoming(events: EventRec[], today: string, days = 14) {
  return events.filter((e) => e.date && e.date >= today && daysBetween(today, e.date) <= days)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
}

export function pipeline(d: { leads: LeadRec[]; jobs: JobRec[]; events: EventRec[]; proposals: ProposalRec[] }, today: string, f: { rep?: string | undefined; status?: string | undefined; followUpDays?: number | undefined } = {}) {
  const leads = d.leads.filter((l) => matches(f.rep ?? "", l.rep));
  const byStage = Object.fromEntries(LEAD_STAGES.map((s) => [s, leads.filter((l) => l.status === s).length]));
  const stageList = f.status ? leads.filter((l) => lc(l.status) === lc(f.status)) : [];
  const fu = f.followUpDays ?? 3;
  const followUps = leads.filter((l) => (l.status === "New" || l.status === "Contacted") && l.created && daysBetween(l.created, today) >= fu);
  const noDate = leads.filter((l) => !l.created).length;
  const openValue = leads.filter((l) => l.status !== "Won" && l.status !== "Lost").reduce((s, l) => s + (Number(l.value) || 0), 0);
  return {
    totalLeads: leads.length, byStage, openPipelineValue: openValue,
    leadsInRequestedStage: stageList.slice(0, 25).map((l) => ({ id: l.id, name: l.name, address: l.address, rep: l.rep, value: l.value })),
    upcomingAppointments: upcoming(d.events, today).slice(0, 15).map((e) => ({ id: e.id, title: e.title, client: e.client, date: e.date, time: e.time })),
    savedProposals: d.proposals.length, leadsAtProposalStage: byStage["Proposal"] ?? 0,
    soldJobs: d.jobs.length, wonLeads: byStage["Won"] ?? 0,
    followUpsDue: followUps.slice(0, 25).map((l) => ({ id: l.id, name: l.name, status: l.status, rep: l.rep, daysOld: daysBetween(l.created!, today) })),
    followUpRule: `New or Contacted leads created ${fu}+ days ago`,
    caveats: [
      ...(noDate ? [`${noDate} lead(s) have no created date, so they can't be checked for follow-up`] : []),
      "Proposal accept/decline status isn't tracked; 'saved proposals' counts every saved proposal.",
    ],
  };
}

// ---------------------------------------------------------------- reports
export const MISSING_METRICS = ["Cash collected / payments received", "Job costs and profit margin", "Close rate by lead source over time", "Revenue by month before records were kept here"];

export function report(d: { leads: LeadRec[]; jobs: JobRec[]; events: EventRec[]; proposals: ProposalRec[] }, month: string) {
  const inMonth = (s?: string) => !!s && s.startsWith(month);
  const monthLeads = d.leads.filter((l) => inMonth(l.created));
  const won = d.leads.filter((l) => l.status === "Won");
  const decided = d.leads.filter((l) => l.status === "Won" || l.status === "Lost").length;
  const bySource = d.leads.reduce<Record<string, number>>((m, l) => { const k = l.source || "Unknown"; m[k] = (m[k] ?? 0) + 1; return m; }, {});
  const active = d.jobs.filter((j) => Number(j.stage ?? 0) < 5);
  const invoiced = d.jobs.filter((j) => Number(j.stage ?? 0) === 5);
  return {
    month,
    newLeadsThisMonth: monthLeads.length, totalLeads: d.leads.length, leadsBySource: bySource,
    wonLeads: won.length, winRateOfDecidedLeads: decided ? Math.round((won.length / decided) * 100) : null,
    activeJobs: active.length, activeJobValue: active.reduce((s, j) => s + (Number(j.value) || 0), 0),
    invoicedJobs: invoiced.length, invoicedJobValue: invoiced.reduce((s, j) => s + (Number(j.value) || 0), 0),
    proposalsSavedThisMonth: d.proposals.filter((p) => inMonth(p.created_at)).length,
    appointmentsThisMonth: d.events.filter((e) => inMonth(e.date)).length,
    notAvailable: MISSING_METRICS,
    note: "Sold-this-month isn't exact: jobs don't store a sold date, so jobs are counted by current stage.",
  };
}

// ---------------------------------------------------------------- scheduling
const toMin = (t?: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(t ?? ""); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const DEFAULT_DURATION = 60;

/** Calendar items that overlap date+time for `duration` minutes. Items without a time are not counted. */
export function conflicts(events: EventRec[], date: string, time: string, duration = DEFAULT_DURATION, ignoreId?: string) {
  const s = toMin(time); if (Number.isNaN(s)) return [];
  return events.filter((e) => e.id !== ignoreId && e.date === date && !Number.isNaN(toMin(e.time)) && toMin(e.time) < s + duration && s < toMin(e.time) + (e.duration ?? DEFAULT_DURATION));
}

/** Open start times on a day, on a 30-minute grid inside working hours. */
export function freeSlots(events: EventRec[], date: string, duration = DEFAULT_DURATION, startHour = 8, endHour = 18) {
  const out: string[] = [];
  for (let m = startHour * 60; m + duration <= endHour * 60; m += 30) if (!conflicts(events, date, toTime(m), duration).length) out.push(toTime(m));
  return out;
}

export function validAppointment(a: { title?: string; date?: string; time?: string }) {
  const errs: string[] = [];
  if (!a.title?.trim()) errs.push("title");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a.date ?? "") || Number.isNaN(Date.parse(a.date!))) errs.push("date (yyyy-mm-dd)");
  if (Number.isNaN(toMin(a.time))) errs.push("time (HH:MM)");
  return errs;
}

// ---------------------------------------------------------------- training
export interface Lesson { title: string; link: string; why: string }
const ACADEMY = "/dashboard/academy";
const G = (f: string) => `/docs/${f}`;
const COMMON: Lesson[] = [
  { title: "Storm Buddy University (Academy)", link: ACADEMY, why: "Video lessons and courses — open it to pick a lesson." },
  { title: "Complete Screen Guide & Glossary", link: G("StormBuddy_Screen_Guide_and_Glossary.pdf"), why: "Every screen explained with pictures." },
];
const BY_ROLE: Partial<Record<Role, Lesson[]>> = {
  sales: [{ title: "Sales Rep Manual", link: G("StormBuddy_Sales_Rep_Manual.pdf"), why: "Storm homes → lead → inspect → measure → propose → get paid." }],
  sales_manager: [{ title: "Sales Rep Manual", link: G("StormBuddy_Sales_Rep_Manual.pdf"), why: "What your reps follow day to day." }, { title: "Owner Manual", link: G("StormBuddy_Owner_Manual.pdf"), why: "Teams, permissions and reporting." }],
  owner: [{ title: "Owner Manual", link: G("StormBuddy_Owner_Manual.pdf"), why: "Set up the team, roles, money and jobs." }, { title: "Commercial Roofing Guide", link: G("StormBuddy_Commercial_Roofing_Guide.pdf"), why: "Properties, roof sections, takeoff and proposals." }],
  office: [{ title: "Owner Manual", link: G("StormBuddy_Owner_Manual.pdf"), why: "Documents, jobs, customers and money screens." }],
  pm: [{ title: "Owner Manual — jobs chapters", link: G("StormBuddy_Owner_Manual.pdf"), why: "Jobs, production schedule, crews and materials." }, { title: "Commercial Roofing Guide", link: G("StormBuddy_Commercial_Roofing_Guide.pdf"), why: "Low-slope sections and takeoff." }],
  admin: [{ title: "Super Admin Manual", link: G("StormBuddy_Super_Admin_Manual.pdf"), why: "Access rules and company separation." }],
};
export function trainingFor(role: Role, topic = "") {
  const list = [...(BY_ROLE[role] ?? []), ...COMMON];
  const t = lc(topic);
  const ranked = t ? [...list].sort((a, b) => Number(lc(b.title + b.why).includes(t)) - Number(lc(a.title + a.why).includes(t))) : list;
  return { role, lessons: ranked, progress: "Course progress isn't synced into StormBuddy; check it inside the Academy." };
}

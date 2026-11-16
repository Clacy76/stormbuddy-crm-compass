export type DailyPlanStatus = "draft" | "published";
export type DailyPlanAudience = "company" | "team" | "members";
export type PlanTargetBasis = "stored_metrics" | "editable_assumptions";
export interface PlanTerritory { id: string | null; label: string; source: string; source_date: string | null; kind: string }
export interface DailyPlanGoals {
  weekly_leads: number;
  daily_doors: number;
  daily_calls: number;
  daily_leads: number;
  daily_followups: number;
  daily_territories: number;
  basis: PlanTargetBasis;
  basis_note: string;
}
export const emptyPlanTerritory = (): PlanTerritory => ({ id: null, label: "", source: "Manual area entry", source_date: null, kind: "manual" });
export const emptyPlanGoals = (): DailyPlanGoals => ({ weekly_leads: 0, daily_doors: 0, daily_calls: 0, daily_leads: 0, daily_followups: 0, daily_territories: 0, basis: "editable_assumptions", basis_note: "Editable assumptions — no stored activity basis applied; these are targets, not forecasts." });

export interface DailyPlanInput {
  title: string;
  plan_date: string;
  start_time: string;
  end_time: string;
  timezone: string;
  meeting_location: string;
  target_area: string;
  target_lat: number | null;
  target_lng: number | null;
  instructions: string;
  checklist: string[];
  materials: string[];
  audience_type: DailyPlanAudience;
  team_id: string | null;
  member_ids: string[];
  series_id: string | null;
  week_start: string | null;
  territory: PlanTerritory;
  goals: DailyPlanGoals;
}

export interface DailyPlan extends DailyPlanInput {
  id: string;
  company_id: string;
  status: DailyPlanStatus;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface DailyPlanMember { user_id: string; role: string; name: string }
export interface DailyPlanTeam { id: string; name: string }
export interface DailyPlanRecipient { plan_id: string; user_id: string }
export interface DailyPlanAcknowledgement { plan_id: string; user_id: string; acknowledged_at: string }
export interface DailyPlanRead { plan_id: string; user_id: string; read_at: string }
export type DailyPlanManageScope = "company" | "managed_teams" | "none";
export interface DailyPlanWorkspace {
  canManage: boolean;
  manageScope: DailyPlanManageScope;
  currentUserId: string;
  plans: DailyPlan[];
  members: DailyPlanMember[];
  teams: DailyPlanTeam[];
  recipients: DailyPlanRecipient[];
  acknowledgements: DailyPlanAcknowledgement[];
  reads: DailyPlanRead[];
}

export function isValidTimeZone(value: string) {
  try { new Intl.DateTimeFormat("en-US", { timeZone: value }).format(); return true; }
  catch { return false; }
}

/** A plan's local calendar date, never the browser's or UTC's assumed date. */
export function dateForTimeZone(value: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(value);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function plansForToday(plans: DailyPlan[], now: Date) {
  return plans.filter((plan) => {
    if (plan.status !== "published" || !isValidTimeZone(plan.timezone)) return false;
    return plan.plan_date === dateForTimeZone(now, plan.timezone);
  });
}

export function parsePlanList(value: string) {
  return value.split("\n").map((item) => item.trim()).filter(Boolean);
}

export function validateDailyPlan(input: DailyPlanInput) {
  const errors: string[] = [];
  if (!input.title.trim() || input.title.trim().length > 120) errors.push("Enter a plan title of 120 characters or fewer.");
  const parsedDate = new Date(`${input.plan_date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.plan_date) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== input.plan_date) errors.push("Enter a valid plan date.");
  if ((input.series_id && !input.week_start) || (!input.series_id && input.week_start)) errors.push("Weekly series and week start must stay together.");
  if (input.week_start && (mondayForDate(input.week_start) !== input.week_start || input.plan_date < input.week_start || input.plan_date > weekDates(input.week_start, [6])[0]!)) errors.push("Daily assignments must remain inside their Monday–Sunday week.");
  if (!/^\d{2}:\d{2}$/.test(input.start_time) || !/^\d{2}:\d{2}$/.test(input.end_time) || input.end_time <= input.start_time) errors.push("End time must be after start time on the plan date.");
  if (!isValidTimeZone(input.timezone)) errors.push("Enter a valid IANA timezone, such as America/Chicago.");
  if (!input.meeting_location.trim()) errors.push("Enter a meeting location.");
  if (!input.target_area.trim()) errors.push("Enter a target knocking area or address.");
  if (!input.instructions.trim()) errors.push("Enter work instructions.");
  if (input.audience_type === "team" && !input.team_id) errors.push("Choose a team.");
  if (input.audience_type === "members" && input.member_ids.length === 0) errors.push("Select at least one teammate.");
  const pairValid = (input.target_lat === null && input.target_lng === null) || (input.target_lat !== null && input.target_lng !== null && Number.isFinite(input.target_lat) && Number.isFinite(input.target_lng) && Math.abs(input.target_lat) <= 90 && Math.abs(input.target_lng) <= 180);
  if (!pairValid) errors.push("Target coordinates must come from a valid address suggestion.");
  if (input.checklist.length > 40 || input.materials.length > 40 || [...input.checklist, ...input.materials].some((item) => item.length > 300)) errors.push("Keep each list to 40 items of 300 characters or fewer.");
  if (input.instructions.length > 8000) errors.push("Instructions must be 8,000 characters or fewer.");
  const targets = [input.goals.weekly_leads, input.goals.daily_doors, input.goals.daily_calls, input.goals.daily_leads, input.goals.daily_followups, input.goals.daily_territories];
  if (targets.some((value) => !Number.isInteger(value) || value < 0 || value > 100000)) errors.push("Targets must be whole numbers between 0 and 100,000.");
  if (targets.every((value) => value === 0)) errors.push("Set at least one weekly or daily activity target.");
  if (input.goals.basis_note.length > 500) errors.push("Keep the target basis note to 500 characters or fewer.");
  if (input.territory.id && (!input.territory.source.trim() || !input.territory.source_date)) errors.push("A suggested territory needs its real source and source date.");
  if ((input.series_id === null) !== (input.week_start === null)) errors.push("Weekly series information is incomplete.");
  return errors;
}

export function mondayForDate(date: string) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() - ((value.getUTCDay() + 6) % 7));
  return value.toISOString().slice(0, 10);
}

export function weekDates(date: string, weekdays: number[]) {
  const monday = new Date(`${mondayForDate(date)}T12:00:00Z`);
  return [...new Set(weekdays)].filter((day) => Number.isInteger(day) && day >= 0 && day <= 6).sort().map((day) => {
    const value = new Date(monday); value.setUTCDate(value.getUTCDate() + day); return value.toISOString().slice(0, 10);
  });
}

export function currentAcknowledgement(plan: DailyPlan, acknowledgements: DailyPlanAcknowledgement[], userId: string) {
  const acknowledgement = acknowledgements.find((row) => row.plan_id === plan.id && row.user_id === userId);
  if (!acknowledgement) return undefined;
  return Date.parse(acknowledgement.acknowledged_at) >= Date.parse(plan.updated_at) ? acknowledgement : undefined;
}

export function acknowledgementProgress(plan: DailyPlan, recipients: DailyPlanRecipient[], acknowledgements: DailyPlanAcknowledgement[]) {
  const assigned = recipients.filter((row) => row.plan_id === plan.id);
  const acknowledged = assigned.filter((row) => currentAcknowledgement(plan, acknowledgements, row.user_id));
  return { assigned: assigned.length, acknowledged: acknowledged.length };
}

/** Company-wide owner/admin, or existing sales/production managers limited to their recorded teams. */
export function dailyPlanManageScope(role: string): DailyPlanManageScope {
  if (role === "owner" || role === "admin") return "company";
  if (role === "sales_manager" || role === "pm") return "managed_teams";
  return "none";
}

export function canEditDailyPlan(workspace: DailyPlanWorkspace, plan: DailyPlan) {
  if (workspace.manageScope === "company") return true;
  return workspace.manageScope === "managed_teams" && plan.created_by === workspace.currentUserId && plan.audience_type === "team" && workspace.teams.some((team) => team.id === plan.team_id);
}

/** A later publish/update makes the plan unread again; read state never acknowledges it. */
export function unreadLeadershipPlans(plans: DailyPlan[], recipients: DailyPlanRecipient[], reads: DailyPlanRead[], userId: string) {
  return plans.filter((plan) => {
    if (plan.status !== "published" || !recipients.some((row) => row.plan_id === plan.id && row.user_id === userId)) return false;
    const read = reads.find((row) => row.plan_id === plan.id && row.user_id === userId);
    return !read || Date.parse(plan.updated_at) > Date.parse(read.read_at);
  });
}

/** Green leadership wins the panel treatment; the blue task badge remains independently visible. */
export function briefingSignal(unreadLeadership: number, pendingTasks: number) {
  return { tone: unreadLeadership > 0 ? "leadership" as const : pendingTasks > 0 ? "tasks" as const : "none" as const, showPendingBadge: pendingTasks > 0 };
}

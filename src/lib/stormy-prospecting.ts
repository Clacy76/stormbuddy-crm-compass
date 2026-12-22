/**
 * Stormy prospecting: turns the existing Where to Knock ranking into a per-rep recommendation that a
 * manager reviews inside the Daily Team Plan editor. Pure rules only; nothing here saves, publishes or sends.
 */
import type { KnockZone } from "./knock-zones";
import { emptyPlanGoals, type DailyPlanGoals, type DailyPlanInput, type DailyPlanManageScope } from "./daily-plan";

export const PROSPECT_SOURCE = "Stormy prospecting · Where to Knock · NOAA MRMS radar hail estimate";
export const PROSPECT_DISCLAIMER = "Hail sizes are radar estimates, not observed damage. The window and days left are assumptions from the selected claim window: verify actual individual policy/claim requirements; not established damage or eligibility.";
export const PROSPECT_TARGET_NOTE = "Each area is a territory navigation target, not turn-by-turn routing or a verified door list.";
export const PROSPECT_REVIEW_NOTE = "Nothing is saved, published or sent. A manager reviews each recommendation in the Daily Team Plan editor and chooses Save draft or Publish there.";
/** Roles counted as the sales roster. Managers are added only when asked. */
export const PROSPECT_REP_ROLES = ["sales"] as const;
export const PROSPECT_MAX_DAYS_AHEAD = 14;

export interface ProspectRep { user_id: string; name: string; role: string }
export interface ProspectSavedPlace { id: string; place: string; done: boolean }
export interface ProspectExistingPlan { id: string; status: "draft" | "published"; title: string; audience_type: string; team_id: string | null; created_by: string; territory_id: string | null; target_area: string; recipient_ids: string[] }
export interface ProspectSettings { miles: number; claimMonths: number; warnDays: number }
export interface ProspectZone {
  id: string; lat: number; lng: number;
  /** Storm day of the stored radar map. */
  stormDate: string;
  /** Largest radar-estimated hail size in the area, inches. */
  radarEstimatedInches: number;
  cells: number;
  assumedDeadline: string; assumedDaysLeft: number;
  label: string; labelKind: "saved_place" | "coordinates";
}
export interface ProspectPlanRef { id: string; status: "draft" | "published"; title: string; target_area: string }
export interface ProspectAssignment { rep: ProspectRep; zone: ProspectZone | null; existingPlan: ProspectPlanRef | null; notes: string[] }
export interface ProspectingPlan {
  ok: true;
  date: string; timezone: string; timezoneNote: string;
  scope: DailyPlanManageScope; canAssign: boolean;
  center: { lat: number; lng: number; label: string };
  settings: ProspectSettings;
  assignments: ProspectAssignment[];
  /** Ranked areas left over after every rep has one; shown as alternatives, never auto-assigned. */
  spareZones: ProspectZone[];
  zonesFound: number;
  excluded: { worked: number; alreadyAssigned: number };
  stalePlans: { id: string; title: string; staleRecipients: number }[];
  goals: DailyPlanGoals;
  notes: string[];
  disclaimers: string[];
  reviewPath: string;
}
export interface ProspectingUnavailable { ok: false; reason: string; needs: "home_area" | "date" | "roster" }
export type ProspectingResult = ProspectingPlan | ProspectingUnavailable;

/** Saved canvassing-list name when the zone was saved; otherwise plain coordinates. Never an invented place name. */
export function labelZone(zone: KnockZone, saved: ProspectSavedPlace[]): ProspectZone {
  const known = saved.find((item) => item.id === zone.id && item.place.trim());
  return {
    id: zone.id, lat: zone.lat, lng: zone.lng, stormDate: zone.day, radarEstimatedInches: zone.inches, cells: zone.cells,
    assumedDeadline: zone.deadline, assumedDaysLeft: zone.daysLeft,
    label: known ? `${known.place.trim()} (saved canvassing list)` : `Area near ${zone.lat.toFixed(3)}, ${zone.lng.toFixed(3)} (map coordinates)`,
    labelKind: known ? "saved_place" : "coordinates",
  };
}

/** Who a person may plan for: owners/admins and managers get reps they are authorized to see; a rep gets only themselves. */
export function prospectRoster(scope: DailyPlanManageScope, selfId: string, authorizedMembers: ProspectRep[], includeManagers: boolean): ProspectRep[] {
  if (scope === "none") return authorizedMembers.filter((member) => member.user_id === selfId);
  const roles: string[] = includeManagers ? [...PROSPECT_REP_ROLES, "sales_manager"] : [...PROSPECT_REP_ROLES];
  return authorizedMembers.filter((member) => roles.includes(member.role));
}

/** "today", "tomorrow" or YYYY-MM-DD, resolved against the company-local today. Null when not a usable planning date. */
export function resolveProspectDate(day: string | undefined, localToday: string): string | null {
  const shift = (days: number) => { const d = new Date(`${localToday}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
  const value = (day ?? "tomorrow").trim().toLowerCase();
  if (value === "today") return localToday;
  if (value === "tomorrow") return shift(1);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return null;
  return value >= localToday && value <= shift(PROSPECT_MAX_DAYS_AHEAD) ? value : null;
}

export interface ProspectInput {
  date: string; timezone: string; timezoneNote: string;
  scope: DailyPlanManageScope;
  center: { lat: number; lng: number; label: string };
  settings: ProspectSettings;
  /** Ranked by knockZones; order is preserved. */
  zones: KnockZone[];
  reps: ProspectRep[];
  saved: ProspectSavedPlace[];
  /** Plans already on this date that the person is allowed to see. */
  existingPlans: ProspectExistingPlan[];
  /** Current company members, used only to flag recipients who have left. Null when the person may not see the roster. */
  activeMemberIds: string[] | null;
  goals: DailyPlanGoals;
  partialData?: boolean;
  requestedReps?: number;
}

/**
 * One distinct ranked area per rep where the data allows. Areas marked worked, or already the target of a plan on
 * that date, are never handed to someone else; reps who already have a plan keep it instead of getting a duplicate.
 */
export function buildProspectingPlan(input: ProspectInput): ProspectingPlan {
  const worked = new Set(input.saved.filter((item) => item.done).map((item) => item.id));
  const ranked = input.zones.map((zone) => labelZone(zone, input.saved));
  const planned = new Set(input.existingPlans.map((plan) => plan.territory_id).filter((id): id is string => !!id));
  const open = ranked.filter((zone) => !worked.has(zone.id) && !planned.has(zone.id));
  const notes: string[] = [];
  const assignments: ProspectAssignment[] = input.reps.map((rep) => {
    const existing = input.existingPlans.find((plan) => plan.recipient_ids.includes(rep.user_id));
    if (existing) {
      const zone = ranked.find((candidate) => candidate.id === existing.territory_id) ?? null;
      return { rep, zone, existingPlan: { id: existing.id, status: existing.status, title: existing.title, target_area: existing.target_area }, notes: [`Already on the ${existing.status} plan "${existing.title}" for ${input.date}; open that plan instead of creating a duplicate.`] };
    }
    const zone = open.shift() ?? null;
    return { rep, zone, existingPlan: null, notes: zone ? [] : ["No distinct area is available for this rep from the stored data. None was invented; widen the distance or window, or share an area deliberately."] };
  });
  if (!input.reps.length) notes.push(input.scope === "managed_teams" ? "No sales reps are recorded on a team you manage." : "No active sales reps are recorded for this company.");
  if (input.requestedReps !== undefined && input.requestedReps !== input.reps.length) notes.push(`You asked about ${input.requestedReps} salespeople; the authorized roster shows ${input.reps.length}. Recommendations use the real roster.`);
  if (!ranked.length) notes.push(`No stored radar hail of 1" or larger within ${input.settings.miles} miles has an assumed ${input.settings.claimMonths}-month window ending in the next ${input.settings.warnDays} days. That can mean no qualifying hail or that stored radar history does not cover this area or period. No areas were invented.`);
  else if (assignments.some((row) => !row.zone && !row.existingPlan)) notes.push(`Only ${open.length + assignments.filter((row) => row.zone && !row.existingPlan).length} distinct unworked, unassigned areas were found for ${assignments.filter((row) => !row.existingPlan).length} reps without a plan.`);
  if (input.partialData) notes.push("Some stored radar map tiles could not be read, so this list may be incomplete.");
  if (input.scope === "none") notes.push("This is your own read-only view. Only an owner, administrator or your team manager can assign areas or publish a plan.");
  if (input.scope === "managed_teams") notes.push("Team managers publish one plan per managed team, so the per-rep areas are written into that team plan's instructions for review.");
  const stalePlans = input.activeMemberIds === null ? [] : input.existingPlans.map((plan) => ({ id: plan.id, title: plan.title, staleRecipients: plan.recipient_ids.filter((id) => !input.activeMemberIds!.includes(id)).length })).filter((plan) => plan.staleRecipients > 0);
  if (stalePlans.length) notes.push("A plan on this date lists someone who is no longer a company member; re-saving that plan refreshes its recipients.");
  return {
    ok: true, date: input.date, timezone: input.timezone, timezoneNote: input.timezoneNote, scope: input.scope, canAssign: input.scope !== "none",
    center: input.center, settings: input.settings, assignments, spareZones: open.slice(0, 8), zonesFound: ranked.length,
    excluded: { worked: ranked.filter((zone) => worked.has(zone.id)).length, alreadyAssigned: ranked.filter((zone) => !worked.has(zone.id) && planned.has(zone.id)).length },
    stalePlans, goals: input.goals, notes, disclaimers: [PROSPECT_DISCLAIMER, PROSPECT_TARGET_NOTE, PROSPECT_REVIEW_NOTE],
    reviewPath: `/dashboard/plan?prospect=${input.date}`,
  };
}

const zoneLine = (zone: ProspectZone, settings: ProspectSettings) => `${zone.label}: radar-estimated hail up to ${zone.radarEstimatedInches.toFixed(2)}" on ${zone.stormDate}; assumed ${settings.claimMonths}-month window, about ${zone.assumedDaysLeft} days left as of the plan date.`;

function baseDraft(plan: ProspectingPlan, zone: ProspectZone): Omit<DailyPlanInput, "title" | "audience_type" | "team_id" | "member_ids" | "instructions"> {
  return {
    plan_date: plan.date, start_time: "08:00", end_time: "17:00", timezone: plan.timezone,
    // Left blank on purpose: the manager must complete and review the plan before it can be saved.
    meeting_location: "", target_area: zone.label, target_lat: zone.lat, target_lng: zone.lng,
    checklist: [], materials: [], series_id: null, week_start: null,
    territory: { id: zone.id, label: zone.label, source: PROSPECT_SOURCE, source_date: zone.stormDate, kind: "storm_zone" },
    goals: { ...emptyPlanGoals(), ...plan.goals },
  };
}

/** Editor prefill for one rep (owner/admin scope). An unsaved form, never a saved or published plan. */
export function prospectRepDraft(plan: ProspectingPlan, assignment: ProspectAssignment): DailyPlanInput | null {
  if (!plan.canAssign || plan.scope !== "company" || !assignment.zone || assignment.existingPlan) return null;
  return {
    ...baseDraft(plan, assignment.zone), title: `Prospecting · ${assignment.rep.name}`.slice(0, 120),
    audience_type: "members", team_id: null, member_ids: [assignment.rep.user_id],
    instructions: `Stormy recommendation for review.\n${zoneLine(assignment.zone, plan.settings)}\n${PROSPECT_TARGET_NOTE}\n${PROSPECT_DISCLAIMER}`,
  };
}

/** Editor prefill for a managed team: one team plan, with each rep's recommended area listed in the instructions. */
export function prospectTeamDraft(plan: ProspectingPlan, team: { id: string; name: string }): DailyPlanInput | null {
  const rows = plan.assignments.filter((row) => row.zone && !row.existingPlan);
  const first = rows[0]?.zone;
  if (!plan.canAssign || !first) return null;
  return {
    ...baseDraft(plan, first), title: `Prospecting · ${team.name}`.slice(0, 120),
    audience_type: "team", team_id: team.id, member_ids: [],
    instructions: `Stormy recommendation for review. Recommended area per rep:\n${rows.map((row) => `- ${row.rep.name}: ${zoneLine(row.zone!, plan.settings)}`).join("\n")}\n${PROSPECT_TARGET_NOTE}\n${PROSPECT_DISCLAIMER}`.slice(0, 8000),
  };
}

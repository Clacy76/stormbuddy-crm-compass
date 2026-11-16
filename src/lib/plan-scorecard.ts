import { dateForTimeZone, type DailyPlanGoals } from "./daily-plan";

export interface DailyActivityLog {
  company_id: string;
  user_id: string;
  activity_date: string;
  timezone: string;
  doors_knocked: number;
  phone_calls_made: number | null;
  neighborhoods: string[];
  source: "manual";
  updated_at: string;
}

export interface ActivityTargetBasis {
  doors: number;
  calls: number;
  leads: number;
  followups: number;
  neighborhoods: number;
  activeDays: number;
  from: string;
  to: string;
  visibility: string;
}

export interface DailyScorecard {
  user_id: string;
  name: string;
  activity_date: string;
  timezone: string;
  plan_id: string | null;
  assigned: boolean;
  read: boolean;
  acknowledged: boolean;
  goals: DailyPlanGoals | null;
  doors: number | null;
  calls: number | null;
  crm_calls: number;
  manual_calls: number | null;
  manual_reported: boolean;
  neighborhoods: string[];
  leads: number;
  followups: number;
  lead_ids: string[];
  followup_ids: string[];
  week_start: string | null;
  week_leads: number;
  sources: { doors: string; calls: string; neighborhoods: string; leads: string; followups: string };
}

export function onLocalDate(timestamp: string | undefined, date: string, timezone: string) {
  if (!timestamp || !Number.isFinite(Date.parse(timestamp))) return false;
  return dateForTimeZone(new Date(timestamp), timezone) === date;
}

export function identityMatches(assignee: string, identities: Array<string | undefined>) {
  const value = assignee.trim().toLowerCase();
  return identities.some((identity) => identity?.trim() && value.includes(identity.trim().toLowerCase()));
}

/** CRM calls take precedence over a same-day manual total so one report never adds both. */
export function reportedCalls(crmCalls: number, manualCalls: number | null) {
  if (crmCalls > 0) return {
    value: crmCalls,
    manualSuppressed: (manualCalls ?? 0) > 0,
    source: `CRM outbound call records · provider call IDs (${crmCalls})${(manualCalls ?? 0) > 0 ? ` · manual total (${manualCalls}) shown separately, not added` : ""}`,
  };
  if (manualCalls !== null) return { value: manualCalls, manualSuppressed: false, source: "Manual Report Card · self-reported calls" };
  return { value: null, manualSuppressed: false, source: "No CRM or manual calls reported" };
}

/** NULL means nobody supplied a value; an explicit zero remains a known reported zero. */
export function sumReported(values: Array<number | null>) {
  const reported = values.filter((value): value is number => value !== null);
  return { value: reported.length ? reported.reduce((sum, value) => sum + value, 0) : null, reporters: reported.length };
}

/** Historical activity averages, never a claimed conversion rate or forecast. */
export function estimateDailyTargets(basis: ActivityTargetBasis): DailyPlanGoals {
  const total = basis.doors + basis.calls + basis.leads + basis.followups + basis.neighborhoods;
  if (!basis.activeDays || !total) return { weekly_leads: 0, daily_doors: 0, daily_calls: 0, daily_leads: 0, daily_followups: 0, daily_territories: 0, basis: "editable_assumptions", basis_note: "Editable assumptions — no stored activity basis is available; targets are not forecasts or conversion facts." };
  const average = (value: number) => Math.max(0, Math.round(value / basis.activeDays));
  return {
    weekly_leads: average(basis.leads) * 5,
    daily_doors: average(basis.doors),
    daily_calls: average(basis.calls),
    daily_leads: average(basis.leads),
    daily_followups: average(basis.followups),
    daily_territories: average(basis.neighborhoods),
    basis: "stored_metrics",
    basis_note: `Stored activity averages from ${basis.from} through ${basis.to}: ${basis.doors} manually logged doors, ${basis.calls} deduplicated reported calls, ${basis.leads} CRM leads and ${basis.followups} completed tasks across ${basis.activeDays} active days. Historical averages, not forecasts.`,
  };
}

export function emptyActivityLog(companyId: string, userId: string, date: string, timezone: string): DailyActivityLog {
  return { company_id: companyId, user_id: userId, activity_date: date, timezone, doors_knocked: 0, phone_calls_made: null, neighborhoods: [], source: "manual", updated_at: "" };
}

export function scorecardTarget(actual: number, target: number | undefined) {
  return { actual, target: target ?? 0, met: !!target && actual >= target };
}

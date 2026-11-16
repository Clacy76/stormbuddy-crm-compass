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
  doors: number;
  neighborhoods: string[];
  leads: number;
  followups: number;
  week_start: string | null;
  week_leads: number;
  sources: { doors: string; neighborhoods: string; leads: string; followups: string };
}

export function onLocalDate(timestamp: string | undefined, date: string, timezone: string) {
  if (!timestamp || !Number.isFinite(Date.parse(timestamp))) return false;
  return dateForTimeZone(new Date(timestamp), timezone) === date;
}

export function identityMatches(assignee: string, identities: Array<string | undefined>) {
  const value = assignee.trim().toLowerCase();
  return identities.some((identity) => identity?.trim() && value.includes(identity.trim().toLowerCase()));
}

/** Historical activity averages, never a claimed conversion rate or forecast. */
export function estimateDailyTargets(basis: ActivityTargetBasis): DailyPlanGoals {
  const total = basis.doors + basis.leads + basis.followups + basis.neighborhoods;
  if (!basis.activeDays || !total) return { weekly_leads: 0, daily_doors: 0, daily_leads: 0, daily_followups: 0, daily_territories: 0, basis: "editable_assumptions", basis_note: "Editable assumptions — no stored activity basis is available; targets are not forecasts or conversion facts." };
  const average = (value: number) => Math.max(0, Math.round(value / basis.activeDays));
  return {
    weekly_leads: average(basis.leads) * 5,
    daily_doors: average(basis.doors),
    daily_leads: average(basis.leads),
    daily_followups: average(basis.followups),
    daily_territories: average(basis.neighborhoods),
    basis: "stored_metrics",
    basis_note: `Stored activity averages from ${basis.from} through ${basis.to}: ${basis.doors} manually logged doors, ${basis.leads} CRM leads and ${basis.followups} completed tasks across ${basis.activeDays} active days. Historical averages, not forecasts.`,
  };
}

export function emptyActivityLog(companyId: string, userId: string, date: string, timezone: string): DailyActivityLog {
  return { company_id: companyId, user_id: userId, activity_date: date, timezone, doors_knocked: 0, neighborhoods: [], source: "manual", updated_at: "" };
}

export function scorecardTarget(actual: number, target: number | undefined) {
  return { actual, target: target ?? 0, met: !!target && actual >= target };
}

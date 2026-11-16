import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { currentAcknowledgement, dateForTimeZone, emptyPlanGoals, isValidTimeZone, mondayForDate, type DailyPlan, type DailyPlanGoals } from "./daily-plan";
import { identityMatches, onLocalDate, reportedCalls, type ActivityTargetBasis, type DailyActivityLog, type DailyScorecard } from "./plan-scorecard";
import { normalizeTasks, type OwnerTask } from "./stormy-finance";

const scorecardInput = z.object({ companyId: z.string().uuid(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), timezone: z.string().max(100) });
type Client = SupabaseClient<Database>;
type Member = { user_id: string; role: string; name: string; email: string };
type LeadRow = { rec_id: string; created_at: string; owner_id: string | null; assignees: string[] | null };
type CallRow = { user_id: string; call_key: string; created_at: string };

function validLocalDate(date: string, timezone: string) {
  const parsed = new Date(`${date}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date && isValidTimeZone(timezone);
}

async function authorizedMembers(client: Client, userId: string, companyId: string): Promise<Member[]> {
  const { data: membership, error: membershipError } = await client.from("company_members").select("role").eq("company_id", companyId).eq("user_id", userId).maybeSingle();
  if (membershipError || !membership) throw new Error("You are not a member of this company");
  let userIds: string[] | null = [userId];
  if (membership.role === "owner" || membership.role === "admin") userIds = null;
  else if (membership.role === "sales_manager" || membership.role === "pm") {
    const { data: teams, error: teamError } = await client.from("teams").select("id").eq("company_id", companyId).eq("manager_id", userId);
    if (teamError) throw new Error("Managed teams could not be loaded");
    const teamIds = (teams ?? []).map((team) => team.id);
    const { data: teamMembers, error: teamMemberError } = teamIds.length ? await client.from("team_members").select("user_id").eq("company_id", companyId).in("team_id", teamIds) : { data: [], error: null };
    if (teamMemberError) throw new Error("Managed teammates could not be loaded");
    userIds = [...new Set([userId, ...(teamMembers ?? []).map((member) => member.user_id)])];
  }
  let query = client.from("company_members").select("user_id,role").eq("company_id", companyId).order("created_at");
  if (userIds) query = query.in("user_id", userIds);
  const { data: rows, error } = await query;
  if (error) throw new Error("Scorecard members could not be loaded");
  const ids = (rows ?? []).map((row) => row.user_id);
  const { data: profiles, error: profileError } = ids.length ? await client.from("profiles").select("id,display_name,email").in("id", ids) : { data: [], error: null };
  if (profileError) throw new Error("Scorecard member names could not be loaded");
  return (rows ?? []).map((row) => ({ user_id: row.user_id, role: row.role, name: profiles?.find((p) => p.id === row.user_id)?.display_name || profiles?.find((p) => p.id === row.user_id)?.email || "Team member", email: profiles?.find((p) => p.id === row.user_id)?.email || "" }));
}

async function activityRows(client: Client, companyId: string, from: string, to: string) {
  const { data, error } = await client.from("crm_records").select("rec_id,created_at,owner_id,assignees").eq("company_id", companyId).eq("kind", "leads").order("created_at", { ascending: false }).limit(5000);
  if (error) throw new Error("CRM lead activity could not be loaded");
  const { data: taskRecord, error: taskError } = await client.from("company_records").select("data").eq("company_id", companyId).eq("kind", "tasks").maybeSingle();
  if (taskError) throw new Error("CRM follow-up activity could not be loaded");
  const { data: logs, error: logError } = await client.from("daily_activity_logs").select("*").eq("company_id", companyId).gte("activity_date", from).lte("activity_date", to);
  if (logError) throw new Error("Manual activity logs could not be loaded");
  const { data: calls, error: callError } = await client.rpc("daily_outbound_call_activity", { _company: companyId, _from: from, _to: to });
  if (callError) throw new Error(callError.message || "CRM call activity could not be loaded");
  return {
    leads: (data ?? []) as LeadRow[],
    tasks: normalizeTasks(taskRecord?.data).tasks,
    logs: (logs ?? []).map((log) => ({ ...log, neighborhoods: Array.isArray(log.neighborhoods) ? log.neighborhoods.filter((x): x is string => typeof x === "string") : [] })) as DailyActivityLog[],
    calls: (calls ?? []) as CallRow[],
  };
}

function crmCallsFor(activity: { calls: CallRow[] }, userId: string, date: string, timezone: string) {
  return new Set(activity.calls.filter((row) => row.user_id === userId && onLocalDate(row.created_at, date, timezone)).map((row) => row.call_key)).size;
}

export const getDailyScorecards = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth]).inputValidator((input) => scorecardInput.parse(input))
  .handler(async ({ data, context }): Promise<DailyScorecard[]> => {
    if (!validLocalDate(data.date, data.timezone)) throw new Error("Enter a valid local date and timezone");
    const members = await authorizedMembers(context.supabase, context.userId, data.companyId);
    const weekStart = mondayForDate(data.date);
    const [{ data: planRows, error: planError }, activity] = await Promise.all([
      context.supabase.from("daily_plans").select("*").eq("company_id", data.companyId).eq("plan_date", data.date).eq("status", "published").order("created_at", { ascending: false }),
      activityRows(context.supabase, data.companyId, weekStart, data.date),
    ]);
    if (planError) throw new Error("Plan targets could not be loaded");
    const plans = (planRows ?? []) as unknown as DailyPlan[];
    const planIds = plans.map((plan) => plan.id);
    const [recipients, reads, acknowledgements] = await Promise.all([
      planIds.length ? context.supabase.from("daily_plan_recipients").select("plan_id,user_id").in("plan_id", planIds) : Promise.resolve({ data: [], error: null }),
      planIds.length ? context.supabase.from("daily_plan_reads").select("plan_id,user_id,read_at").in("plan_id", planIds) : Promise.resolve({ data: [], error: null }),
      planIds.length ? context.supabase.from("daily_plan_acknowledgements").select("plan_id,user_id,acknowledged_at").in("plan_id", planIds) : Promise.resolve({ data: [], error: null }),
    ]);
    if (recipients.error || reads.error || acknowledgements.error) throw new Error("Plan response states could not be loaded");
    return members.map((member) => {
      const plan = plans.find((candidate) => (recipients.data ?? []).some((row) => row.plan_id === candidate.id && row.user_id === member.user_id));
      const timezone = plan?.timezone || data.timezone;
      const log = activity.logs.find((row) => row.user_id === member.user_id && row.activity_date === data.date);
      const attributed = (row: LeadRow) => row.owner_id === member.user_id || !!row.assignees?.includes(member.user_id);
      const memberLeads = activity.leads.filter((row) => attributed(row) && onLocalDate(row.created_at, data.date, timezone));
      const planWeekStart = plan?.week_start;
      const week_leads = planWeekStart ? activity.leads.filter((row) => attributed(row) && Number.isFinite(Date.parse(row.created_at)) && dateForTimeZone(new Date(row.created_at), timezone) >= planWeekStart && dateForTimeZone(new Date(row.created_at), timezone) <= data.date).length : 0;
      const followupMatch = (task: OwnerTask, date: string) => task.status === "Done" && identityMatches(task.assignee, [member.name, member.email]) && onLocalDate(task.doneAt, date, timezone);
      const memberFollowups = activity.tasks.filter((task) => followupMatch(task, data.date));
      const acknowledgement = plan ? currentAcknowledgement(plan, acknowledgements.data ?? [], member.user_id) : undefined;
      const read = plan ? (reads.data ?? []).some((row) => row.plan_id === plan.id && row.user_id === member.user_id && Date.parse(row.read_at) >= Date.parse(plan.updated_at)) : false;
      const crmCalls = crmCallsFor(activity, member.user_id, data.date, timezone);
      const calls = reportedCalls(crmCalls, log?.phone_calls_made ?? null);
      return {
        user_id: member.user_id, name: member.name, activity_date: data.date, timezone,
        plan_id: plan?.id ?? null, assigned: !!plan, read, acknowledged: !!acknowledgement,
        goals: plan ? { ...emptyPlanGoals(), ...(plan.goals as unknown as Partial<DailyPlanGoals>) } : null,
        doors: log?.doors_knocked ?? null,
        calls: calls.value, crm_calls: crmCalls, manual_calls: log?.phone_calls_made ?? null, manual_reported: !!log,
        neighborhoods: log?.neighborhoods ?? [], leads: memberLeads.length, followups: memberFollowups.length,
        lead_ids: memberLeads.map((row) => row.rec_id), followup_ids: memberFollowups.map((task) => task.id),
        week_start: plan?.week_start ?? null, week_leads,
        sources: {
          doors: log ? "Manual Report Card · self-reported" : "Not reported",
          calls: `${calls.source} · attempts, not completed conversations`,
          neighborhoods: log ? "Manual Report Card · self-reported" : "Not reported",
          leads: "CRM lead records · created local day; zero means none recorded, not proof none occurred",
          followups: "CRM tasks · completed local day; zero means none recorded, not proof none occurred",
        },
      };
    });
  });

export const logDailyActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => scorecardInput.extend({ doors: z.number().int().min(0).max(100000), calls: z.number().int().min(0).max(100000), neighborhoods: z.array(z.string().trim().min(1).max(200)).max(40) }).parse(input))
  .handler(async ({ data, context }) => {
    if (!validLocalDate(data.date, data.timezone)) throw new Error("Enter a valid local date and timezone");
    const neighborhoods = [...new Set(data.neighborhoods.map((name) => name.trim()).filter(Boolean))];
    const { data: row, error } = await context.supabase.from("daily_activity_logs").upsert({ company_id: data.companyId, user_id: context.userId, activity_date: data.date, timezone: data.timezone, doors_knocked: data.doors, phone_calls_made: data.calls, neighborhoods, source: "manual" }, { onConflict: "company_id,user_id,activity_date" }).select("doors_knocked,phone_calls_made,neighborhoods,updated_at").single();
    if (error) throw new Error(error.message || "Manual activity could not be saved");
    return { doors: row.doors_knocked, calls: row.phone_calls_made, neighborhoods: row.neighborhoods, updated_at: row.updated_at, source: "manual" as const };
  });

export const getActivityTargetBasis = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth]).inputValidator((input) => scorecardInput.parse(input))
  .handler(async ({ data, context }): Promise<ActivityTargetBasis> => {
    if (!validLocalDate(data.date, data.timezone)) throw new Error("Enter a valid local date and timezone");
    const members = await authorizedMembers(context.supabase, context.userId, data.companyId);
    const fromDate = new Date(`${data.date}T12:00:00Z`); fromDate.setUTCDate(fromDate.getUTCDate() - 29);
    const from = fromDate.toISOString().slice(0, 10);
    const activity = await activityRows(context.supabase, data.companyId, from, data.date);
    const memberIds = new Set(members.map((member) => member.user_id));
    const activeDays = new Set<string>();
    let neighborhoods = 0;
    for (const log of activity.logs.filter((row) => memberIds.has(row.user_id))) {
      neighborhoods += log.neighborhoods.length;
      if (log.doors_knocked || log.neighborhoods.length) activeDays.add(`${log.user_id}:${log.activity_date}`);
    }
    const inWindow = (timestamp: string | undefined) => {
      if (!timestamp || !Number.isFinite(Date.parse(timestamp))) return false;
      const local = dateForTimeZone(new Date(timestamp), data.timezone); return local >= from && local <= data.date;
    };
    const leads = activity.leads.filter((row) => (memberIds.has(row.owner_id ?? "") || !!row.assignees?.some((id) => memberIds.has(id))) && inWindow(row.created_at));
    for (const member of members) for (const row of leads) if (row.owner_id === member.user_id || row.assignees?.includes(member.user_id)) activeDays.add(`${member.user_id}:${dateForTimeZone(new Date(row.created_at), data.timezone)}`);
    const followups = activity.tasks.filter((task) => task.status === "Done" && inWindow(task.doneAt) && members.some((member) => identityMatches(task.assignee, [member.name, member.email])));
    for (const member of members) for (const task of followups) if (identityMatches(task.assignee, [member.name, member.email]) && task.doneAt) activeDays.add(`${member.user_id}:${dateForTimeZone(new Date(task.doneAt), data.timezone)}`);
    let calls = 0;
    const dates = Array.from({ length: 30 }, (_, index) => { const day = new Date(`${from}T12:00:00Z`); day.setUTCDate(day.getUTCDate() + index); return day.toISOString().slice(0, 10); });
    for (const member of members) for (const date of dates) {
      const log = activity.logs.find((row) => row.user_id === member.user_id && row.activity_date === date);
      const reported = reportedCalls(crmCallsFor(activity, member.user_id, date, data.timezone), log?.phone_calls_made ?? null).value;
      if (reported !== null) calls += reported;
      if (reported) activeDays.add(`${member.user_id}:${date}`);
    }
    return {
      doors: activity.logs.filter((row) => memberIds.has(row.user_id)).reduce((sum, row) => sum + row.doors_knocked, 0), calls,
      leads: leads.length, followups: followups.length, neighborhoods,
      activeDays: activeDays.size, from, to: data.date,
      visibility: members.length === 1 && members[0]?.user_id === context.userId ? "Your own authorized records" : "Your authorized company/team records; limited permissions may exclude other activity",
    };
  });

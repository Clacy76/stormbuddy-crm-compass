import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { dateForTimeZone, isValidTimeZone } from "./daily-plan";
import { identityMatches, onLocalDate, reportedCalls, type ActivityTargetBasis, type DailyActivityLog } from "./plan-scorecard";
import { normalizeTasks } from "./stormy-finance";

// Server-only scorecard reads shared by the Daily Team Plan server functions and Stormy prospecting.
export type Client = SupabaseClient<Database>;
export type Member = { user_id: string; role: string; name: string; email: string };
export type LeadRow = { rec_id: string; created_at: string; owner_id: string | null; assignees: string[] | null };
export type CallRow = { user_id: string; call_key: string; created_at: string };

export function validLocalDate(date: string, timezone: string) {
  const parsed = new Date(`${date}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date && isValidTimeZone(timezone);
}

export async function authorizedMembers(client: Client, userId: string, companyId: string): Promise<Member[]> {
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

export async function activityRows(client: Client, companyId: string, from: string, to: string) {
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

export function crmCallsFor(activity: { calls: CallRow[] }, userId: string, date: string, timezone: string) {
  return new Set(activity.calls.filter((row) => row.user_id === userId && onLocalDate(row.created_at, date, timezone)).map((row) => row.call_key)).size;
}

/** Thirty-day stored activity basis for the people this user is authorized to see. */
export async function activityTargetBasis(client: Client, userId: string, companyId: string, date: string, timezone: string): Promise<ActivityTargetBasis> {
  if (!validLocalDate(date, timezone)) throw new Error("Enter a valid local date and timezone");
  const members = await authorizedMembers(client, userId, companyId);
  const fromDate = new Date(`${date}T12:00:00Z`); fromDate.setUTCDate(fromDate.getUTCDate() - 29);
  const from = fromDate.toISOString().slice(0, 10);
  const activity = await activityRows(client, companyId, from, date);
  const memberIds = new Set(members.map((member) => member.user_id));
  const activeDays = new Set<string>();
  let neighborhoods = 0;
  for (const log of activity.logs.filter((row) => memberIds.has(row.user_id))) {
    neighborhoods += log.neighborhoods.length;
    if (log.doors_knocked || log.neighborhoods.length) activeDays.add(`${log.user_id}:${log.activity_date}`);
  }
  const inWindow = (timestamp: string | undefined) => {
    if (!timestamp || !Number.isFinite(Date.parse(timestamp))) return false;
    const local = dateForTimeZone(new Date(timestamp), timezone); return local >= from && local <= date;
  };
  const leads = activity.leads.filter((row) => (memberIds.has(row.owner_id ?? "") || !!row.assignees?.some((id) => memberIds.has(id))) && inWindow(row.created_at));
  for (const member of members) for (const row of leads) if (row.owner_id === member.user_id || row.assignees?.includes(member.user_id)) activeDays.add(`${member.user_id}:${dateForTimeZone(new Date(row.created_at), timezone)}`);
  const followups = activity.tasks.filter((task) => task.status === "Done" && inWindow(task.doneAt) && members.some((member) => identityMatches(task.assignee, [member.name, member.email])));
  for (const member of members) for (const task of followups) if (identityMatches(task.assignee, [member.name, member.email]) && task.doneAt) activeDays.add(`${member.user_id}:${dateForTimeZone(new Date(task.doneAt), timezone)}`);
  let calls = 0;
  const dates = Array.from({ length: 30 }, (_, index) => { const day = new Date(`${from}T12:00:00Z`); day.setUTCDate(day.getUTCDate() + index); return day.toISOString().slice(0, 10); });
  for (const member of members) for (const date of dates) {
    const log = activity.logs.find((row) => row.user_id === member.user_id && row.activity_date === date);
    const reported = reportedCalls(crmCallsFor(activity, member.user_id, date, timezone), log?.phone_calls_made ?? null).value;
    if (reported !== null) calls += reported;
    if (reported) activeDays.add(`${member.user_id}:${date}`);
  }
  return {
    doors: activity.logs.filter((row) => memberIds.has(row.user_id)).reduce((sum, row) => sum + row.doors_knocked, 0), calls,
    leads: leads.length, followups: followups.length, neighborhoods,
    activeDays: activeDays.size, from, to: date,
    visibility: members.length === 1 && members[0]?.user_id === userId ? "Your own authorized records" : "Your authorized company/team records; limited permissions may exclude other activity",
  };
}

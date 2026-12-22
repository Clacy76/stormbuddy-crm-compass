import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { currentAcknowledgement, dateForTimeZone, emptyPlanGoals, mondayForDate, type DailyPlan, type DailyPlanGoals } from "./daily-plan";
import { identityMatches, onLocalDate, reportedCalls, type ActivityTargetBasis, type DailyScorecard } from "./plan-scorecard";
import type { OwnerTask } from "./stormy-finance";
import { activityRows, activityTargetBasis, authorizedMembers, crmCallsFor, validLocalDate, type LeadRow } from "./plan-scorecard.server";

const scorecardInput = z.object({ companyId: z.string().uuid(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), timezone: z.string().max(100) });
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
  .handler(async ({ data, context }): Promise<ActivityTargetBasis> => activityTargetBasis(context.supabase, context.userId, data.companyId, data.date, data.timezone));

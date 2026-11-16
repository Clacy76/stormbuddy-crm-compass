import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { dailyPlanManageScope, type DailyPlan, type DailyPlanInput, type DailyPlanWorkspace } from "./daily-plan";
import type { Json } from "@/integrations/supabase/types";

const companyInput = z.object({ companyId: z.string().uuid() });
const planSchema = z.object({
  title: z.string().max(120), plan_date: z.string(), start_time: z.string(), end_time: z.string(), timezone: z.string().max(100),
  meeting_location: z.string().max(300), target_area: z.string().max(300), target_lat: z.number().nullable(), target_lng: z.number().nullable(),
  instructions: z.string().max(8000), checklist: z.array(z.string().max(300)).max(40), materials: z.array(z.string().max(300)).max(40),
  audience_type: z.enum(["company", "team", "members"]), team_id: z.string().uuid().nullable(), member_ids: z.array(z.string().uuid()).max(500),
  series_id: z.string().uuid().nullable(), week_start: z.string().nullable(),
  territory: z.object({ id: z.string().nullable(), label: z.string().max(500), source: z.string().max(300), source_date: z.string().nullable(), kind: z.string().max(80) }),
  goals: z.object({ weekly_leads: z.number().int().min(0).max(100000), daily_doors: z.number().int().min(0).max(100000), daily_calls: z.number().int().min(0).max(100000), daily_leads: z.number().int().min(0).max(100000), daily_followups: z.number().int().min(0).max(100000), daily_territories: z.number().int().min(0).max(100000), basis: z.enum(["stored_metrics", "editable_assumptions"]), basis_note: z.string().max(500) }),
});

export const getDailyPlanWorkspace = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth]).inputValidator((input) => companyInput.parse(input))
  .handler(async ({ data, context }): Promise<DailyPlanWorkspace> => {
    const { data: membership } = await context.supabase.from("company_members").select("role").eq("company_id", data.companyId).eq("user_id", context.userId).maybeSingle();
    if (!membership) throw new Error("You are not a member of this company");
    const manageScope = dailyPlanManageScope(membership.role);
    const canManage = manageScope !== "none";
    const { data: planRows, error: planError } = await context.supabase.from("daily_plans").select("*").eq("company_id", data.companyId).order("plan_date", { ascending: false }).limit(100);
    if (planError) throw new Error("Daily plans could not be loaded");
    const plans = (planRows ?? []) as unknown as DailyPlan[];
    const ids = plans.map((plan) => plan.id);
    let members: DailyPlanWorkspace["members"] = [];
    let teams: DailyPlanWorkspace["teams"] = [];
    let recipients: DailyPlanWorkspace["recipients"] = [];
    let acknowledgements: DailyPlanWorkspace["acknowledgements"] = [];
    let reads: DailyPlanWorkspace["reads"] = [];
    if (canManage) {
      const teamQuery = manageScope === "managed_teams"
        ? context.supabase.from("teams").select("id,name").eq("company_id", data.companyId).eq("manager_id", context.userId).order("name")
        : context.supabase.from("teams").select("id,name").eq("company_id", data.companyId).order("name");
      const [memberResult, teamResult, recipientResult, acknowledgementResult] = await Promise.all([
        context.supabase.from("company_members").select("user_id,role").eq("company_id", data.companyId).order("created_at"), teamQuery,
        ids.length ? context.supabase.from("daily_plan_recipients").select("plan_id,user_id").eq("company_id", data.companyId).in("plan_id", ids) : Promise.resolve({ data: [], error: null }),
        ids.length ? context.supabase.from("daily_plan_acknowledgements").select("plan_id,user_id,acknowledged_at").eq("company_id", data.companyId).in("plan_id", ids) : Promise.resolve({ data: [], error: null }),
      ]);
      if (memberResult.error || teamResult.error || recipientResult.error || acknowledgementResult.error) throw new Error("Plan recipients could not be loaded");
      const memberRows = memberResult.data ?? [];
      const memberIds = memberRows.map((member) => member.user_id);
      const { data: profiles, error: profileError } = memberIds.length ? await context.supabase.from("profiles").select("id,display_name,email").in("id", memberIds) : { data: [], error: null };
      if (profileError) throw new Error("Plan member names could not be loaded");
      members = memberRows.map((member) => ({ user_id: member.user_id, role: member.role, name: profiles?.find((profile) => profile.id === member.user_id)?.display_name || profiles?.find((profile) => profile.id === member.user_id)?.email || "Team member" }));
      teams = teamResult.data ?? [];
      recipients = recipientResult.data ?? [];
      acknowledgements = acknowledgementResult.data ?? [];
    } else if (ids.length) {
      const [acknowledgementResult, recipientResult] = await Promise.all([
        context.supabase.from("daily_plan_acknowledgements").select("plan_id,user_id,acknowledged_at").eq("company_id", data.companyId).eq("user_id", context.userId).in("plan_id", ids),
        context.supabase.from("daily_plan_recipients").select("plan_id,user_id").eq("company_id", data.companyId).eq("user_id", context.userId).in("plan_id", ids),
      ]);
      if (acknowledgementResult.error || recipientResult.error) throw new Error("Plan assignments could not be loaded");
      acknowledgements = acknowledgementResult.data ?? [];
      recipients = recipientResult.data ?? [];
    }
    if (ids.length) {
      const { data: rows, error } = await context.supabase.from("daily_plan_reads").select("plan_id,user_id,read_at").eq("company_id", data.companyId).eq("user_id", context.userId).in("plan_id", ids);
      if (error) throw new Error("Plan read state could not be loaded");
      reads = rows ?? [];
    }
    return { canManage, manageScope, currentUserId: context.userId, plans, members, teams, recipients, acknowledgements, reads };
  });

export const saveDailyPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ companyId: z.string().uuid(), planId: z.string().uuid().nullable(), status: z.enum(["draft", "published"]), plan: planSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const plan = data.plan as DailyPlanInput;
    const { data: row, error } = await context.supabase.rpc("save_daily_plan", {
      _company: data.companyId, _plan_id: data.planId as string,
      _payload: { ...plan, team_id: plan.team_id, member_ids: plan.member_ids, status: data.status } as unknown as Json,
    });
    if (error || !row) throw new Error(error?.message ?? "Daily plan could not be saved");
    return { plan: row as unknown as DailyPlan, message: data.status === "draft" ? "Draft saved. Only authorized plan managers can see it." : "Plan published. Assigned teammates can see it in their dashboard and in-app notifications." };
  });

export const saveDailyPlanSeries = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ companyId: z.string().uuid(), seriesId: z.string().uuid(), status: z.enum(["draft", "published"]), dates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).min(1).max(7), plan: planSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc("save_daily_plan_series", {
      _company: data.companyId, _series: data.seriesId, _dates: data.dates,
      _payload: { ...data.plan, series_id: data.seriesId, status: data.status } as unknown as Json,
    });
    if (error || !rows?.length) throw new Error(error?.message ?? "Weekly plan could not be saved");
    return { plans: rows as unknown as DailyPlan[], message: data.status === "draft" ? `Weekly draft saved with ${rows.length} daily assignments.` : `Weekly Plan published with ${rows.length} daily assignments. Assigned teammates receive their in-app notifications.` };
  });

export const markDailyPlanRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ companyId: z.string().uuid(), planId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: plan, error: planError } = await context.supabase.from("daily_plans").select("id").eq("id", data.planId).eq("company_id", data.companyId).eq("status", "published").maybeSingle();
    if (planError || !plan) throw new Error("This published plan is not assigned to you");
    const { data: row, error } = await context.supabase.from("daily_plan_reads").upsert({ plan_id: data.planId, company_id: data.companyId, user_id: context.userId, read_at: new Date().toISOString() }, { onConflict: "plan_id,user_id" }).select("read_at").single();
    if (error) throw new Error("Plan read state could not be saved");
    return { read_at: row.read_at };
  });

export const acknowledgeDailyPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ companyId: z.string().uuid(), planId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: plan, error: planError } = await context.supabase.from("daily_plans").select("id").eq("id", data.planId).eq("company_id", data.companyId).eq("status", "published").maybeSingle();
    if (planError || !plan) throw new Error("This published plan is not assigned to you");
    const { data: existing } = await context.supabase.from("daily_plan_acknowledgements").select("acknowledged_at").eq("plan_id", data.planId).eq("user_id", context.userId).maybeSingle();
    if (existing) return { acknowledged_at: existing.acknowledged_at, alreadyAcknowledged: true };
    const { data: row, error } = await context.supabase.from("daily_plan_acknowledgements").insert({ plan_id: data.planId, company_id: data.companyId, user_id: context.userId }).select("acknowledged_at").single();
    if (error) {
      if (error.code === "23505") return { acknowledged_at: new Date().toISOString(), alreadyAcknowledged: true };
      throw new Error("Plan acknowledgement could not be saved");
    }
    return { acknowledged_at: row.acknowledged_at, alreadyAcknowledged: false };
  });

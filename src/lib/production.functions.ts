import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { handoffInputSchema, reviewInputSchema, type ProductionHandoff } from "./production-handoff";

const companyInput = z.object({ companyId: z.string().uuid() });

export const getProductionHandoffs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => companyInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: membership } = await context.supabase.from("company_members").select("role").eq("company_id", data.companyId).eq("user_id", context.userId).maybeSingle();
    if (!membership) throw new Error("You are not a member of this company");
    const { data: rows, error } = await context.supabase.from("production_handoffs").select("*").eq("company_id", data.companyId).order("created_at", { ascending: false }).limit(100);
    if (error) throw new Error("Production handoffs could not be loaded");
    return { handoffs: (rows ?? []) as unknown as ProductionHandoff[], canReview: ["owner", "office", "pm"].includes(membership.role) };
  });

export const submitProductionHandoff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => handoffInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase.rpc("submit_production_handoff", {
      _company: data.companyId, _job: data.jobId, _lead: data.leadId, _request: data.requestId,
      _date: data.installDate, _window: data.startWindow, _timezone: data.timezone, _notes: data.notes,
      _context: { documents: data.context.documents, checklist: data.context.checklist },
    });
    if (error || !row) throw new Error(error?.message ?? "Production handoff could not be saved");
    return { handoff: row as unknown as ProductionHandoff, message: row.status === "pending_owner" ? "Saved for owner / production manager review. No crew was assigned." : "Production handoff saved." };
  });

export const reviewProductionHandoff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => reviewInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase.rpc("review_production_handoff", {
      _handoff: data.handoffId, _date: data.installDate, _window: data.startWindow, _timezone: data.timezone,
      _reconfirmed: data.customerReconfirmed, _note: data.note,
    });
    if (error || !row) throw new Error(error?.message ?? "Production handoff could not be reviewed");
    return { handoff: row as unknown as ProductionHandoff, message: "Production schedule approved. Crew assignment and supplier ordering remain separate." };
  });

export const getAppNotifications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => companyInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.from("app_notifications").select("id,kind,title,body,href,read_at,created_at").eq("company_id", data.companyId).order("created_at", { ascending: false }).limit(30);
    if (error) throw new Error("Notifications could not be loaded");
    return { notifications: rows ?? [] };
  });

export const markAppNotificationRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("app_notifications").update({ read_at: new Date().toISOString() }).eq("id", data.id).is("read_at", null);
    if (error) throw new Error("Notification could not be marked read");
    return { read: true };
  });

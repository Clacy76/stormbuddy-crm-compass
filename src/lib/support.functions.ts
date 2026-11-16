import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupportMessage, SupportTicket } from "./support";

const companyInput = z.object({ companyId: z.string().uuid() });
const createInput = companyInput.extend({
  subject: z.string().trim().min(3).max(160),
  details: z.string().trim().min(1).max(8000),
  category: z.string().trim().min(1).max(80),
  priority: z.enum(["Low", "Normal", "High", "Urgent"]),
});
const replyInput = z.object({
  ticketId: z.string().uuid(),
  body: z.string().trim().min(1).max(8000),
  internal: z.boolean(),
  status: z.enum(["Open", "Pending", "Resolved"]).nullable(),
});

export const getSupportInbox = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => companyInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: membership } = await context.supabase.from("company_members").select("role").eq("company_id", data.companyId).eq("user_id", context.userId).maybeSingle();
    if (!membership) throw new Error("You are not a member of this company");
    const { data: tickets, error } = await context.supabase.from("support_tickets").select("*").eq("company_id", data.companyId).order("updated_at", { ascending: false }).limit(100);
    if (error) throw new Error("Support requests could not be loaded");
    const ids = (tickets ?? []).map((ticket) => ticket.id);
    const messages = ids.length ? await context.supabase.from("support_messages").select("*").in("ticket_id", ids).order("created_at") : { data: [], error: null };
    if (messages.error) throw new Error("Support replies could not be loaded");
    return {
      tickets: (tickets ?? []) as SupportTicket[],
      messages: (messages.data ?? []) as SupportMessage[],
      staff: membership.role === "owner" || membership.role === "admin",
      userId: context.userId,
    };
  });

export const getPlatformSupportInbox = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: allowed } = await context.supabase.rpc("is_super_admin");
    if (!allowed) throw new Error("Super admin access required");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: tickets, error } = await supabaseAdmin.from("support_tickets").select("*, companies(name)").order("updated_at", { ascending: false }).limit(200);
    if (error) throw new Error("The platform support queue could not be loaded");
    const ids = (tickets ?? []).map((ticket) => ticket.id);
    const requesterIds = [...new Set((tickets ?? []).map((ticket) => ticket.requester_id))];
    const [messages, profiles] = await Promise.all([
      ids.length ? supabaseAdmin.from("support_messages").select("*").in("ticket_id", ids).order("created_at") : Promise.resolve({ data: [], error: null }),
      requesterIds.length ? supabaseAdmin.from("profiles").select("id,display_name,email").in("id", requesterIds) : Promise.resolve({ data: [], error: null }),
    ]);
    if (messages.error || profiles.error) throw new Error("Platform support details could not be loaded");
    return {
      tickets: (tickets ?? []).map((ticket) => ({
        ...ticket,
        companies: undefined,
        company_name: (ticket.companies as { name?: string } | null)?.name ?? "Company",
        requester_label: profiles.data?.find((profile) => profile.id === ticket.requester_id)?.display_name || profiles.data?.find((profile) => profile.id === ticket.requester_id)?.email || "Requester",
      })) as SupportTicket[],
      messages: (messages.data ?? []) as SupportMessage[],
      staff: true,
      userId: context.userId,
    };
  });

export const createSupportTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => createInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: id, error } = await context.supabase.rpc("create_support_ticket", {
      _company: data.companyId,
      _subject: data.subject,
      _details: data.details,
      _category: data.category,
      _priority: data.priority,
    });
    if (error || !id) throw new Error(error?.message ?? "The support request could not be saved");
    return { id, message: "Support request saved for Super Admin review. No email was sent." };
  });

export const replySupportTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => replyInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: id, error } = await context.supabase.rpc("reply_support_ticket", {
      _ticket: data.ticketId,
      _body: data.body,
      _internal: data.internal,
      ...(data.status ? { _status: data.status } : {}),
    });
    if (error || !id) throw new Error(error?.message ?? "The support reply could not be saved");
    return { id, message: data.internal ? "Internal note saved" : "Reply saved in the support thread" };
  });

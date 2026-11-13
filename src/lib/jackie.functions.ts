import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { toE164 } from "./jackie";

type Ctx = { supabase: any; userId: string };

export const getJackie = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase } = context as unknown as Ctx;
    const { data: ok } = await supabase.rpc("has_company_role", { _company: data.companyId, _roles: ["owner", "office"] });
    if (!ok) throw new Error("Only owners and office managers can view Jackie");
    const [{ data: line }, { data: calls }, { data: agents }, { data: numbers }] = await Promise.all([
      supabase.from("jackie_lines").select("*").eq("company_id", data.companyId).maybeSingle(),
      supabase.from("jackie_calls").select("*").eq("company_id", data.companyId).order("created_at", { ascending: false }).limit(25),
      supabase.from("phone_agents").select("id, name, status, monthly_minute_cap, allow_overage").eq("company_id", data.companyId).eq("kind", "inbound"),
      supabase.from("phone_numbers").select("id, phone_number, agent_id, is_primary, status").eq("company_id", data.companyId).eq("purpose", "inbound").neq("status", "released"),
    ]);
    return { line: line ?? null, calls: calls ?? [], agents: agents ?? [], numbers: numbers ?? [], authTokenSet: !!process.env["TWILIO_AUTH_TOKEN"], aiSet: !!process.env["LOVABLE_API_KEY"] };
  });

export const saveJackieLine = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; phoneNumber: string; businessName: string; transferNumber?: string; enabled: boolean }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as unknown as Ctx;
    await (await import("@/lib/sandbox.server")).denySandbox(userId, "saveJackieLine", data.companyId);
    const phone = toE164(data.phoneNumber);
    if (!phone) throw new Error("Enter the Twilio number as a 10-digit US number");
    const transfer = data.transferNumber?.trim() ? toE164(data.transferNumber) : null;
    if (data.transferNumber?.trim() && !transfer) throw new Error("Transfer number must be a 10-digit US number");
    const { error } = await supabase.from("jackie_lines").upsert({ company_id: data.companyId, phone_number: phone, business_name: data.businessName.trim().slice(0, 120), transfer_number: transfer, enabled: !!data.enabled, updated_by: userId, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message.includes("row-level") ? "Only the company owner can change Jackie" : error.message);
    return { ok: true };
  });

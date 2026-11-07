// Super-admin AI phone agent provisioning. Every handler checks is_super_admin() as the caller
// before using the admin client. Paid/destructive Twilio actions need an exact typed phrase.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AREA_CODE, E164_US, PHONE_LIMITS, OUTBOUND_AGENT_NAME, buyPhrase, releasePhrase } from "@/lib/phone-agents";

const GATEWAY = "https://connector-gateway.lovable.dev/twilio";

async function guard(context: any) {
  const { data, error } = await context.supabase.rpc("is_super_admin");
  if (error || data !== true) throw new Error("Super admin access required");
  const db = (await import("@/integrations/supabase/client.server")).supabaseAdmin as any;
  const audit = (action: string, x: { company_id?: string | null; agent_id?: string | null; phone_number?: string | null; detail?: unknown } = {}) =>
    db.from("phone_admin_audit").insert({ actor: context.userId, action, company_id: x.company_id ?? null, agent_id: x.agent_id ?? null, phone_number: x.phone_number ?? null, detail: x.detail ?? {} });
  return { db, audit };
}

async function twilio(method: string, path: string, body?: Record<string, string>) {
  const lk = process.env["LOVABLE_API_KEY"], tk = process.env["TWILIO_API_KEY"];
  if (!lk || !tk) throw new Error("Twilio connection is not linked to this project");
  const res = await fetch(`${GATEWAY}${path}`, { method, headers: { Authorization: `Bearer ${lk}`, "X-Connection-Api-Key": tk, ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) }, body: body ? new URLSearchParams(body) : null });
  const text = await res.text();
  if (!res.ok) throw new Error(`Twilio [${res.status}]: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

const webhookBase = () => process.env["JACKIE_PUBLIC_BASE_URL"] ?? "https://newlook.stormbuddy.co";

export const getPhoneInventory = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { db } = await guard(context);
  const [agents, numbers, companies, calls, usage, audit] = await Promise.all([
    db.from("phone_agents").select("*").order("created_at", { ascending: false }),
    db.from("phone_numbers").select("*").order("purchased_at", { ascending: false }),
    db.from("companies").select("id, name, is_sandbox").order("name"),
    db.from("jackie_calls").select("id, company_id, agent_id, from_number, status, duration_seconds, summary, created_at").order("created_at", { ascending: false }).limit(50),
    db.from("voice_usage").select("company_id, connected_seconds, cycle_start, product"),
    db.from("phone_admin_audit").select("*").order("at", { ascending: false }).limit(50),
  ]);
  return { agents: agents.data ?? [], numbers: numbers.data ?? [], companies: (companies.data ?? []).filter((c: any) => !c.is_sandbox), calls: calls.data ?? [], usage: usage.data ?? [], audit: audit.data ?? [],
    twilioLinked: !!process.env["TWILIO_API_KEY"], authTokenSet: !!process.env["TWILIO_AUTH_TOKEN"], webhookBase: webhookBase() };
});

const agentInput = z.object({
  id: z.string().uuid().optional(), companyId: z.string().uuid(), kind: z.enum(["inbound", "outbound"]),
  name: z.string().trim().min(1).max(40), voice: z.string().trim().max(80).default("Google.en-US-Chirp3-HD-Aoede"),
  greeting: z.string().trim().max(400).nullable(), businessName: z.string().trim().max(120),
  hours: z.string().trim().max(200), timezone: z.string().trim().max(60),
  forwardingNumber: z.string().regex(E164_US).nullable(), monthlyMinuteCap: z.number().int().min(0).max(100000), allowOverage: z.boolean(),
});

export const saveAgent = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => agentInput.parse(d)).handler(async ({ data, context }) => {
  const { db, audit } = await guard(context);
  const { data: co } = await db.from("companies").select("is_sandbox").eq("id", data.companyId).maybeSingle();
  if (!co || co.is_sandbox) throw new Error("Choose a real (non-demo) company");
  // Jackie Outbound has a fixed identity; inbound receptionists keep whatever name the company chose.
  const name = data.kind === "outbound" ? OUTBOUND_AGENT_NAME : data.name;
  const row = { company_id: data.companyId, name, voice: data.voice, greeting: data.greeting || null, business_name: data.businessName, hours: { text: data.hours }, timezone: data.timezone, forwarding_number: data.forwardingNumber, monthly_minute_cap: data.monthlyMinuteCap, allow_overage: data.allowOverage, updated_at: new Date().toISOString() };
  if (data.id) {
    const { data: cur } = await db.from("phone_agents").select("company_id, kind").eq("id", data.id).maybeSingle();
    if (!cur) throw new Error("Agent not found");
    if (cur.kind !== data.kind) throw new Error("An agent can't switch between Inbound Receptionist and Jackie Outbound");
    if (cur.company_id !== data.companyId) {
      const { count } = await db.from("phone_numbers").select("id", { count: "exact", head: true }).eq("agent_id", data.id).eq("status", "assigned");
      if (count) throw new Error("Unassign this agent's numbers before moving it to another company");
    }
    const { error } = await db.from("phone_agents").update(row).eq("id", data.id);
    if (error) throw new Error(error.message);
    await audit("agent:update", { company_id: data.companyId, agent_id: data.id, detail: row });
    return { id: data.id };
  }
  const { data: ins, error } = await db.from("phone_agents").insert({ ...row, kind: data.kind, created_by: context.userId }).select("id").single();
  if (error) throw new Error(error.message.includes("one_outbound") ? "This company already has Jackie Outbound" : error.message);
  await audit("agent:create", { company_id: data.companyId, agent_id: ins.id, detail: row });
  return { id: ins.id as string };
});

export const setAgentStatus = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => z.object({ id: z.string().uuid(), status: z.enum(["active", "paused"]) }).parse(d)).handler(async ({ data, context }) => {
  const { db, audit } = await guard(context);
  const { data: a } = await db.from("phone_agents").select("company_id").eq("id", data.id).maybeSingle();
  if (!a) throw new Error("Agent not found");
  if (data.status === "active") {
    const { count } = await db.from("phone_numbers").select("id", { count: "exact", head: true }).eq("agent_id", data.id).eq("is_primary", true).eq("status", "assigned");
    if (!count) throw new Error("Assign a primary number before activating");
  }
  await db.from("phone_agents").update({ status: data.status, updated_at: new Date().toISOString() }).eq("id", data.id);
  await audit(`agent:${data.status}`, { company_id: a.company_id, agent_id: data.id });
  return { ok: true };
});

export const searchNumbers = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => z.object({ type: z.enum(["local", "toll_free"]), areaCode: z.string().regex(AREA_CODE).optional() }).parse(d)).handler(async ({ data, context }) => {
  await guard(context);
  const q = new URLSearchParams({ PageSize: "10", VoiceEnabled: "true" });
  if (data.areaCode) q.set("AreaCode", data.areaCode);
  try {
    const r = await twilio("GET", `/AvailablePhoneNumbers/US/${data.type === "local" ? "Local" : "TollFree"}.json?${q}`);
    return { numbers: (r.available_phone_numbers ?? []).map((n: any) => ({ phone: n.phone_number, friendly: n.friendly_name, locality: n.locality, region: n.region, capabilities: n.capabilities ?? {}, addressRequirements: n.address_requirements })),
      // Twilio's Pricing API is not reachable through the connection, so no live price is shown.
      priceNote: "Twilio's monthly price isn't available through this connection — check the Twilio console before buying." };
  } catch (e) { return { error: (e as Error).message, numbers: [] as any[] }; }
});

export const purchaseNumber = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => z.object({ phone: z.string().regex(E164_US), type: z.enum(["local", "toll_free"]), agentId: z.string().uuid(), primary: z.boolean(), confirm: z.string(), monthlyCostCents: z.number().int().min(0).max(100000).nullable() }).parse(d)).handler(async ({ data, context }) => {
  const { db, audit } = await guard(context);
  if (data.confirm !== buyPhrase(data.phone)) return { error: `Type exactly: ${buyPhrase(data.phone)}` };
  const { data: a } = await db.from("phone_agents").select("id, company_id, kind").eq("id", data.agentId).maybeSingle();
  if (!a) return { error: "Agent not found" };
  const { count: have } = await db.from("phone_numbers").select("id", { count: "exact", head: true }).eq("agent_id", a.id).eq("status", "assigned");
  if ((have ?? 0) >= PHONE_LIMITS.maxNumbersPerAgent) return { error: `Limit: ${PHONE_LIMITS.maxNumbersPerAgent} numbers per agent` };
  const since = new Date(Date.now() - 86400000).toISOString();
  const { count: today } = await db.from("phone_admin_audit").select("id", { count: "exact", head: true }).eq("action", "number:purchase").gte("at", since);
  if ((today ?? 0) >= PHONE_LIMITS.maxPurchasesPerDay) return { error: `Daily purchase limit (${PHONE_LIMITS.maxPurchasesPerDay}) reached` };
  if (data.primary) {
    const { count } = await db.from("phone_numbers").select("id", { count: "exact", head: true }).eq("agent_id", a.id).eq("is_primary", true).eq("status", "assigned");
    if (count) return { error: "This agent already has a primary number" };
  }
  const base = webhookBase();
  await audit("number:purchase_attempt", { company_id: a.company_id, agent_id: a.id, phone_number: data.phone });
  let bought: any;
  try {
    // Inbound Receptionist numbers answer calls; Jackie Outbound caller IDs are not wired to the receptionist.
    const hooks = a.kind === "inbound" ? { VoiceUrl: `${base}/api/public/jackie/voice`, VoiceMethod: "POST", StatusCallback: `${base}/api/public/jackie/status`, StatusCallbackMethod: "POST" } : {};
    bought = await twilio("POST", "/IncomingPhoneNumbers.json", { PhoneNumber: data.phone, ...hooks, FriendlyName: `StormBuddy ${a.kind === "inbound" ? "Inbound Receptionist" : "Jackie Outbound"} ${a.id.slice(0, 8)}` });
  } catch (e) { await audit("number:purchase_failed", { company_id: a.company_id, agent_id: a.id, phone_number: data.phone, detail: { error: (e as Error).message } }); return { error: (e as Error).message }; }
  const { error } = await db.from("phone_numbers").insert({ phone_number: bought.phone_number, twilio_sid: bought.sid, number_type: data.type, company_id: a.company_id, agent_id: a.id, is_primary: data.primary, capabilities: bought.capabilities ?? {}, monthly_cost_cents: data.monthlyCostCents, purchased_by: context.userId });
  await audit("number:purchase", { company_id: a.company_id, agent_id: a.id, phone_number: bought.phone_number, detail: { sid: bought.sid, saveError: error?.message } });
  if (error) return { error: `Bought in Twilio (${bought.sid}) but not saved: ${error.message}` };
  return { phone: bought.phone_number as string };
});

export const reassignNumber = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => z.object({ numberId: z.string().uuid(), agentId: z.string().uuid().nullable(), primary: z.boolean() }).parse(d)).handler(async ({ data, context }) => {
  const { db, audit } = await guard(context);
  const { data: n } = await db.from("phone_numbers").select("*").eq("id", data.numberId).maybeSingle();
  if (!n || n.status === "released") return { error: "Number not found" };
  let company: string | null = null;
  if (data.agentId) {
    const { data: a } = await db.from("phone_agents").select("company_id, kind").eq("id", data.agentId).maybeSingle();
    if (!a) return { error: "Agent not found" };
    if (n.purpose && n.purpose !== a.kind) return { error: "Inbound and outbound numbers can't be swapped between products — buy a separate number" };
    company = a.company_id;
  }
  // Clearing calls history linkage is not needed: calls keep their original company_id, so the new tenant never sees old calls.
  const { error } = await db.from("phone_numbers").update({ agent_id: data.agentId, company_id: company, is_primary: data.agentId ? data.primary : false, status: data.agentId ? "assigned" : "unassigned", updated_at: new Date().toISOString() }).eq("id", n.id);
  if (error) return { error: error.message.includes("one_primary") ? "That agent already has a primary number" : error.message };
  await audit("number:reassign", { company_id: company, agent_id: data.agentId, phone_number: n.phone_number, detail: { from_company: n.company_id, from_agent: n.agent_id } });
  return { ok: true };
});

export const releaseNumber = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => z.object({ numberId: z.string().uuid(), confirm: z.string() }).parse(d)).handler(async ({ data, context }) => {
  const { db, audit } = await guard(context);
  const { data: n } = await db.from("phone_numbers").select("*").eq("id", data.numberId).maybeSingle();
  if (!n || n.status === "released") return { error: "Number not found" };
  if (data.confirm !== releasePhrase(n.phone_number)) return { error: `Type exactly: ${releasePhrase(n.phone_number)}` };
  if (n.twilio_sid) { try { await twilio("DELETE", `/IncomingPhoneNumbers/${n.twilio_sid}.json`); } catch (e) { return { error: (e as Error).message }; } }
  await db.from("phone_numbers").update({ status: "released", agent_id: null, is_primary: false, released_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", n.id);
  await audit("number:release", { company_id: n.company_id, agent_id: n.agent_id, phone_number: n.phone_number });
  return { ok: true };
});

/** Re-points an owned number's webhooks at this CRM (e.g. after a domain change). */
export const configureWebhook = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => z.object({ numberId: z.string().uuid() }).parse(d)).handler(async ({ data, context }) => {
  const { db, audit } = await guard(context);
  const { data: n } = await db.from("phone_numbers").select("*").eq("id", data.numberId).maybeSingle();
  if (!n?.twilio_sid) return { error: "Number has no Twilio record" };
  if (n.purpose !== "inbound") return { error: "Only Inbound Receptionist numbers get answering webhooks" };
  const base = webhookBase();
  try { await twilio("POST", `/IncomingPhoneNumbers/${n.twilio_sid}.json`, { VoiceUrl: `${base}/api/public/jackie/voice`, VoiceMethod: "POST", StatusCallback: `${base}/api/public/jackie/status`, StatusCallbackMethod: "POST" }); }
  catch (e) { return { error: (e as Error).message }; }
  await audit("number:webhook", { company_id: n.company_id, phone_number: n.phone_number, detail: { base } });
  return { ok: true };
});

// Jackie inbound receptionist — server-only. All Twilio requests are signature-verified
// with TWILIO_AUTH_TOKEN before any database access; never places outbound calls.
import { createOpenAI } from "@ai-sdk/openai";
import { generateText } from "ai";
import { createLovableAiGatewayRunIdFetch } from "@/lib/run-id";
import { findDuplicateLead } from "@/lib/stormy-leads";
import { verifyTwilio, mergeFields, missingFields, canCreateLead, billableSeconds, cycleStart, MAX_TURNS, parseAiReply, type JackieFields, type Turn } from "@/lib/jackie";

export const admin = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin as any;

/** Public URL Twilio signed: honors the proxy's forwarded host/proto. */
export function signedUrl(request: Request): string {
  const u = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? u.host;
  const proto = request.headers.get("x-forwarded-proto") ?? u.protocol.replace(":", "");
  return `${proto}://${host}${u.pathname}${u.search}`;
}

export type Verified = { ok: true; params: Record<string, string> } | { ok: false; response: Response };

export async function readVerified(request: Request): Promise<Verified> {
  const token = process.env["TWILIO_AUTH_TOKEN"];
  if (!token) return { ok: false, response: new Response("Jackie is not configured", { status: 503 }) };
  const form = await request.formData();
  const params: Record<string, string> = {};
  form.forEach((v, k) => { params[k] = String(v); });
  const ok = await verifyTwilio(token, signedUrl(request), params, request.headers.get("x-twilio-signature"));
  if (!ok) return { ok: false, response: new Response("Invalid signature", { status: 403 }) };
  return { ok: true, params };
}

export async function lineFor(db: any, to: string) {
  const data = await agentLineFor(db, to) ?? await legacyLine(db, to);
  if (!data) return null;
  const { data: co } = await db.from("companies").select("is_sandbox").eq("id", data.company_id).maybeSingle();
  if (co?.is_sandbox) return null;
  try { await (await import("@/lib/operational-controls.server")).assertOperational(db, data.company_id, "ai"); } catch { return null; }
  return data;
}

async function legacyLine(db: any, to: string) {
  const { data } = await db.from("jackie_lines").select("*").eq("phone_number", to).maybeSingle();
  return data?.enabled ? { ...data, agent_id: null, agent_name: "Jackie", greeting: null } : null;
}

/** Provisioned number → its active agent (same tenant enforced by DB trigger). Pauses at the minute cap unless overage is on. */
async function agentLineFor(db: any, to: string) {
  const { data: num } = await db.from("phone_numbers").select("company_id, agent_id, status").eq("phone_number", to).maybeSingle();
  if (!num || num.status !== "assigned" || !num.agent_id) return null;
  const { data: a } = await db.from("phone_agents").select("*").eq("id", num.agent_id).eq("company_id", num.company_id).maybeSingle();
  if (!a || a.status !== "active" || a.kind !== "inbound") return null; // outbound Jackie never answers inbound lines
  const { data: use } = await db.from("voice_usage").select("connected_seconds").eq("company_id", a.company_id).eq("product", "inbound_receptionist").eq("cycle_start", cycleStart());
  const used = (use ?? []).reduce((t: number, r: any) => t + (r.connected_seconds ?? 0), 0);
  if (!a.allow_overage && used >= a.monthly_minute_cap * 60) return null;
  return { company_id: a.company_id, business_name: a.business_name, transfer_number: a.forwarding_number, agent_id: a.id, agent_name: a.name, greeting: a.greeting };
}

const SYSTEM = (business: string, name = "Jackie") => `You are ${name}, the phone receptionist for ${business || "a roofing company"}. Speak briefly (1-2 short sentences), warm and natural, like a real front-desk person. Goal: collect the caller's full name, best callback number, property street address with city, and the reason for the call (e.g. storm damage, leak, inspection, estimate). Ask ONE question at a time. If the caller wants an appointment, ask what day/time works and note it as a REQUEST only — never promise or confirm a time; say the team will confirm. Never quote prices, insurance outcomes or guarantees. If the caller asks for a person, set wantsTransfer true. When all details are collected, read them back once and, after the caller agrees, thank them and set done true. Only record what the caller actually said. Reply ONLY with JSON: {"reply": string, "fields": {"name"?: string, "callbackNumber"?: string, "address"?: string, "reason"?: string, "appointmentRequest"?: string}, "wantsTransfer": boolean, "done": boolean}`;

export async function aiTurn(business: string, transcript: Turn[], fields: JackieFields, callerId?: string, agentName = "Jackie") {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) return null;
  const provider = createOpenAI({ baseURL: "https://ai.gateway.lovable.dev/v1", apiKey, headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" }, fetch: createLovableAiGatewayRunIdFetch().fetch });
  try {
    const { text } = await generateText({
      model: provider.responses("openai/gpt-6-astra"),
      providerOptions: { openai: { store: false } },
      system: SYSTEM(business, agentName),
      prompt: `Caller ID: ${callerId ?? "unknown"} (confirm before using as callback number).\nCollected so far: ${JSON.stringify(fields)}\nStill missing: ${missingFields(fields).join(", ") || "none"}\nConversation:\n${transcript.map((t) => `${t.who}: ${t.text}`).join("\n")}`,
    });
    return parseAiReply(text);
  } catch (e) { console.error("Jackie AI turn failed", e); return null; }
}

/** Creates or links a tenant-scoped lead and writes a summary. Idempotent: skips if the call already has a lead. */
export async function finalizeCall(db: any, call: any): Promise<void> {
  if (call.lead_rec_id) return;
  const f: JackieFields = call.collected ?? {};
  const summary = [f.reason && `Reason: ${f.reason}`, f.appointmentRequest && `Appointment requested: ${f.appointmentRequest} (not confirmed)`, f.callbackNumber && `Callback: ${f.callbackNumber}`, call.transfer_result && `Transfer: ${call.transfer_result}`].filter(Boolean).join(" · ") || "Caller did not leave details.";
  let leadId: string | null = null, dup = false;
  if (canCreateLead(f)) {
    const { data: rows } = await db.from("crm_records").select("rec_id, data").eq("company_id", call.company_id).eq("kind", "leads");
    const leads = (rows ?? []).map((r: any) => ({ ...(r.data ?? {}), id: r.rec_id }));
    const existing = findDuplicateLead(leads, f.name!, f.address!);
    if (existing) { leadId = existing.id; dup = true; }
    else {
      leadId = `L-J${call.call_sid.slice(-8).toUpperCase()}`;
      const { error } = await db.from("crm_records").insert({ company_id: call.company_id, kind: "leads", rec_id: leadId, owner_id: null, data: {
        id: leadId, name: f.name, address: f.address, phone: f.callbackNumber ?? call.from_number ?? undefined, source: "Jackie call", status: "New", value: 0, rep: "Unassigned",
        created: new Date().toISOString().slice(0, 10), notes: summary } });
      if (error && !String(error.message).includes("duplicate")) { console.error("Jackie lead insert failed", error); leadId = null; }
    }
  }
  await db.from("jackie_calls").update({ summary, appointment_request: f.appointmentRequest ?? null, lead_rec_id: leadId, lead_was_duplicate: dup, status: call.status === "in_progress" ? "completed" : call.status, updated_at: new Date().toISOString() }).eq("id", call.id).is("lead_rec_id", null);
}

/** Records minutes exactly once per call (unique company_id+call_id), connected calls only. */
export async function recordUsage(db: any, call: any, callStatus: string, duration: string | undefined) {
  const secs = billableSeconds(callStatus, duration);
  const { error } = await db.from("voice_usage").upsert({ company_id: call.company_id, cycle_start: cycleStart(), call_id: call.call_sid, connected: secs > 0, is_retry: false, connected_seconds: secs, destination_country: "US", source: "jackie", product: "inbound_receptionist" }, { onConflict: "company_id,call_id", ignoreDuplicates: true });
  if (error) { console.error("Jackie usage failed", error); return; }
  await db.from("jackie_calls").update({ duration_seconds: secs, usage_recorded: true, status: callStatus === "completed" ? (call.status === "in_progress" ? "completed" : call.status) : callStatus, updated_at: new Date().toISOString() }).eq("id", call.id);
}

export { MAX_TURNS, mergeFields };

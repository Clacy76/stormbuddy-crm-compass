// First on the Door AI outbound voice. OFF by default: live dialing needs the OUTBOUND_VOICE_ENABLED
// and OUTBOUND_LEGAL_REVIEWED_AT secrets, StormBuddy admin approval, a verified caller ID and per-recipient consent.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { recipientReasons, campaignBlocks, type Consent } from "@/lib/outbound";

const flags = () => ({ outboundEnabled: process.env["OUTBOUND_VOICE_ENABLED"] === "true", legalReviewed: !!process.env["OUTBOUND_LEGAL_REVIEWED_AT"] });
const adminDb = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin as any;
const stateOf = (address: string) => address.match(/,\s*([A-Z]{2})\b(?:\s+\d{5})?\s*$/)?.[1] ?? null;

async function canManage(context: any, companyId: string, roles = ["owner", "office"]) {
  const [{ data: sa }, { data: role }] = await Promise.all([context.supabase.rpc("is_super_admin"), context.supabase.rpc("has_company_role", { _company: companyId, _roles: roles })]);
  return { superAdmin: sa === true, member: role === true };
}

export const getOutbound = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => z.object({ companyId: z.string().uuid() }).parse(d)).handler(async ({ data, context }) => {
  const s = context.supabase as any;
  const { superAdmin, member } = await canManage(context, data.companyId);
  if (!superAdmin && !member) throw new Error("Only owners and office managers can view outbound calling");
  const q = (t: string) => s.from(t).select("*").eq("company_id", data.companyId);
  const [campaigns, calls, consents, dnc, audit, numbers, jackie] = await Promise.all([
    q("outbound_campaigns").order("created_at", { ascending: false }), q("outbound_calls").order("created_at", { ascending: false }).limit(300),
    q("outbound_voice_consents").order("created_at", { ascending: false }), q("outbound_dnc").order("added_at", { ascending: false }),
    q("outbound_audit").order("at", { ascending: false }).limit(50), s.from("phone_numbers").select("phone_number, agent_id, is_primary, status").eq("company_id", data.companyId).eq("status", "assigned").eq("purpose", "outbound"),
    s.from("phone_agents").select("id, name, status").eq("company_id", data.companyId).eq("kind", "outbound").maybeSingle(),
  ]);
  return { campaigns: campaigns.data ?? [], calls: calls.data ?? [], consents: consents.data ?? [], dnc: dnc.data ?? [], audit: audit.data ?? [], numbers: numbers.data ?? [], outboundAgent: jackie.data ?? null, superAdmin, ...flags() };
});

/** Builds the eligible/ineligible list. mode "preview" for anyone allowed; "dry_run" needs an approved campaign. Never dials. */
export const evaluateCampaign = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => z.object({ campaignId: z.string().uuid(), mode: z.enum(["preview", "dry_run"]) }).parse(d)).handler(async ({ data, context }) => {
  const db = await adminDb();
  const { data: c } = await db.from("outbound_campaigns").select("*").eq("id", data.campaignId).maybeSingle();
  if (!c) return { error: "Campaign not found" };
  const { superAdmin, member } = await canManage(context, c.company_id);
  if (!superAdmin && !member) return { error: "Not allowed" };
  const { data: co } = await db.from("companies").select("is_sandbox").eq("id", c.company_id).maybeSingle();
  if (co?.is_sandbox) return { error: "Demo accounts can't run outbound campaigns" };

  let ev = db.from("property_storm_events").select("property_id, hail_inches, observed_at, event_key").eq("company_id", c.company_id).gte("hail_inches", c.min_hail_inches);
  if (c.storm_event_key) ev = ev.eq("event_key", c.storm_event_key);
  if (c.storm_since) ev = ev.gte("observed_at", c.storm_since);
  const { data: events } = await ev.limit(2000);
  const propIds = [...new Set((events ?? []).map((e: any) => e.property_id))];
  const [{ data: props }, { data: consents }, { data: dnc }, { data: recent }, { data: num }, { data: bindings }] = await Promise.all([
    propIds.length ? db.from("monitored_properties").select("id, address").in("id", propIds) : { data: [] },
    db.from("outbound_voice_consents").select("*").eq("company_id", c.company_id).is("revoked_at", null),
    db.from("outbound_dnc").select("phone").or(`company_id.eq.${c.company_id},company_id.is.null`),
    db.from("outbound_calls").select("phone").eq("company_id", c.company_id).in("mode", ["live", "owner_test"]).gte("created_at", new Date(Date.now() - 30 * 86400000).toISOString()),
    c.caller_id ? db.from("phone_numbers").select("id").eq("phone_number", c.caller_id).eq("company_id", c.company_id).eq("status", "assigned").eq("purpose", "outbound").maybeSingle() : { data: null },
    propIds.length ? db.from("harborshield_bindings").select("property_id").in("property_id", propIds) : { data: [] },
  ]);
  const enrolled = new Set((bindings ?? []).map((b: any) => b.property_id));
  const dncSet = new Set<string>((dnc ?? []).map((d: any) => d.phone));
  const counts = new Map<string, number>(); for (const r of recent ?? []) counts.set(r.phone, (counts.get(r.phone) ?? 0) + 1);
  const ctx = { now: new Date(), dnc: dncSet, recentAttempts: (p: string) => counts.get(p) ?? 0, maxAttempts: c.max_attempts_per_30d, startHour: c.call_start_hour, endHour: c.call_end_hour };

  const rows = (props ?? []).map((p: any) => {
    const consent: Consent | null = (consents ?? []).find((x: any) => x.property_id === p.id) ?? null;
    const phone = consent?.phone ?? null;
    const reasons = recipientReasons({ phone, state: stateOf(p.address ?? ""), harborshieldEnrolled: enrolled.has(p.id), consent }, ctx);
    return { property_id: p.id, address: p.address, phone, consent_id: (consent as any)?.id ?? null, enrolled: enrolled.has(p.id), reasons };
  });
  const gates = { ...flags(), approved: ["approved", "running"].includes(c.status), callerIdVerified: !!num, dryRun: true, callsSoFar: 0, maxCalls: c.max_calls, spentCents: 0, maxSpendCents: c.max_spend_cents };
  const blocks = campaignBlocks(gates);
  if (data.mode === "dry_run" && blocks.length) return { error: `Dry run blocked: ${blocks.join(", ")}`, rows, blocks };

  let eligibleCount = 0;
  const save = rows.filter((r: any) => r.phone).map((r: any) => {
    const eligible = !r.reasons.length && (data.mode === "preview" || eligibleCount++ < c.max_calls);
    return { campaign_id: c.id, company_id: c.company_id, property_id: r.property_id, phone: r.phone, consent_id: r.consent_id, eligible, reasons: r.reasons, mode: data.mode, outcome: !eligible ? "ineligible" : data.mode === "dry_run" ? "dry_run_would_call" : "pending" };
  });
  await db.from("outbound_calls").delete().eq("campaign_id", c.id).eq("mode", data.mode);
  if (save.length) await db.from("outbound_calls").insert(save);
  await db.from("outbound_audit").insert({ company_id: c.company_id, campaign_id: c.id, actor: context.userId, action: `campaign:${data.mode}`, detail: { properties: rows.length, eligible: save.filter((r: any) => r.eligible).length } });
  const liveBlocks = campaignBlocks({ ...gates, dryRun: false });
  return { rows, blocks, liveBlocks };
});

/** StormBuddy super admin review: approve, reject back to draft, or set live mode (still blocked until both secrets exist). */
export const reviewCampaign = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => z.object({ campaignId: z.string().uuid(), action: z.enum(["approve", "reject", "stop"]) }).parse(d)).handler(async ({ data, context }) => {
  const { data: sa } = await (context.supabase as any).rpc("is_super_admin");
  if (sa !== true) return { error: "Super admin access required" };
  const db = await adminDb();
  const { data: c } = await db.from("outbound_campaigns").select("id, company_id, status").eq("id", data.campaignId).maybeSingle();
  if (!c) return { error: "Campaign not found" };
  if (data.action === "approve" && c.status !== "submitted") return { error: "Only submitted campaigns can be approved" };
  const patch = data.action === "approve" ? { status: "approved", approved_by: context.userId, approved_at: new Date().toISOString() } : data.action === "reject" ? { status: "draft", approved_by: null, approved_at: null } : { status: "stopped" };
  await db.from("outbound_campaigns").update(patch).eq("id", c.id);
  await db.from("outbound_audit").insert({ company_id: c.company_id, campaign_id: c.id, actor: context.userId, action: `campaign:${data.action}` });
  return { ok: true };
});

/** Live dialing entry point. Always checks every gate; the campaign dialer itself is intentionally not enabled yet. */
export const startLiveCampaign = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => z.object({ campaignId: z.string().uuid() }).parse(d)).handler(async ({ data, context }) => {
  const db = await adminDb();
  const { data: c } = await db.from("outbound_campaigns").select("*").eq("id", data.campaignId).maybeSingle();
  if (!c) return { error: "Campaign not found" };
  const f = flags();
  const { data: jo } = await db.from("phone_agents").select("status").eq("company_id", c.company_id).eq("kind", "outbound").maybeSingle();
  if (jo?.status !== "active") return { error: "Jackie Outbound isn't set up and active for this company" };
  const blocks = campaignBlocks({ ...f, approved: c.status === "approved", callerIdVerified: !!c.caller_id, dryRun: false, callsSoFar: 0, maxCalls: c.max_calls, spentCents: 0, maxSpendCents: c.max_spend_cents });
  await db.from("outbound_audit").insert({ company_id: c.company_id, campaign_id: c.id, actor: context.userId, action: "campaign:live_attempt_blocked", detail: { blocks } });
  return { error: `Live calling is not available: ${[...blocks, "dialer_not_enabled"].join(", ")}` };
});

/** One call to the owner's OWN opted-in number, after a typed confirmation. Blocked unless outbound is enabled and legal review is recorded. */
export const ownerTestCall = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => z.object({ companyId: z.string().uuid(), consentId: z.string().uuid(), callerId: z.string().regex(/^\+1[0-9]{10}$/), confirm: z.string() }).parse(d)).handler(async ({ data, context }) => {
  const { member } = await canManage(context, data.companyId, ["owner"]);
  if (!member) return { error: "Only the company owner can place a test call" };
  const db = await adminDb();
  const [{ data: consent }, { data: num }, { data: prof }] = await Promise.all([
    db.from("outbound_voice_consents").select("*").eq("id", data.consentId).eq("company_id", data.companyId).is("revoked_at", null).maybeSingle(),
    db.from("phone_numbers").select("id").eq("phone_number", data.callerId).eq("company_id", data.companyId).eq("status", "assigned").eq("purpose", "outbound").maybeSingle(),
    db.from("profiles").select("phone").eq("id", context.userId).maybeSingle(),
  ]);
  if (!consent || consent.recorded_by !== context.userId || consent.property_id) return { error: "Test calls go only to your own number, with AI-call consent you recorded for yourself" };
  if (data.confirm !== `CALL ${consent.phone}`) return { error: `Type exactly: CALL ${consent.phone}` };
  if (!num) return { error: "Caller ID must be a Jackie Outbound number (inbound receptionist numbers are never used to call out)" };
  const f = flags();
  const block = [!f.outboundEnabled && "outbound_disabled", !f.legalReviewed && "legal_review_missing"].filter(Boolean);
  await db.from("outbound_audit").insert({ company_id: data.companyId, actor: context.userId, action: block.length ? "owner_test:blocked" : "owner_test:placed", detail: { to: consent.phone, block, profilePhone: prof?.phone ?? null } });
  if (block.length) return { error: `Test call blocked: ${block.join(", ")}` };
  const lk = process.env["LOVABLE_API_KEY"], tk = process.env["TWILIO_API_KEY"];
  if (!lk || !tk) return { error: "Twilio is not linked" };
  const res = await fetch("https://connector-gateway.lovable.dev/twilio/Calls.json", { method: "POST", headers: { Authorization: `Bearer ${lk}`, "X-Connection-Api-Key": tk, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: consent.phone, From: data.callerId, Twiml: `<Response><Say>This is a StormBuddy test call from your AI phone agent. This call is generated by AI. No action is needed. Goodbye.</Say><Hangup/></Response>` }) });
  const body = await res.text();
  if (!res.ok) return { error: `Twilio [${res.status}]: ${body.slice(0, 300)}` };
  const sid = JSON.parse(body).sid;
  await db.from("outbound_calls").insert({ campaign_id: null as any, company_id: data.companyId, phone: consent.phone, consent_id: consent.id, eligible: true, mode: "owner_test", outcome: "queued", call_sid: sid }).then(() => null, () => null);
  return { ok: true, sid };
});

// Partner sandbox phone demo — SIMULATION ONLY. Never calls Twilio. Writes only to the caller's own demo company.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { SCENARIOS, SANDBOX_DAILY_SIM_LIMIT, runScenario } from "@/lib/phone-demo";
import { demoRoof } from "@/lib/sandbox-rules";
import { findDuplicateLead } from "@/lib/stormy-leads";

async function sandboxOnly(userId: string) {
  const db = (await import("@/integrations/supabase/client.server")).supabaseAdmin as any;
  const { data: su } = await db.from("sandbox_users").select("company_id, partner, rep_name").eq("user_id", userId).maybeSingle();
  if (!su) throw new Error("The phone demo is only available in partner demo accounts.");
  const { data: co } = await db.from("companies").select("is_sandbox, name").eq("id", su.company_id).maybeSingle();
  if (!co?.is_sandbox) throw new Error("Demo company not found");
  return { db, companyId: su.company_id as string, partner: su.partner as string, business: co.name as string };
}

export const getPhoneDemo = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { db, companyId, partner, business } = await sandboxOnly(context.userId);
  const since = new Date(Date.now() - 86400000).toISOString();
  const { data: ev } = await db.from("sandbox_events").select("id, detail, created_at").eq("company_id", companyId).eq("event", "phone_demo").order("created_at", { ascending: false }).limit(30);
  const used = (ev ?? []).filter((e: any) => e.created_at >= since).length;
  return { partner, business, history: ev ?? [], usedToday: used, limit: SANDBOX_DAILY_SIM_LIMIT };
});

export const runDemoCall = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => z.object({ scenarioId: z.string().max(40), inboundName: z.string().trim().min(1).max(40) }).parse(d)).handler(async ({ data, context }) => {
  const { db, companyId, business } = await sandboxOnly(context.userId);
  const s = SCENARIOS.find((x) => x.id === data.scenarioId);
  if (!s) return { error: "Unknown scenario" };
  const { count } = await db.from("sandbox_events").select("id", { count: "exact", head: true }).eq("company_id", companyId).eq("event", "phone_demo").gte("created_at", new Date(Date.now() - 86400000).toISOString());
  if ((count ?? 0) >= SANDBOX_DAILY_SIM_LIMIT) return { error: `Demo limit reached (${SANDBOX_DAILY_SIM_LIMIT} simulated calls per day). Try again tomorrow or reset.` };

  const { data: rows } = await db.from("crm_records").select("rec_id, data").eq("company_id", companyId).eq("kind", "leads");
  const leads = (rows ?? []).map((r: any) => ({ ...(r.data ?? {}), id: r.rec_id }));
  const stamp = Date.now().toString(36).toUpperCase().slice(-6);
  // "Existing lead" scenario needs a lead to match: seed a labeled sample one in the demo company if missing.
  if (s.existingLead && !findDuplicateLead(leads, s.caller.name, s.caller.address)) {
    const id = `DEMO-L-SEED${stamp}`;
    const seed = { id, name: s.caller.name, address: s.caller.address, phone: s.caller.phone, source: "Sample lead (demo)", status: "Contacted", value: 0, rep: "Demo Rep", created: new Date().toISOString().slice(0, 10), notes: "Sample demo lead seeded for the existing-lead scenario." };
    await db.from("crm_records").insert({ company_id: companyId, kind: "leads", rec_id: id, owner_id: context.userId, data: seed });
    leads.push(seed);
  }
  const existing = findDuplicateLead(leads, s.caller.name, s.caller.address);
  const r = runScenario(s, { inboundName: data.inboundName, business, existingLeadFound: !!existing });
  const label = r.product === "inbound" ? `Inbound Receptionist (${r.agentName}) — simulated call` : "Jackie Outbound — simulated call";
  const roof = s.caller.address ? demoRoof(s.caller.address) : null;
  let leadId: string | null = existing && s.existingLead ? existing.id : null, apptId: string | null = null;
  if (r.createsLead) {
    leadId = `DEMO-L-${stamp}`;
    await db.from("crm_records").insert({ company_id: companyId, kind: "leads", rec_id: leadId, owner_id: context.userId, data: {
      id: leadId, name: s.caller.name, address: s.caller.address, phone: s.caller.phone, state: s.caller.state, source: label, status: "New", value: 0, rep: "Unassigned", created: new Date().toISOString().slice(0, 10),
      notes: [`SIMULATED — no real call was placed.`, s.hail && `Sample hail: ${s.hail.inches}" on ${s.hail.date} (${s.hail.source}).`, roof && `Sample BuddyScope report (demo): ~${roof.sqft} sq ft, ${roof.facets} facets, pitch ${roof.pitch_degrees}°.`].filter(Boolean).join(" ") } });
  }
  if (r.createsAppointment && s.appointment) {
    if (!leadId) return { error: "No demo lead is linked, so no appointment was created." };
    apptId = `DEMO-A-${stamp}`;
    const d = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    await db.from("crm_records").insert({ company_id: companyId, kind: "appointments", rec_id: apptId, owner_id: context.userId, data: { id: apptId, leadId, title: `Inspection REQUEST — ${s.caller.name} (simulated, unconfirmed)`, date: d, time: s.appointment.split(" ").slice(1).join(" ") || "10:00 AM", client: s.caller.name, address: s.caller.address, phone: s.caller.phone, category: "Inspection", duration: 60 } });
  }
  await db.from("sandbox_events").insert({ user_id: context.userId, company_id: companyId, event: "phone_demo", detail: { scenario: s.id, title: s.title, product: r.product, agent: r.agentName, outcome: r.outcome, eligibility: r.eligibility, transcript: r.transcript, leadId, apptId, suppressed: r.suppress ? s.caller.phone : null, simulated: true } });
  return { result: r, leadId, apptId, roof, hail: s.hail ?? null, callerName: s.caller.name };
});

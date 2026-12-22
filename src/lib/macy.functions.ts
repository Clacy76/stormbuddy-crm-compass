// Macy, the AI supplement writer — engine copied from Storm Buddy Writer Market (same instructions and output shape).
import { createServerFn } from "@tanstack/react-start";
import { macyRunContent } from "@/lib/macy-input";
import { stormyRunInput } from "@/lib/supplement-evidence";
import { loadSupplementEvidence } from "@/lib/supplement-evidence.server";
import { z } from "zod";
import { createOpenAI } from "@ai-sdk/openai";
import { streamText, Output } from "ai";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createLovableAiGatewayRunIdFetch } from "@/lib/run-id";
import { assertOperational } from '@/lib/operational-controls.server';

const MacyReport = z.object({
  jurisdiction: z.object({
    city: z.string(),
    county: z.string(),
    state: z.string(),
    codeNotes: z.array(z.object({
      requirement: z.string(),
      codeReference: z.string(),
      whereToVerify: z.string(),
    })),
  }),
  photoFindings: z.array(z.object({ photoNumber: z.number(), observation: z.string() })),
  items: z.array(z.object({
    description: z.string(),
    category: z.string(),
    quantity: z.number().nullable(),
    unit: z.string(),
    formula: z.string().nullable(),
    note: z.string().nullable(),
    reason: z.string(),
    codeReference: z.string().nullable(),
    evidence: z.enum(["supported", "partial", "missing"]),
    evidenceNeeded: z.string(),
    unitPrice: z.number().nullable(),
    priceSource: z.enum(["carrier_estimate", "roofer_price_sheet", "macy_estimate", "none"]),
    priceNote: z.string(),
  })),
  missingEvidence: z.array(z.string()),
  coverLetter: z.string(),
});
export type MacyReport = z.infer<typeof MacyReport>;

const INSTRUCTIONS = `You are Macy, a roofing insurance supplement writer for Storm Buddy.
Rules you must follow:
- The roofer is responsible for evidence. Only call an item "supported" if the provided photos or documents clearly show it. Otherwise mark "partial" or "missing" and say exactly what photo/measurement/document the roofer must provide. Never invent evidence or measurements.
- Determine the jurisdiction (city, county, state) from the property address. For building-code items, name the likely code section (e.g. IRC R905.2.8.5 drip edge) but treat every code note as NOT YET VERIFIED: in whereToVerify, name the official source (city/county building department, adopted code edition and local amendments) the roofer must confirm.
- Write items as standard industry line items (category like RFG, numbered description, quantity, unit such as SQ/LF/EA). This structure works with any estimating tool or a plain printed estimate; the supplement must stand on its own evidence, not on any particular software. Leave quantity null when it cannot be proven from what was provided.
- In each item's reason, cite the photo numbers that show the damage or scope (e.g. "Photos 3 and 7 show creased shingles on the rear slope") plus the code reference when it applies. A provable estimate matters more than the software it was written in — if it can't be proven from photos and documents, don't include it.
- Use industry-standard quantity formulas when they apply (e.g. "SQ+(SQ*.15)", "P" for perimeter, "VAL*3", "SQ-3.61"). Use note for line notes like "IWS deducted from calculations".
- When reading a carrier (e.g. USAA/Xactimate) estimate: use its roof measurements (surface area, squares, perimeter, ridge, hip, valley); check notes before adding anything — e.g. waste %, ridge and starter often already included in the shingle line, debris haul-off may be in tear-off, permits may be paid separately on proof. Never duplicate something already included. Watch for felt lines that already deduct ice & water area. Don't apply the dwelling deductible to other structures. Note the price list (e.g. TXDF8X_OCT24).
- Pricing, in this order: (1) if the same or equivalent line item appears in the carrier estimate, reuse its unit price (priceSource carrier_estimate) — same price list, most defensible; (2) else use the roofer's price sheet if given (roofer_price_sheet); (3) else give your best estimate of the typical unit price for that item in that region and month (macy_estimate), and in priceNote say it must be checked against a current price list or supplier quote. Use none only if you truly cannot estimate. unitPrice is per unit, in USD, before tax and O&P.
- Compare against the carrier estimate when provided and only list items missing or under-scoped there.
- coverLetter: a professional, factual letter to the adjuster requesting review of the supplement items, referencing attached photos/documentation, with no unverified claims. Plain text. Sign it from the roofing company as "[Your name]\n[Company name]" — never sign as Macy or Storm Buddy.`;

const Input = z.object({
  supplementId: z.string().uuid(),
  city: z.string().max(100), county: z.string().max(100), state: z.string().max(50),
  workScope: z.string().max(300), priceSheet: z.string().max(10000),
  measurements: z.string().max(4000),
  photos: z.array(z.object({ name: z.string().max(200), dataUrl: z.string().max(2_000_000) })).max(12),
});

type Db = { from: (t: string) => any; rpc: (f: string, a: Record<string, unknown>) => any };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sup = any;
const log = (h: unknown, e: string) => [...((h as unknown[]) ?? []), { at: new Date().toISOString(), event: e }] as never;
/** A run that has sat in "Macy Analyzing" this long is treated as abandoned and may be started again. */
export const MACY_STALE_MS = 10 * 60_000;

/** Shared Macy engine: caller has already authorized and moved the supplement to "Macy Analyzing". */
async function analyze(supabase: Db, sup: Sup, extra: { city: string; county: string; state: string; workScope: string; priceSheet: string; measurements: string }, photos: { name: string; dataUrl: string }[], startEvent: string) {
  const apiKey = process.env["LOVABLE_API_KEY"];
  const started = log(sup.history, startEvent) as unknown;
  if (!apiKey) { await supabase.from("supplements").update({ status: "Draft", history: log(started, "Macy not configured") }).eq("id", sup.id); throw new Error("Macy isn't configured yet (missing AI key)."); }
  await supabase.from("supplements").update({ status: "Macy Analyzing", history: started as never }).eq("id", sup.id);
  const content = macyRunContent(sup, extra, photos);
  const provider = createOpenAI({ baseURL: "https://ai.gateway.lovable.dev/v1", apiKey, headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" }, fetch: createLovableAiGatewayRunIdFetch().fetch });
  let report: MacyReport;
  try {
    const result = streamText({
      model: provider.responses("openai/gpt-6-astra"), instructions: INSTRUCTIONS,
      messages: [{ role: "user", content: content as never }], output: Output.object({ schema: MacyReport }),
      providerOptions: { openai: { forceReasoning: true, reasoningEffort: "medium", reasoningSummary: "auto", store: false, include: ["reasoning.encrypted_content"] } },
    } as never);
    report = (await (result as unknown as { output: Promise<MacyReport> }).output) as MacyReport;
  } catch (e) {
    console.error("Macy AI error", e);
    const msg = e instanceof Error ? e.message : String(e);
    await supabase.from("supplements").update({ status: "Draft", history: log(started, "Macy analysis failed") }).eq("id", sup.id);
    if (/402|credit/i.test(msg)) throw new Error("Macy is out of AI credits right now.");
    if (/429|rate/i.test(msg)) throw new Error("Macy is busy — please try again in a minute.");
    throw new Error("Macy couldn't finish this supplement. Please try again.");
  }
  const { error: saveErr } = await supabase.from("supplements").update({ report: report as never, item_decisions: {}, attested: false, status: "Contractor Review", history: log(started, `Macy suggested ${report.items.length} items`) }).eq("id", sup.id);
  if (saveErr) throw new Error("Couldn't save Macy's report.");
  return report;
}

/** Atomically moves a Draft (any non-running status when re-running from the Supplements page, or an abandoned run) to "Macy Analyzing"; returns null when another run holds it. */
async function claimRun(supabase: Db, id: string, allowRerun: boolean) {
  const stale = new Date(Date.now() - MACY_STALE_MS).toISOString();
  const { data } = await supabase.from("supplements").update({ status: "Macy Analyzing" }).eq("id", id)
    .or(`${allowRerun ? 'status.neq."Macy Analyzing"' : "status.eq.Draft"},and(status.eq."Macy Analyzing",updated_at.lt.${stale})`).select("*").maybeSingle();
  return data as Sup | null;
}

/** Runs Macy on one saved supplement (signed-in members of its company only) and stores the report on it. */
export const runMacyOnSupplement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as unknown as Db;
    const { data: sup, error } = await supabase.from("supplements").select("*").eq("id", data.supplementId).maybeSingle();
    if (error || !sup) throw new Error("Supplement not found.");
    await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "runMacyOnSupplement", sup.company_id);
    await assertOperational(context.supabase,sup.company_id,'ai');
    const { data: canEdit } = await supabase.rpc("has_perm", { _company: sup.company_id, _area: "jobs", _action: "edit" });
    if (!canEdit) throw new Error("You don't have permission to edit this supplement.");
    const claimed = await claimRun(supabase, sup.id, true);
    if (!claimed) throw new Error("Macy is already working on this supplement. Try again in a few minutes.");
    const { supplementId: _id, photos, ...extra } = data;
    await analyze(supabase, claimed, extra, photos, "Macy analysis started");
    return { ok: true };
  });

const statusOf = (s: Sup) => {
  const r = s.report as MacyReport | null;
  return { id: s.id as string, orderNo: s.order_no as string, customer: s.customer as string, address: s.address as string, status: s.status as string,
    jobRecId: (s.job_rec_id ?? null) as string | null, hasCarrierEstimate: Boolean(String(s.carrier_estimate_text ?? "").trim()), items: r?.items.length ?? 0,
    missingEvidence: r?.missingEvidence ?? [], approvedByRoofer: Boolean(s.attested), paid: Boolean(s.paid), updatedAt: s.updated_at as string };
};

/** Stormy read: supplements this user can already see, with Macy's progress. Never returns the cover letter or adjuster email. */
export const stormyMacyStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ companyId: z.string().uuid(), query: z.string().max(200).optional(), jobRecIds: z.array(z.string().max(80)).max(40).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as unknown as Db;
    const cols = "id,order_no,customer,address,status,carrier_estimate_text,report,attested,paid,updated_at,job_rec_id";
    if (data.jobRecIds) {
      // Exact job/lead lookup for "prepare my supplement": only open supplements started from those records.
      if (!data.jobRecIds.length) return { supplements: [] };
      const { data: linked, error: e2 } = await supabase.from("supplements").select(cols).eq("company_id", data.companyId).in("job_rec_id", data.jobRecIds).neq("status", "Closed").order("updated_at", { ascending: false }).limit(20);
      if (e2) throw new Error("Couldn't read supplements.");
      return { supplements: (linked as Sup[]).map(statusOf) };
    }
    const { data: rows, error } = await supabase.from("supplements").select(cols)
      .eq("company_id", data.companyId).order("updated_at", { ascending: false }).limit(50);
    if (error) throw new Error("Couldn't read supplements.");
    const q = (data.query ?? "").toLowerCase().trim();
    const hits = (rows as Sup[]).filter((r) => !q || `${r.order_no} ${r.customer} ${r.address} ${r.job_rec_id ?? ""}`.toLowerCase().includes(q)).slice(0, 10);
    return { supplements: hits.map(statusOf) };
  });

/** Stormy write (after the in-chat Confirm): starts Macy's analysis from the documents saved on the supplement. No payment, submission or adjuster email. */
export const stormyStartMacy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ supplementId: z.string().uuid(), includeMeasurements: z.boolean().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as unknown as Db;
    const { data: sup } = await supabase.from("supplements").select("*").eq("id", data.supplementId).maybeSingle();
    if (!sup) return { ok: false as const, reason: "I couldn't find that supplement, or you can't see it." };
    await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "stormyStartMacy", sup.company_id);
    await assertOperational(context.supabase, sup.company_id, "ai");
    const { data: canEdit } = await supabase.rpc("has_perm", { _company: sup.company_id, _area: "jobs", _action: "edit" });
    if (!canEdit) return { ok: false as const, reason: "You need job edit permission to start Macy." };
    if (!String(sup.carrier_estimate_text ?? "").trim()) return { ok: false as const, reason: "This supplement has no carrier estimate saved yet. Add it (and photos) on the Supplements page first." };
    // Saved evidence is re-read here, as this user, so the chat can never supply its own "measurements".
    const run = stormyRunInput(await loadSupplementEvidence(supabase, sup), { includeMeasurements: data.includeMeasurements === true });
    if (data.includeMeasurements && !run.extra.measurements) return { ok: false as const, reason: "There are no saved roof measurements on this supplement's linked lead. Add them in the editor, or confirm again without measurements." };
    const audit = (detail: string) => supabase.from("access_audit").insert({ company_id: sup.company_id, actor: context.userId, action: "stormy_macy", detail });
    const claimed = await claimRun(supabase, sup.id, false);
    if (!claimed) return { ok: false as const, duplicate: true, reason: sup.status === "Draft" ? "Macy is already analyzing this supplement." : `This supplement is already at "${sup.status}". Re-run it on the Supplements page so your reviewed lines aren't overwritten by mistake.`, status: statusOf(sup) };
    await audit(`start ${sup.order_no}`);
    try {
      await analyze(supabase, claimed, run.extra, run.photos, run.startEvent);
    } catch (e) {
      await audit(`failed ${sup.order_no}`);
      return { ok: false as const, reason: e instanceof Error ? e.message : "Macy couldn't finish." };
    }
    await audit(`done ${sup.order_no}`);
    const { data: fresh } = await supabase.from("supplements").select("*").eq("id", sup.id).maybeSingle();
    return { ok: true as const, status: statusOf(fresh ?? claimed), included: run.included, notIncluded: run.notIncluded, note: "Ready for roofer review. No photos were examined; any photo-based proof is still needed. Nothing was paid, submitted or emailed to an adjuster." };
  });

/** Read-only: saved evidence for one supplement's own job/lead, with sources, limits and what is missing. Opens no photo or file contents. */
export const getSupplementEvidence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ supplementId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase as unknown as Db;
    const { data: sup } = await supabase.from("supplements").select("id,company_id,job_rec_id,address,carrier_estimate_text,notes").eq("id", data.supplementId).maybeSingle();
    if (!sup) throw new Error("Supplement not found.");
    return loadSupplementEvidence(supabase, sup);
  });

import { tradeScope } from "./plan-trades";
import { TRADE_LABEL } from "./plan-trades-model";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { PlanDocument } from "./concept-plan";
import { normalizePlanProject, serializePlanProject, summarizeProject, type SerializedPlanProject } from "./plan-floors";
import type { PlanEstimateSource } from "./plan-estimate";

const uuid = (value: unknown) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value ?? ""));
const companyInput = (input: { companyId: string }) => {
  if (!uuid(input.companyId)) throw new Error("Invalid company");
  return { companyId: input.companyId };
};
const leadId = (value: unknown) => {
  const id = String(value ?? "").trim().slice(0, 80);
  return id || null;
};
async function allowed(ctx: { supabase: any }, companyId: string, lead: string | null, owner: string, action: "view" | "create" | "edit") {
  const { data, error } = await ctx.supabase.rpc("concept_plan_allowed", { _company: companyId, _lead: lead, _owner: owner, _action: action });
  if (error || !data) throw new Error("You do not have permission for this plan or its linked lead");
}

export const listConceptPlans = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(companyInput)
  .handler(async ({ data, context }) => {
    await allowed(context, data.companyId, null, context.userId, "view");
    const { data: rows, error } = await context.supabase.from("concept_plans").select("id,company_id,lead_rec_id,created_by,title,latest_revision,latest_summary,created_at,updated_at").eq("company_id", data.companyId).order("updated_at", { ascending: false }).limit(60);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const getConceptPlan = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: { companyId: string; planId: string }) => ({ ...companyInput(input), planId: String(input.planId) }))
  .handler(async ({ data, context }) => {
    if (!uuid(data.planId)) throw new Error("Invalid plan");
    const [{ data: plan, error }, { data: revisions, error: revisionError }, { data: files, error: fileError }] = await Promise.all([
      context.supabase.from("concept_plans").select("*").eq("company_id", data.companyId).eq("id", data.planId).maybeSingle(),
      context.supabase.from("concept_plan_revisions").select("id,plan_id,company_id,revision,created_by,created_at").eq("company_id", data.companyId).eq("plan_id", data.planId).order("revision", { ascending: false }).limit(100),
      context.supabase.from("concept_plan_files").select("id,plan_id,company_id,original_name,mime_type,byte_size,page_number,created_by,created_at").eq("company_id", data.companyId).eq("plan_id", data.planId).order("created_at", { ascending: false }),
    ]);
    if (error || revisionError || fileError) throw new Error(error?.message ?? revisionError?.message ?? fileError?.message);
    if (!plan) throw new Error("Plan not found or not available in your access");
    const { data: latest, error: latestError } = await context.supabase.from("concept_plan_revisions").select("*").eq("company_id", data.companyId).eq("plan_id", data.planId).eq("revision", plan.latest_revision).single();
    if (latestError || !latest) throw new Error(latestError?.message ?? "The latest plan revision is unavailable");
    return { plan, revisions: revisions ?? [], files: files ?? [], document: serializePlanProject(normalizePlanProject(latest.data)) };
  });

export const getConceptPlanRevision = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: { companyId: string; planId: string; revision: number }) => ({ ...companyInput(input), planId: String(input.planId), revision: Math.floor(Number(input.revision)) }))
  .handler(async ({ data, context }) => {
    if (!uuid(data.planId) || data.revision < 1) throw new Error("Invalid plan revision");
    const { data: row, error } = await context.supabase.from("concept_plan_revisions").select("*").eq("company_id", data.companyId).eq("plan_id", data.planId).eq("revision", data.revision).single();
    if (error || !row) throw new Error(error?.message ?? "Revision not found");
    return { revision: row, document: serializePlanProject(normalizePlanProject(row.data)) };
  });

export const saveConceptPlan = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: { companyId: string; planId?: string | null; title: string; leadRecId?: string | null; baseRevision: number; document: PlanDocument | SerializedPlanProject }) => ({
    ...companyInput(input), planId: input.planId || null, title: String(input.title ?? "").trim().slice(0, 160), leadRecId: leadId(input.leadRecId),
    baseRevision: Math.floor(Number(input.baseRevision)), document: serializePlanProject(normalizePlanProject(input.document)),
  }))
  .handler(async ({ data, context }) => {
    if (!data.title) throw new Error("Enter a plan name");
    if (data.planId && !uuid(data.planId)) throw new Error("Invalid plan");
    if (data.baseRevision < 0 || data.baseRevision > 100000) throw new Error("Invalid plan revision");
    if (!data.planId && data.baseRevision !== 0) throw new Error("A new plan must start at revision zero");
    const project = normalizePlanProject(data.document), floorDocuments = project.floors.map((floor) => floor.document);
    if (!data.planId && floorDocuments.some((document) => document.underlay)) throw new Error("Save the blank plan before adding a reference underlay");
    for (const document of floorDocuments.filter((item) => item.underlay)) {
      if (!data.planId) throw new Error("Save the blank plan before adding a reference underlay");
      const { data: file } = await context.supabase.from("concept_plan_files").select("id").eq("company_id", data.companyId).eq("plan_id", data.planId).eq("id", document.underlay!.fileId).maybeSingle();
      if (!file) throw new Error("The reference underlay does not belong to this plan");
    }
    const refs = [...new Set(floorDocuments.flatMap((document) => (document.additions ?? []).flatMap((a) => [...a.photoFileIds, ...(a.conceptFileId ? [a.conceptFileId] : [])])))];
    if (refs.length) {
      if (!data.planId || refs.some((id) => !uuid(id))) throw new Error("Addition photos must belong to this saved plan");
      const { data: owned } = await context.supabase.from("concept_plan_files").select("id").eq("company_id", data.companyId).eq("plan_id", data.planId).in("id", refs);
      if ((owned ?? []).length !== refs.length) throw new Error("Addition photos must belong to this plan");
    }
    const summary = summarizeProject(project);
    const { data: result, error } = await context.supabase.rpc("commit_concept_plan", {
      _plan: data.planId as string, _company: data.companyId, _lead: data.leadRecId as string, _title: data.title,
      _data: data.document as never, _summary: summary as never, _base_revision: data.baseRevision,
    });
    if (error || !result) throw new Error(error?.message ?? "Could not save plan revision");
    const saved = result as { plan: any; revision: any };
    return { plan: saved.plan, revision: saved.revision, document: data.document };
  });

export const getConceptPlanEstimateSource = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: { companyId: string; planId: string; revision: number; leadRecId: string }) => ({ ...companyInput(input), planId: String(input.planId), revision: Math.floor(Number(input.revision)), leadRecId: leadId(input.leadRecId) }))
  .handler(async ({ data, context }): Promise<PlanEstimateSource> => {
    if (!uuid(data.planId) || !data.leadRecId || data.revision < 1) throw new Error("Invalid plan estimate source");
    const [{ data: plan }, { data: revision }] = await Promise.all([
      context.supabase.from("concept_plans").select("id,title,lead_rec_id").eq("company_id", data.companyId).eq("id", data.planId).maybeSingle(),
      context.supabase.from("concept_plan_revisions").select("revision,data,created_at").eq("company_id", data.companyId).eq("plan_id", data.planId).eq("revision", data.revision).maybeSingle(),
    ]);
    if (!plan || !revision || plan.lead_rec_id !== data.leadRecId) throw new Error("This saved plan revision is not available for the selected lead");
    const project = normalizePlanProject(revision.data), summary = summarizeProject(project);
    const trades: { trade: string; label: string; counts: { label: string; qty: number }[]; routeCount: number; status: string }[] = [];
    for (const floor of project.floors) for (const scope of tradeScope(floor.document)) {
      let target = trades.find((item) => item.trade === scope.trade);
      if (!target) { target = { trade: scope.trade, label: TRADE_LABEL[scope.trade], counts: [], routeCount: 0, status: "" }; trades.push(target); }
      target.routeCount += scope.routeCount;
      target.status = [...new Set([target.status, scope.status].filter(Boolean))].join("; ");
      for (const count of scope.counts) {
        const existing = target.counts.find((item) => item.label === count.label);
        if (existing) existing.qty += count.qty; else target.counts.push({ ...count });
      }
    }
    if (!(summary.addedAreaSqft > 0)) throw new Error("Close the proposed plan area and save that revision before using its quantities");
    return { planId: plan.id, revision: revision.revision, title: plan.title, savedAt: revision.created_at, areaSqft: summary.addedAreaSqft, proposedWallFt: summary.proposedWallFt, doors: summary.doors, windows: summary.windows, garageOpenings: summary.garageOpenings, ...(trades.length ? { trades } : {}) };
  });

function bytesMatchMime(bytes: Uint8Array, mime: string) {
  const ascii = (start: number, length: number) => String.fromCharCode(...bytes.slice(start, start + length));
  if (mime === "application/pdf") return ascii(0, 5) === "%PDF-";
  if (mime === "image/png") return bytes.length > 8 && bytes[0] === 0x89 && ascii(1, 3) === "PNG";
  if (mime === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/webp") return ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP";
  return false;
}

export const uploadConceptPlanUnderlay = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: { companyId: string; planId: string; name: string; mime: string; dataBase64: string }) => ({ ...companyInput(input), planId: String(input.planId), name: String(input.name ?? "").trim().slice(0, 200), mime: String(input.mime), dataBase64: String(input.dataBase64 ?? "") }))
  .handler(async ({ data, context }) => {
    if (!uuid(data.planId) || !data.name) throw new Error("Invalid plan or file name");
    if (!["image/png", "image/jpeg", "image/webp", "application/pdf"].includes(data.mime)) throw new Error("Upload a PNG, JPEG, WebP or PDF reference");
    if (data.dataBase64.length < 10 || data.dataBase64.length > 11_200_000) throw new Error("Reference file must be smaller than 8 MB");
    const { data: plan } = await context.supabase.from("concept_plans").select("created_by,lead_rec_id").eq("company_id", data.companyId).eq("id", data.planId).maybeSingle();
    if (!plan) throw new Error("Plan not found");
    await allowed(context, data.companyId, plan.lead_rec_id, plan.created_by, "edit");
    const bytes = Uint8Array.from(atob(data.dataBase64), (character) => character.charCodeAt(0));
    if (bytes.length < 10 || bytes.length > 8_000_000 || !bytesMatchMime(bytes, data.mime)) throw new Error("The file is too large or its contents do not match its file type");
    const extension = data.mime === "application/pdf" ? "pdf" : data.mime === "image/png" ? "png" : data.mime === "image/webp" ? "webp" : "jpg";
    const path = `${data.companyId}/concept-plans/${data.planId}/${crypto.randomUUID()}.${extension}`;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: uploadError } = await supabaseAdmin.storage.from("field-photos").upload(path, bytes, { contentType: data.mime, upsert: false });
    if (uploadError) throw new Error(`Could not upload private reference: ${uploadError.message}`);
    const { data: file, error } = await context.supabase.from("concept_plan_files").insert({ company_id: data.companyId, plan_id: data.planId, storage_path: path, original_name: data.name, mime_type: data.mime, byte_size: bytes.length, page_number: 1, created_by: context.userId }).select("id,plan_id,company_id,original_name,mime_type,byte_size,page_number,created_by,created_at").single();
    if (error || !file) { await supabaseAdmin.storage.from("field-photos").remove([path]); throw new Error(error?.message ?? "Could not save reference metadata"); }
    return file;
  });

export const getConceptPlanUnderlayUrl = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: { companyId: string; planId: string; fileId: string }) => ({ ...companyInput(input), planId: String(input.planId), fileId: String(input.fileId) }))
  .handler(async ({ data, context }) => {
    if (!uuid(data.planId) || !uuid(data.fileId)) throw new Error("Invalid reference file");
    const { data: file } = await context.supabase.from("concept_plan_files").select("id,storage_path,original_name,mime_type").eq("company_id", data.companyId).eq("plan_id", data.planId).eq("id", data.fileId).maybeSingle();
    if (!file) throw new Error("Reference file not found or not available in your access");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed, error } = await supabaseAdmin.storage.from("field-photos").createSignedUrl(file.storage_path, 3600);
    if (error || !signed?.signedUrl) throw new Error(error?.message ?? "Could not open the private reference");
    return { fileId: file.id, name: file.original_name, mime: file.mime_type, signedUrl: signed.signedUrl };
  });

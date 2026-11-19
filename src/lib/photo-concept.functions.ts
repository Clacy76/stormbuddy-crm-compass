/**
 * Photo-to-concept server functions for Plan Builder. Photos stay private (field-photos bucket,
 * concept_plan_files rows); the edited concept image is saved as a NEW file so the original is
 * never overwritten. Concept images never create geometry — see photo-addition.ts.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { concept_prompt, type AdditionType, type Attachment } from "./photo-addition";

const uuid = (v: unknown) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(v ?? ""));
const TYPES: AdditionType[] = ["garage", "room", "pergola", "shed", "other"];
export const IMAGE_EDIT_MODEL = "openai/gpt-image-2.5-sunburst" as const;

async function planFor(ctx: { supabase: any }, companyId: string, planId: string, action: "view" | "edit") {
  if (!uuid(companyId) || !uuid(planId)) throw new Error("Invalid plan");
  const { data: plan } = await ctx.supabase.from("concept_plans").select("id,created_by,lead_rec_id").eq("company_id", companyId).eq("id", planId).maybeSingle();
  if (!plan) throw new Error("Plan not found or not available in your access");
  const { data: ok, error } = await ctx.supabase.rpc("concept_plan_allowed", { _company: companyId, _lead: plan.lead_rec_id, _owner: plan.created_by, _action: action });
  if (error || !ok) throw new Error("You do not have permission for this plan or its linked lead");
  return plan as { id: string; created_by: string; lead_rec_id: string | null };
}

/** Plan photos plus the linked lead's job photos the caller can already see (RLS as the user). */
export const listPhotoSources = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: { companyId: string; planId: string }) => ({ companyId: String(i.companyId), planId: String(i.planId) }))
  .handler(async ({ data, context }) => {
    const plan = await planFor(context, data.companyId, data.planId, "view");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: files } = await context.supabase.from("concept_plan_files").select("id,original_name,mime_type,storage_path,created_at").eq("company_id", data.companyId).eq("plan_id", data.planId).like("mime_type", "image/%").order("created_at", { ascending: false }).limit(40);
    const planRows = files ?? [];
    const signed = planRows.length ? (await supabaseAdmin.storage.from("field-photos").createSignedUrls(planRows.map((f) => f.storage_path), 3600)).data ?? [] : [];
    const planPhotos = planRows.map((f, i) => ({ source: "plan" as const, id: f.id, name: f.original_name, concept: f.original_name.startsWith("Stormy concept"), url: signed[i]?.signedUrl ?? null }));
    let jobPhotos: { source: "lead"; id: string; name: string; concept: false; url: string | null }[] = [];
    if (plan.lead_rec_id) {
      const { data: rows } = await context.supabase.from("lead_photos").select("id,path,name,folder").eq("company_id", data.companyId).eq("lead_rec_id", plan.lead_rec_id).not("folder", "in", "(Contracts,Insurance,Permits,Invoices,Warranty,Other)").order("created_at", { ascending: false }).limit(40);
      const list = (rows ?? []).filter((r) => /\.(jpe?g|png|webp)$/i.test(r.path));
      const s = list.length ? (await context.supabase.storage.from("field-photos").createSignedUrls(list.map((r) => r.path), 3600)).data ?? [] : [];
      jobPhotos = list.map((r, i) => ({ source: "lead" as const, id: r.id, name: r.name || "Job photo", concept: false as const, url: s[i]?.signedUrl ?? null }));
    }
    return { planPhotos, jobPhotos, hasLead: !!plan.lead_rec_id };
  });

/** Copies an authorized job photo into this plan's private files (original job photo untouched). */
export const attachJobPhoto = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: { companyId: string; planId: string; photoId: string }) => ({ companyId: String(i.companyId), planId: String(i.planId), photoId: String(i.photoId) }))
  .handler(async ({ data, context }) => {
    const plan = await planFor(context, data.companyId, data.planId, "edit");
    if (!uuid(data.photoId) || !plan.lead_rec_id) throw new Error("Link this plan to a lead to use its job photos");
    const { data: photo } = await context.supabase.from("lead_photos").select("id,path,name").eq("company_id", data.companyId).eq("lead_rec_id", plan.lead_rec_id).eq("id", data.photoId).maybeSingle();
    if (!photo) throw new Error("Job photo not found or not available in your access");
    const { data: blob, error } = await context.supabase.storage.from("field-photos").download(photo.path);
    if (error || !blob) throw new Error("Could not read the job photo");
    return storePlanImage(context, data.companyId, data.planId, new Uint8Array(await blob.arrayBuffer()), blob.type || "image/jpeg", `Job photo — ${photo.name || "photo"}`);
  });

async function storePlanImage(context: { supabase: any; userId: string }, companyId: string, planId: string, bytes: Uint8Array, mime: string, name: string) {
  const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  const contentType = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  if (bytes.length > 12_000_000) throw new Error("Image is larger than 12 MB");
  const path = `${companyId}/concept-plans/${planId}/${crypto.randomUUID()}.${ext}`;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error: up } = await supabaseAdmin.storage.from("field-photos").upload(path, bytes, { contentType, upsert: false });
  if (up) throw new Error(`Could not save the private image: ${up.message}`);
  const { data: file, error } = await context.supabase.from("concept_plan_files").insert({ company_id: companyId, plan_id: planId, storage_path: path, original_name: name.slice(0, 200), mime_type: contentType, byte_size: bytes.length, page_number: 1, created_by: context.userId }).select("id,original_name").single();
  if (error || !file) { await supabaseAdmin.storage.from("field-photos").remove([path]); throw new Error(error?.message ?? "Could not save image metadata"); }
  const { data: signed } = await supabaseAdmin.storage.from("field-photos").createSignedUrl(path, 3600);
  return { id: file.id as string, name: file.original_name as string, url: signed?.signedUrl ?? null };
}

/**
 * Edited concept preview from one private plan photo via the AI image-edit provider. Returns a
 * typed failure instead of throwing for provider problems so the UI can say what happened.
 */
export const draftPhotoConcept = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: { companyId: string; planId: string; fileId: string; type: AdditionType; attachment: Attachment; side: string; request: string; widthFt?: number; depthFt?: number }) => ({
    companyId: String(i.companyId), planId: String(i.planId), fileId: String(i.fileId), type: TYPES.includes(i.type) ? i.type : "other" as AdditionType,
    attachment: i.attachment === "attached" ? "attached" as const : "detached" as const, side: (["front", "back", "left", "right"] as const).find((s) => s === i.side) ?? "back" as const,
    request: String(i.request ?? "").trim().slice(0, 400), widthFt: Number(i.widthFt) || undefined, depthFt: Number(i.depthFt) || undefined,
  }))
  .handler(async ({ data, context }) => {
    await planFor(context, data.companyId, data.planId, "edit");
    await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "photoConceptImage", data.companyId);
    if (!uuid(data.fileId)) throw new Error("Choose a photo first");
    const { data: file } = await context.supabase.from("concept_plan_files").select("id,storage_path,mime_type,original_name").eq("company_id", data.companyId).eq("plan_id", data.planId).eq("id", data.fileId).maybeSingle();
    if (!file || !String(file.mime_type).startsWith("image/")) throw new Error("Photo not found in this plan");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: blob, error: dl } = await supabaseAdmin.storage.from("field-photos").download(file.storage_path);
    if (dl || !blob) throw new Error("Could not read the private photo");
    const prompt = concept_prompt(data.type, data.attachment, data.side, data.request, data.widthFt && data.depthFt ? { widthFt: data.widthFt, depthFt: data.depthFt } : undefined);
    const { editImage, GatewayError } = await import("@lovable.dev/ai-gateway");
    let b64: string | undefined;
    try {
      const image = new Blob([await blob.arrayBuffer()], { type: file.mime_type });
      const result = await editImage({ model: IMAGE_EDIT_MODEL, image, prompt, size: "auto", output_format: "png", quality: "medium" });
      b64 = (result as { data?: { b64_json?: string | null }[] }).data?.[0]?.b64_json ?? undefined;
    } catch (error) {
      if (error instanceof GatewayError) {
        console.error("photo concept image edit failed", error.code, error.httpStatus, error.ids);
        const reason = error.httpStatus === 402 ? "AI image credits are used up for this workspace." : error.httpStatus === 429 ? "The image service is busy; try again in a minute." : "The image service could not edit this photo.";
        return { ok: false as const, reason, provider: IMAGE_EDIT_MODEL };
      }
      throw error;
    }
    if (!b64) return { ok: false as const, reason: "The image service returned no picture (it may have declined this request).", provider: IMAGE_EDIT_MODEL };
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const saved = await storePlanImage(context, data.companyId, data.planId, bytes, "image/png", `Stormy concept — ${data.type} from ${file.original_name}`.slice(0, 200));
    return { ok: true as const, provider: IMAGE_EDIT_MODEL, sourceFileId: file.id as string, concept: saved, prompt };
  });

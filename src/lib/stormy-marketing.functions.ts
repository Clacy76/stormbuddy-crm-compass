import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { contentWarnings, marketingDraftSchema, marketingGenerateSchema, timezoneSchema } from "./stormy-marketing";

const companySchema = z.object({ companyId: z.string().uuid() });
export const getStormyMarketing = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(companySchema).handler(async ({ data, context }) => {
  const { readMarketingWorkspace } = await import("./stormy-marketing.server");
  return readMarketingWorkspace(context.supabase, data.companyId, context.userId);
});
export const saveMarketingOnboarding = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({
  companyId: z.string().uuid(), company: z.string().trim().min(1).max(120), areas: z.string().trim().min(1).max(2000), services: z.string().trim().min(1).max(2000),
  website: z.union([z.literal(""), z.string().url().max(300)]), voice: z.string().max(200), logos: z.array(z.string().url().max(500)).max(10), timezone: timezoneSchema,
})).handler(async ({ data, context }) => {
  const { requireMarketing } = await import("./stormy-marketing.server");
  await requireMarketing(context.supabase, data.companyId, "edit");
  const { error } = await context.supabase.from("marketing_brand").upsert({ company_id: data.companyId, from_name: data.company, service_areas: data.areas, services: data.services, website_url: data.website || null, tone: data.voice, approved_logos: data.logos, timezone: data.timezone, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  const audit = await context.supabase.from("marketing_events").insert({ company_id: data.companyId, actor: context.userId, action: "marketing_onboarding_saved", entity: "marketing_brand", entity_id: data.companyId });
  if (audit.error) throw new Error(audit.error.message);
  return { ok: true };
});
export const selectMarketingPackage = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(companySchema.extend({ package: z.enum(["starter", "pro", "growth"]) })).handler(async ({ data, context }) => {
  const { requireMarketing } = await import("./stormy-marketing.server"); await requireMarketing(context.supabase, data.companyId, "edit");
  const { data: owner } = await context.supabase.rpc("has_company_role", { _company: data.companyId, _roles: ["owner"] });
  if (!owner) throw new Error("Company owner must select the optional package");
  const { error } = await context.supabase.from("marketing_brand").upsert({ company_id: data.companyId, proposed_package: data.package });
  if (error) throw new Error(error.message);
  const audit = await context.supabase.from("marketing_events").insert({ company_id: data.companyId, actor: context.userId, action: "proposed_package_selected", entity: "marketing_brand", entity_id: data.companyId, detail: { package: data.package, activated: false } });
  if (audit.error) throw new Error(audit.error.message);
  return { ok: true, activated: false, message: "Package interest saved. Proposed pricing; no subscription activated or charge created." };
});
export const saveMarketingDraft = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(marketingDraftSchema).handler(async ({ data, context }) => {
  const { requireMarketing } = await import("./stormy-marketing.server"); await requireMarketing(context.supabase, data.companyId, "edit");
  const row = { company_id: data.companyId, kind: data.kind, channel: data.channel, title: data.title, body: data.body, facts: data.facts, ai_disclosure: data.aiDisclosure, planned_at: data.plannedAt, timezone: data.timezone, status: "draft" };
  const q = data.id ? context.supabase.from("marketing_content").update(row).eq("id", data.id).eq("company_id", data.companyId).eq("revision", data.revision ?? 0) : context.supabase.from("marketing_content").insert(row);
  const { data: saved, error } = await q.select("id,revision").single();
  if (error) throw new Error("Draft was not saved; it may have changed in another window. Refresh and review.");
  return { ...saved, warnings: contentWarnings(data.body, data.facts) };
});
export const reviewMarketingDraft = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(companySchema.extend({ id: z.string().uuid(), revision: z.number().int().positive(), action: z.enum(["approve", "cancel"]), checks: z.object({ facts: z.boolean(), rights: z.boolean(), privacy: z.boolean(), platform: z.boolean(), disclosure: z.boolean() }) })).handler(async ({ data, context }) => {
  const { requireMarketing } = await import("./stormy-marketing.server"); await requireMarketing(context.supabase, data.companyId, "edit");
  const { data: row, error } = await context.supabase.from("marketing_content").update({ status: data.action === "approve" ? "approved" : "archived", review_checks: data.checks }).eq("id", data.id).eq("company_id", data.companyId).eq("revision", data.revision).select("id,status,approved_revision").single();
  if (error) throw new Error(error.message);
  return row;
});
export const marketingVersionHistory = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(companySchema.extend({ id: z.string().uuid() })).handler(async ({ data, context }) => {
  const { requireMarketing } = await import("./stormy-marketing.server"); await requireMarketing(context.supabase, data.companyId, "view");
  const { data: rows, error } = await context.supabase.from("marketing_content_versions").select("revision,snapshot,created_at").eq("company_id", data.companyId).eq("content_id", data.id).order("revision", { ascending: false });
  if (error) throw new Error(error.message); return rows ?? [];
});
export const exportMarketingDraft = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(companySchema.extend({ id: z.string().uuid(), revision: z.number().int().positive() })).handler(async ({ data, context }) => {
  const { requireMarketing } = await import("./stormy-marketing.server"); await requireMarketing(context.supabase, data.companyId, "view");
  const { data: row, error } = await context.supabase.from("marketing_content").select("*").eq("id", data.id).eq("company_id", data.companyId).eq("revision", data.revision).single();
  if (error) throw new Error(error.message);
  const approved = row.status === "approved" && row.approved_revision === row.revision;
  const { error: auditError } = await context.supabase.from("marketing_events").insert({ company_id: data.companyId, actor: context.userId, action: "content_exported", entity: "marketing_content", entity_id: row.id, detail: { revision: row.revision, approved } });
  if (auditError) throw new Error(auditError.message);
  return { filename: `stormy-marketing-${row.id.slice(0,8)}-v${row.revision}.txt`, text: `${approved ? "APPROVED FOR MANUAL PUBLICATION" : "UNAPPROVED DRAFT — NOT FOR PUBLICATION"}\n${row.title}\nChannel: ${row.channel} · Revision: ${row.revision}\n${row.source === "stormy" ? "AI-assisted content — human factual review required\n" : ""}Planned: ${row.planned_at ?? "Not scheduled"} (${row.timezone})\n\n${row.body}\n\nSupplied evidence: ${row.facts || "None"}\n`, approved };
});
export const createMarketingAI = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(marketingGenerateSchema).handler(async ({ data, context }) => {
  try { const { generateMarketingDraft } = await import("./stormy-marketing.server"); return { result: await generateMarketingDraft(context.supabase, context.userId, data), error: null }; }
  catch (error) { return { result: null, error: error instanceof Error ? error.message : "Draft generation failed" }; }
});
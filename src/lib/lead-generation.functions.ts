import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CatalogSchema, CompanyInput, FavoriteInput, FollowUpInput, QuoteInput, ReviewInput } from "./lead-generation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

async function authorize(client: SupabaseClient<Database>, companyId: string, action: string) {
  const [{ data: member, error: memberError }, { data: allowed, error }] = await Promise.all([
    client.rpc("is_member", { _company: companyId }),
    client.rpc("has_perm", { _company: companyId, _area: "leads", _action: action }),
  ]);
  if (memberError || error || !member || !allowed) throw new Error("You don't have access to this company's lead generation.");
}

// This intentionally remains unavailable until the source deploys the agreed public catalog contract.
// No source database key or StormBuddy bearer token is passed to the other application.
async function catalog() {
  try {
    const response = await fetch("https://leadgen.stormbuddy.co/api/public/stormbuddy/v1/catalog", { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return { connected: false, providers: [], issue: "The shared provider catalog is not connected yet." } as const;
    const parsed = CatalogSchema.safeParse(await response.json());
    if (!parsed.success) return { connected: false, providers: [], issue: "The provider catalog connection returned an unsupported response." } as const;
    return { connected: true, providers: parsed.data.providers, issue: null } as const;
  } catch {
    return { connected: false, providers: [], issue: "The shared provider catalog is currently unavailable." } as const;
  }
}
async function requireProvider(providerId: string) {
  const result = await catalog();
  if (!result.connected) throw new Error("Provider connection isn't ready. Nothing has been sent.");
  const provider = result.providers.find((p) => p.id === providerId);
  if (!provider) throw new Error("Provider no longer available.");
  if (provider.demo) throw new Error("This is a sample provider. Real quote requests and reviews are unavailable.");
  return provider;
}

export const getLeadGeneration = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => CompanyInput.parse(d)).handler(async ({ data, context }) => {
  await authorize(context.supabase, data.companyId, "view");
  const [source, favorites, requests, reviews, role, events] = await Promise.all([
    catalog(),
    context.supabase.from("leadgen_favorites").select("provider_id").eq("company_id", data.companyId).eq("user_id", context.userId),
    context.supabase.from("leadgen_requests").select("*").eq("company_id", data.companyId).order("created_at", { ascending: false }),
    context.supabase.from("leadgen_reviews").select("*").eq("company_id", data.companyId).eq("user_id", context.userId),
    context.supabase.from("leadgen_platform_roles").select("role").eq("user_id", context.userId).maybeSingle(),
    context.supabase.from("leadgen_request_events").select("*").eq("company_id", data.companyId).order("created_at", { ascending: true }),
  ]);
  if (favorites.error || requests.error || reviews.error || role.error || events.error) throw new Error("Could not load lead generation activity.");
  return { ...source, favorites: (favorites.data ?? []).map((f) => f.provider_id), requests: requests.data ?? [], reviews: reviews.data ?? [], events: events.data ?? [], platformAdmin: role.data?.role === "marketplace_admin" };
});
export const saveLeadProvider = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => FavoriteInput.parse(d)).handler(async ({ data, context }) => {
  await authorize(context.supabase, data.companyId, "view");
  if (data.saved) {
    const source = await catalog();
    if (!source.connected || !source.providers.some((p) => p.id === data.providerId)) throw new Error("Provider unavailable; no favorite was saved.");
  }
  const result = data.saved
    ? await context.supabase.from("leadgen_favorites").upsert({ company_id: data.companyId, user_id: context.userId, provider_id: data.providerId }, { onConflict: "company_id,user_id,provider_id", ignoreDuplicates: true })
    : await context.supabase.from("leadgen_favorites").delete().eq("company_id", data.companyId).eq("user_id", context.userId).eq("provider_id", data.providerId);
  if (result.error) throw new Error("Could not update saved providers.");
  return { ok: true };
});
export const createLeadQuote = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => QuoteInput.parse(d)).handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "createLeadQuote", data.companyId);
  await authorize(context.supabase, data.companyId, "create");
  const { data: existing } = await context.supabase.from("leadgen_requests").select("id").eq("company_id", data.companyId).eq("id", data.requestId).maybeSingle();
  if (existing) return { id: existing.id, status: "awaiting_delivery" };
  const provider = await requireProvider(data.providerId);
  const { error } = await context.supabase.from("leadgen_requests").insert({ id: data.requestId, company_id: data.companyId, created_by: context.userId, provider_id: provider.id, provider_name: provider.name, contact_name: data.contactName, business_name: data.businessName, email: data.email, phone: data.phone, service_area: data.serviceArea, lead_type: data.leadType, monthly_budget: data.monthlyBudget, message: data.message });
  if (error) throw new Error("Could not save your quote request.");
  return { id: data.requestId, status: "awaiting_delivery" };
});
export const saveLeadReview = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => ReviewInput.parse(d)).handler(async ({ data, context }) => {
  await authorize(context.supabase, data.companyId, "create");
  await requireProvider(data.providerId);
  const { data: profile } = await context.supabase.from("profiles").select("display_name").eq("id", context.userId).maybeSingle();
  const { error } = await context.supabase.from("leadgen_reviews").upsert({ company_id: data.companyId, user_id: context.userId, provider_id: data.providerId, author_name: profile?.display_name || "StormBuddy member", rating: data.rating, body: data.body, status: "awaiting_publication", remote_id: null, updated_at: new Date().toISOString() }, { onConflict: "company_id,user_id,provider_id" });
  if (error) throw new Error("Could not save your review.");
  return { ok: true };
});
export const followUpLeadQuote = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => FollowUpInput.parse(d)).handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "followUpLeadQuote", data.companyId);
  await authorize(context.supabase, data.companyId, "edit");
  const { data: request, error } = await context.supabase.from("leadgen_requests").select("id").eq("company_id", data.companyId).eq("id", data.requestId).maybeSingle();
  if (error || !request) throw new Error("Quote request not found.");
  const { data: existing } = await context.supabase.from("leadgen_request_events").select("id").eq("id", data.eventId).eq("request_id", data.requestId).maybeSingle();
  if (existing) return { ok: true };
  const { error: saveError } = await context.supabase.from("leadgen_request_events").insert({ id: data.eventId, request_id: data.requestId, company_id: data.companyId, created_by: context.userId, kind: "follow_up", body: data.body });
  if (saveError) throw new Error("Could not save your follow-up.");
  return { ok: true };
});
export const getLeadGenerationAdmin = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => CompanyInput.parse(d)).handler(async ({ data, context }) => {
  await authorize(context.supabase, data.companyId, "view");
  const { data: role, error } = await context.supabase.from("leadgen_platform_roles").select("role").eq("user_id", context.userId).maybeSingle();
  if (error || role?.role !== "marketplace_admin") throw new Error("Marketplace administrator access required.");
  return { connected: false, issue: "Catalog editing and review moderation require the source marketplace's secure administration connection." };
});
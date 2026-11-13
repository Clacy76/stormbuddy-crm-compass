import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { evaluateWarranty, warrantyInputSchema } from "./warranty";

export const getWarrantyAssessments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ companyId: z.string().uuid(), jobId: z.string().trim().min(1).max(100) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.from("warranty_assessments").select("*").eq("company_id", data.companyId).eq("job_rec_id", data.jobId).order("created_at", { ascending: false }).limit(30);
    if (error) throw new Error("Saved warranty checks could not be loaded");
    return { assessments: rows ?? [] };
  });

export const saveWarrantyCheck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => warrantyInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = evaluateWarranty(data);
    const { data: row, error } = await context.supabase.rpc("save_warranty_assessment", {
      // Generated RPC types do not mark nullable UUID arguments nullable; the database accepts NULL here.
      _company: data.companyId, _job: data.jobId, _order: data.orderId!, _request: data.requestId,
      _manufacturer: data.manufacturer, _product: data.shingleProduct, _tier: data.warrantyTier,
      _cart: data.cart, _classifications: data.classifications, _conditions: data.conditions,
      _findings: result.findings, _outcome: result.outcome, _source_url: result.source.url,
      _source_version: result.source.version, _source_verified: result.source.verifiedAt,
    });
    if (error || !row) throw new Error(error?.message ?? "Warranty check could not be saved");
    return { assessment: row, evaluation: result, message: result.outcome === "review_ready" ? "Material review is ready for manufacturer review. Registration remains pending." : "Saved with items that need verification. This is not a warranty eligibility pass." };
  });

export const confirmWarrantyRegistration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ assessmentId: z.string().uuid(), reference: z.string().trim().min(3).max(240) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase.rpc("confirm_warranty_registration", { _assessment: data.assessmentId, _reference: data.reference });
    if (error || !row) throw new Error(error?.message ?? "Manufacturer confirmation could not be recorded");
    return { assessment: row, message: "Manufacturer confirmation recorded from the supplied reference." };
  });

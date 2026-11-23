import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { calibrationError, imageryBytesMatchMime, type CoverageReview, type ImageryProvider, type UploadCalibration } from "./roof-imagery";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { GOOGLE_TRACING_RIGHTS_MESSAGE, imageryRightsFromFlags } from "./imagery-rights";
import { requirePlatformSuperAdmin } from "./platform-admin";

const uuid = (value: unknown) => /^[0-9a-f-]{36}$/i.test(String(value ?? ""));
const coverageValues: CoverageReview[] = ["not_reviewed", "complete", "partial", "obstructed"];
const providerValues: ImageryProvider[] = ["google_maps", "upload"];

function calibrationInput(value: UploadCalibration | null | undefined): UploadCalibration | null {
  if (value == null) return null;
  const calibration = {
    metersPerPixel: Number(value.metersPerPixel), centerLat: Number(value.centerLat), centerLng: Number(value.centerLng),
    pixelWidth: Number(value.pixelWidth), pixelHeight: Number(value.pixelHeight), northUpConfirmed: value.northUpConfirmed === true,
  };
  const error = calibrationError(calibration);
  if (error) throw new Error(error);
  return calibration;
}

async function permission(supabase: SupabaseClient<Database>, companyId: string, action: "view" | "edit") {
  const { data: allowed } = await supabase.rpc("has_perm", { _company: companyId, _area: "leads", _action: action });
  if (!allowed) throw new Error(action === "edit" ? "You don't have permission to change measurement imagery" : "You don't have permission to view measurement imagery");
}

export const getImageryAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { companyId: string }) => {
    if (!uuid(data.companyId)) throw new Error("Invalid company");
    return { companyId: data.companyId };
  })
  .handler(async ({ data, context }) => {
    await permission(context.supabase, data.companyId, "view");
    const sb = await import("@/lib/sandbox.server");
    return { ...imageryRightsFromFlags(process.env), sandbox: await sb.sandboxCompanyOf(context.userId) === data.companyId };
  });

/** Starts a provider-independent measurement without geocoding, Solar, Google imagery, or an existing scan. */
export const createUploadedRoofWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { companyId: string; leadRecId?: string; address: string; diagnostics?: boolean }) => {
    if (!uuid(data.companyId)) throw new Error("Invalid company");
    const address = String(data.address ?? "").trim();
    if (address.length < 5 || address.length > 200) throw new Error("Enter a full street address");
    return { companyId: data.companyId, leadRecId: String(data.leadRecId ?? "").slice(0, 80), address, diagnostics: data.diagnostics === true };
  })
  .handler(async ({ data, context }) => {
    if (data.diagnostics) await requirePlatformSuperAdmin(context);
    await permission(context.supabase, data.companyId, "edit");
    const recent = await context.supabase.from("roof_measurements").select("*").eq("company_id", data.companyId).eq("provider", "Uploaded ortho workspace").eq("address", data.address).gte("created_at", new Date(Date.now() - 120_000).toISOString()).order("created_at", { ascending: false }).limit(1);
    const existing = recent.data?.find((row) => data.leadRecId ? row.lead_rec_id === data.leadRecId : !row.lead_rec_id);
    if (existing) return existing;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: saved, error } = await supabaseAdmin.from("roof_measurements").insert({
      company_id: data.companyId, lead_rec_id: data.leadRecId || null, address: data.address, created_by: context.userId,
      status: "done", sqft: 0, squares: 0, squares_waste: 0, waste_pct: 10, pitch_degrees: 0, facets: 0, flat_pct: 0, segments: [],
      provider: "Uploaded ortho workspace", building_match_status: "unverified",
      message: "Provider-independent workspace. Upload a permitted ortho reference, enter its real calibration, and trace in the separate provider view. No Google data has been requested or imported.",
    }).select("*").single();
    if (error) throw new Error(error.message);
    return saved;
  });

export const getRoofImageryWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { companyId: string; sourceId: string; diagnostics?: boolean }) => {
    if (!uuid(data.companyId) || !uuid(data.sourceId)) throw new Error("Invalid measurement imagery workspace");
    return { companyId: data.companyId, sourceId: data.sourceId, diagnostics: data.diagnostics === true };
  })
  .handler(async ({ data, context }) => {
    if (data.diagnostics) await requirePlatformSuperAdmin(context);
    await permission(context.supabase, data.companyId, "view");
    const [{ data: source }, { data: workspace }, { data: references }] = await Promise.all([
      context.supabase.from("roof_measurements").select("id").eq("id", data.sourceId).eq("company_id", data.companyId).maybeSingle(),
      context.supabase.from("roof_imagery_workspaces").select("*").eq("company_id", data.companyId).eq("source_measurement_id", data.sourceId).maybeSingle(),
      context.supabase.from("roof_imagery_references").select("*").eq("company_id", data.companyId).eq("source_measurement_id", data.sourceId).order("created_at", { ascending: false }),
    ]);
    if (!source) throw new Error("Measurement not found");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const paths = (references ?? []).map((reference) => reference.storage_path);
    const { data: signed } = paths.length ? await supabaseAdmin.storage.from("field-photos").createSignedUrls(paths, 3600) : { data: [] };
    const urls = Object.fromEntries((signed ?? []).map((item) => [item.path, item.signedUrl]));
    return {
      selection: workspace ? {
        provider: workspace.selected_provider as ImageryProvider,
        referenceId: workspace.selected_reference_id ?? undefined,
        coverageReview: workspace.coverage_review as CoverageReview,
        calibration: workspace.calibration as unknown as UploadCalibration | null,
      } : { provider: "google_maps" as const, coverageReview: "not_reviewed" as const, calibration: null },
      references: (references ?? []).map((reference) => ({
        id: reference.id, name: reference.original_name, signedUrl: urls[reference.storage_path] ?? null,
        captureDate: reference.capture_date, scaleDescription: reference.scale_description, projection: reference.projection,
        attribution: reference.attribution, pixelWidth: reference.pixel_width, pixelHeight: reference.pixel_height,
        byteSize: reference.byte_size, createdAt: reference.created_at,
      })),
    };
  });

export const uploadRoofImageryReference = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { companyId: string; sourceId: string; name: string; mime: string; dataBase64: string; pixelWidth: number; pixelHeight: number; captureDate?: string | undefined; scaleDescription?: string | undefined; projection?: string | undefined; attribution: string; permissionConfirmed: boolean; diagnostics?: boolean }) => {
    if (!uuid(data.companyId) || !uuid(data.sourceId)) throw new Error("Invalid measurement imagery workspace");
    if (!["image/png", "image/jpeg", "image/webp"].includes(data.mime)) throw new Error("Upload a PNG, JPEG or WebP reference image");
    if (typeof data.dataBase64 !== "string" || data.dataBase64.length < 10 || data.dataBase64.length > 8_200_000) throw new Error("Reference image must be smaller than 6 MB");
    const pixelWidth = Number(data.pixelWidth), pixelHeight = Number(data.pixelHeight);
    if (!Number.isInteger(pixelWidth) || !Number.isInteger(pixelHeight) || pixelWidth < 16 || pixelHeight < 16 || pixelWidth > 20_000 || pixelHeight > 20_000) throw new Error("Image dimensions must be between 16 and 20,000 pixels");
    const name = String(data.name ?? "").trim().slice(0, 200);
    const attribution = String(data.attribution ?? "").trim().slice(0, 300);
    if (!name || attribution.length < 3) throw new Error("Name the file and its source or attribution");
    if (data.permissionConfirmed !== true) throw new Error("Confirm that you have permission to use this reference");
    const captureDate = data.captureDate ? String(data.captureDate) : null;
    if (captureDate && !/^\d{4}-\d{2}-\d{2}$/.test(captureDate)) throw new Error("Capture date must be YYYY-MM-DD or left unknown");
    return {
      companyId: data.companyId, sourceId: data.sourceId, name, mime: data.mime, dataBase64: data.dataBase64,
      pixelWidth, pixelHeight, captureDate, scaleDescription: String(data.scaleDescription ?? "").trim().slice(0, 300) || null,
      projection: String(data.projection ?? "").trim().slice(0, 200) || null, attribution,
      diagnostics: data.diagnostics === true,
    };
  })
  .handler(async ({ data, context }) => {
    if (data.diagnostics) await requirePlatformSuperAdmin(context);
    await permission(context.supabase, data.companyId, "edit");
    const { data: source } = await context.supabase.from("roof_measurements").select("id").eq("id", data.sourceId).eq("company_id", data.companyId).maybeSingle();
    if (!source) throw new Error("Measurement not found");
    const bytes = Uint8Array.from(atob(data.dataBase64), (character) => character.charCodeAt(0));
    if (bytes.length < 10 || bytes.length > 6_000_000) throw new Error("Reference image must be smaller than 6 MB");
    if (!imageryBytesMatchMime(bytes, data.mime)) throw new Error("The file contents do not match its declared image type");
    const extension = data.mime === "image/png" ? "png" : data.mime === "image/webp" ? "webp" : "jpg";
    const path = `${data.companyId}/roof-imagery/${data.sourceId}/${crypto.randomUUID()}.${extension}`;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: uploadError } = await supabaseAdmin.storage.from("field-photos").upload(path, bytes, { contentType: data.mime });
    if (uploadError) throw new Error("The private reference image could not be uploaded");
    const { data: saved, error } = await context.supabase.from("roof_imagery_references").insert({
      company_id: data.companyId, source_measurement_id: data.sourceId, uploaded_by: context.userId,
      storage_path: path, original_name: data.name, mime_type: data.mime, byte_size: bytes.length,
      pixel_width: data.pixelWidth, pixel_height: data.pixelHeight, capture_date: data.captureDate,
      scale_description: data.scaleDescription, projection: data.projection, attribution: data.attribution, permission_confirmed: true,
    }).select("id").single();
    if (error) {
      await supabaseAdmin.storage.from("field-photos").remove([path]);
      throw new Error(error.message);
    }
    return { ok: true, id: saved.id };
  });

export const deleteRoofImageryReference = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { companyId: string; referenceId: string; diagnostics?: boolean }) => {
    if (!uuid(data.companyId) || !uuid(data.referenceId)) throw new Error("Invalid uploaded reference");
    return { companyId: data.companyId, referenceId: data.referenceId, diagnostics: data.diagnostics === true };
  })
  .handler(async ({ data, context }) => {
    if (data.diagnostics) await requirePlatformSuperAdmin(context);
    await permission(context.supabase, data.companyId, "edit");
    const { data: reference } = await context.supabase.from("roof_imagery_references").select("id,storage_path").eq("id", data.referenceId).eq("company_id", data.companyId).maybeSingle();
    if (!reference) throw new Error("Uploaded reference not found");
    const [{ data: selected }, { data: used }] = await Promise.all([
      context.supabase.from("roof_imagery_workspaces").select("id").eq("company_id", data.companyId).eq("selected_reference_id", data.referenceId).limit(1),
      context.supabase.from("roof_measurements").select("id").eq("company_id", data.companyId).filter("visual_source->>referenceId", "eq", data.referenceId).limit(1),
    ]);
    if (selected?.length || used?.length) throw new Error("Switch the workspace away from this upload and retain references used by saved reports");
    const { error } = await context.supabase.from("roof_imagery_references").delete().eq("id", data.referenceId).eq("company_id", data.companyId);
    if (error) throw new Error(error.message);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: storageError } = await supabaseAdmin.storage.from("field-photos").remove([reference.storage_path]);
    if (storageError) throw new Error("Reference metadata was removed, but private file cleanup failed");
    return { ok: true };
  });

export const saveRoofImagerySelection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { companyId: string; sourceId: string; provider: ImageryProvider; referenceId?: string | undefined; coverageReview: CoverageReview; calibration?: UploadCalibration | null | undefined; diagnostics?: boolean }) => {
    if (!uuid(data.companyId) || !uuid(data.sourceId)) throw new Error("Invalid measurement imagery workspace");
    if (!providerValues.includes(data.provider)) throw new Error("Unknown imagery provider");
    if (!coverageValues.includes(data.coverageReview)) throw new Error("Unknown roof-coverage review status");
    if (data.provider === "google_maps" && (data.referenceId || data.calibration)) throw new Error("Google selection cannot include an upload or calibration");
    if (data.provider === "upload" && !uuid(data.referenceId)) throw new Error("Choose an uploaded reference");
    if (data.referenceId && !uuid(data.referenceId)) throw new Error("Invalid uploaded reference");
    return {
      companyId: data.companyId, sourceId: data.sourceId, provider: data.provider,
      referenceId: data.referenceId ?? null, coverageReview: data.coverageReview,
      calibration: data.provider === "upload" ? calibrationInput(data.calibration) : null,
      diagnostics: data.diagnostics === true,
    };
  })
  .handler(async ({ data, context }) => {
    if (data.diagnostics) await requirePlatformSuperAdmin(context);
    await permission(context.supabase, data.companyId, "edit");
    if (data.provider === "google_maps" && !imageryRightsFromFlags(process.env).googleTracing) throw new Error(GOOGLE_TRACING_RIGHTS_MESSAGE);
    const { data: source } = await context.supabase.from("roof_measurements").select("id").eq("id", data.sourceId).eq("company_id", data.companyId).maybeSingle();
    if (!source) throw new Error("Measurement not found");
    if (data.provider === "upload") {
      const { data: reference } = await context.supabase.from("roof_imagery_references").select("id,pixel_width,pixel_height,permission_confirmed").eq("id", data.referenceId!).eq("company_id", data.companyId).eq("source_measurement_id", data.sourceId).maybeSingle();
      if (!reference || reference.permission_confirmed !== true) throw new Error("Uploaded reference must belong to this measurement and include its permission attestation");
      if (data.calibration && (data.calibration.pixelWidth !== reference.pixel_width || data.calibration.pixelHeight !== reference.pixel_height)) throw new Error("Calibration dimensions must match the uploaded image");
    }
    const { data: saved, error } = await context.supabase.from("roof_imagery_workspaces").upsert({
      company_id: data.companyId, source_measurement_id: data.sourceId, selected_provider: data.provider,
      selected_reference_id: data.referenceId, coverage_review: data.coverageReview,
      calibration: data.calibration as unknown as Json, updated_by: context.userId, updated_at: new Date().toISOString(),
    }, { onConflict: "source_measurement_id" }).select("*").single();
    if (error) throw new Error(error.message);
    return { ok: true, selection: { provider: saved.selected_provider, referenceId: saved.selected_reference_id, coverageReview: saved.coverage_review, calibration: saved.calibration } };
  });

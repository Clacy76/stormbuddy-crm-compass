import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { avgPitchDegrees, flatPercent, planeTotals, squares, squaresWithWaste, sqftFromM2, DEFAULT_WASTE, type Segment } from "@/lib/roof-math";
import { traceFacetError, traceTotals, type TraceFacet } from "@/lib/roof-trace";
import { classifyTracedEdges, traceEdgeInputError, tracedEdgeTotals, type TraceEdgeKindInput } from "@/lib/roof-edges";
import { imageryTraceError, visualSourceSnapshot, type ImageryReferenceMetadata, type ImagerySelection, type VisualSourceSnapshot } from "@/lib/roof-imagery";
import { GOOGLE_TRACING_RIGHTS_MESSAGE, imageryRightsFromFlags } from "@/lib/imagery-rights";
import type { Json } from "@/integrations/supabase/types";
import { measurementProviderError } from "@/lib/measure-errors";
import { measurementAccess } from "@/lib/billing-bridge";
import { internalToolAccess } from "@/lib/internal-demo";
import { requirePlatformSuperAdmin } from "@/lib/platform-admin";

async function googleRequestError(response: Response, operation: string): Promise<Error> {
  const body = await response.text();
  console.error(`${operation} failed [${response.status}]`, body.slice(0, 500));
  return new Error(measurementProviderError(operation, response.status, body));
}

export const DAILY_MEASURE_LIMIT = 200;
export const IMG_ZOOM = 20, IMG_W = 640, IMG_H = 400;
const GW = "https://connector-gateway.lovable.dev/google_maps";

/** Measures one roof from Google's roof data and saves it to the company. Signed-in, leads-edit only, 200/company/day. leadRecId may be empty for a quick address-only measure. */
export const measureRoof = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; leadRecId?: string; address: string }) => {
    if (!/^[0-9a-f-]{36}$/i.test(d.companyId)) throw new Error("Invalid company");
    const address = String(d.address ?? "").trim();
    if (address.length < 5 || address.length > 200) throw new Error("Enter a full street address");
    return { companyId: d.companyId, leadRecId: String(d.leadRecId ?? "").slice(0, 80), address };
  })
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("has_perm", { _company: data.companyId, _area: "leads", _action: "edit" });
    if (!ok) throw new Error("You don't have permission to order measurements");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const sb = await import("@/lib/sandbox.server");
    if (await sb.sandboxCompanyOf(context.userId) === data.companyId) {
      // Demo accounts get a labeled sample roof only inside the sandbox; Google is never called for it.
      const { demoRoof } = await import("@/lib/sandbox-rules");
      const r = demoRoof(data.address);
      await sb.logSandbox(context.userId, data.companyId, "measure", { address: data.address });
      const { data: saved, error } = await supabaseAdmin.from("roof_measurements").insert({ company_id: data.companyId, lead_rec_id: data.leadRecId || null, address: data.address, created_by: context.userId,
        status: "done", sqft: r.sqft, squares: squares(r.sqft), squares_waste: squaresWithWaste(r.sqft, DEFAULT_WASTE), waste_pct: DEFAULT_WASTE, pitch_degrees: r.pitch_degrees, facets: r.facets, flat_pct: 0, segments: [],
        message: "DEMO SAMPLE — not a real measurement of this address.", formatted_address: data.address }).select("*").single();
      if (error) throw new Error(error.message);
      return saved;
    }

    const { data: entitlements, error: entitlementError } = await context.supabase
      .from("billing_entitlements")
      .select("product_area, environment, status, current_period_end")
      .eq("company_id", data.companyId);
    const { data: grants, error: grantError } = await context.supabase
      .from("measurement_access_grants").select("kind, scope, revoked_at").eq("company_id", data.companyId).is("revoked_at", null);
    const { data: internalGrants, error: internalGrantError } = await context.supabase
      .from("internal_tool_grants").select("user_id, kind, scope, revoked_at").eq("company_id", data.companyId).eq("user_id", context.userId).is("revoked_at", null);
    if (entitlementError || grantError || internalGrantError) throw new Error("We couldn't verify this company's subscription or internal demo access. No measurement provider request was made.");
    if (!measurementAccess(entitlements ?? [], grants ?? []).allowed && !internalToolAccess(internalGrants ?? [], context.userId, "measurements")) {
      throw new Error("Measurements and estimates require an active StormBuddy CRM subscription or an authorized owner-internal demo grant. No charge, BuddyScope checkout or provider request was created.");
    }

    // Address measurement uses the configured provider connection. Contract-review status is disclosed in owner setup,
    // but does not globally disable this established workflow or alter tenant, sandbox, permission or daily-limit guards.

    // Double-click guard: reuse a measurement of the same lead (or same quick-measure address) from the last 2 minutes.
    const since2 = new Date(Date.now() - 120_000).toISOString();
    const recentQ = supabaseAdmin.from("roof_measurements").select("*").eq("company_id", data.companyId).gte("created_at", since2).limit(1);
    const { data: recent } = data.leadRecId
      ? await recentQ.eq("lead_rec_id", data.leadRecId)
      : await recentQ.is("lead_rec_id", null).ilike("address", data.address);
    if (recent?.[0]) return recent[0];

    const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
    const { count } = await supabaseAdmin.from("roof_measurements").select("id", { count: "exact", head: true }).eq("company_id", data.companyId).gte("created_at", dayAgo);
    if ((count ?? 0) >= DAILY_MEASURE_LIMIT) throw new Error(`Daily limit of ${DAILY_MEASURE_LIMIT} measurements reached. Try again tomorrow.`);

    const lk = process.env["LOVABLE_API_KEY"], gk = process.env["GOOGLE_MAPS_API_KEY"];
    if (!lk || !gk) throw new Error("Measurements aren't connected yet");
    const headers = { Authorization: `Bearer ${lk}`, "X-Connection-Api-Key": gk };

    const save = async (row: Record<string, unknown>) => {
      const { data: saved, error } = await supabaseAdmin.from("roof_measurements").insert({ company_id: data.companyId, lead_rec_id: data.leadRecId || null, address: data.address, created_by: context.userId, ...row }).select("*").single();
      if (error) throw new Error(error.message);
      return saved;
    };

    const g = await fetch(`${GW}/maps/api/geocode/json?address=${encodeURIComponent(data.address)}`, { headers });
    if (!g.ok) throw await googleRequestError(g, "Address lookup");
    const gj = await g.json() as { results?: { formatted_address?: string; geometry: { location: { lat: number; lng: number } } }[] };
    const formatted = gj.results?.[0]?.formatted_address ?? null;
    const loc = gj.results?.[0]?.geometry.location;
    if (!loc) return save({ status: "not_found", message: "Google couldn't find that address." });

    const s = await fetch(`${GW}/solar/v1/buildingInsights:findClosest?location.latitude=${loc.lat}&location.longitude=${loc.lng}&requiredQuality=LOW&fields=name,center,imageryDate,imageryQuality,solarPotential.wholeRoofStats(areaMeters2,groundAreaMeters2),solarPotential.roofSegmentStats(pitchDegrees,azimuthDegrees,stats.areaMeters2,stats.groundAreaMeters2,boundingBox),solarPotential.solarPanels(center,orientation,yearlyEnergyDcKwh,segmentIndex),solarPotential.panelCapacityWatts,solarPotential.panelHeightMeters,solarPotential.panelWidthMeters,solarPotential.maxSunshineHoursPerYear`, { headers });
    if (s.status === 404) return save({ status: "no_data", lat: loc.lat, lng: loc.lng, message: "Google has no roof data for this home yet (common for new builds and rural homes)." });
    if (!s.ok) throw await googleRequestError(s, "Roof data request");
    type LL = { latitude?: number; longitude?: number };
    const sj = await s.json() as { name?: string; center?: LL; imageryDate?: { year: number; month: number; day: number }; imageryQuality?: string; solarPotential?: { wholeRoofStats?: { areaMeters2?: number; groundAreaMeters2?: number }; panelCapacityWatts?: number; maxSunshineHoursPerYear?: number; solarPanels?: { yearlyEnergyDcKwh?: number; center?: LL; orientation?: string; segmentIndex?: number }[]; panelHeightMeters?: number; panelWidthMeters?: number; roofSegmentStats?: { pitchDegrees?: number; azimuthDegrees?: number; stats?: { areaMeters2?: number; groundAreaMeters2?: number }; boundingBox?: { sw?: LL; ne?: LL } }[] } };
    const raw = sj.solarPotential?.roofSegmentStats ?? [];
    const planes = raw.slice(0, 60).map((x) => ({ pitchDegrees: x.pitchDegrees ?? 0, azimuthDegrees: x.azimuthDegrees ?? 0, areaM2: x.stats?.areaMeters2 ?? 0, groundAreaM2: x.stats?.groundAreaMeters2 ?? 0, sw: { lat: x.boundingBox?.sw?.latitude ?? 0, lng: x.boundingBox?.sw?.longitude ?? 0 }, ne: { lat: x.boundingBox?.ne?.latitude ?? 0, lng: x.boundingBox?.ne?.longitude ?? 0 } }));
    const area = sj.solarPotential?.wholeRoofStats?.areaMeters2;
    if (!area) return save({ status: "no_data", lat: loc.lat, lng: loc.lng, message: "Google returned no roof area for this home." });
    const segs: Segment[] = raw.map((x) => ({ pitchDegrees: x.pitchDegrees ?? 0, areaM2: x.stats?.areaMeters2 ?? 0 }));
    const ground = sj.solarPotential?.wholeRoofStats?.groundAreaMeters2;
    const sqft = sqftFromM2(area);
    const d = sj.imageryDate;
    // Google's own per-panel yearly DC kWh, best first. Stored as-is for the solar estimate; null when Google has none.
    const kwh = (sj.solarPotential?.solarPanels ?? []).map((x) => x.yearlyEnergyDcKwh ?? 0).filter((x) => x > 0).sort((a, b) => b - a).slice(0, 300);
    // Panel spots for the Buddy Scope layout view (same fields Buddy Scope reads), best first.
    const panels = (sj.solarPotential?.solarPanels ?? []).filter((x) => (x.yearlyEnergyDcKwh ?? 0) > 0 && Number.isFinite(x.center?.latitude) && Number.isFinite(x.center?.longitude))
      .map((x) => ({ lat: x.center!.latitude!, lng: x.center!.longitude!, portrait: x.orientation === "PORTRAIT", azimuth: planes[x.segmentIndex ?? -1]?.azimuthDegrees ?? 180, kwh: x.yearlyEnergyDcKwh!, segment: Number.isInteger(x.segmentIndex) ? x.segmentIndex! : null }))
      .sort((a, b) => b.kwh - a.kwh).slice(0, 300);
    const solar = kwh.length ? { kwh, panels, panelHeightM: sj.solarPotential?.panelHeightMeters ?? 1.879, panelWidthM: sj.solarPotential?.panelWidthMeters ?? 1.045, panelWatts: sj.solarPotential?.panelCapacityWatts ?? null, sunHoursPerYear: sj.solarPotential?.maxSunshineHoursPerYear ?? null } : null;
    return save({ solar,
      status: "done", lat: loc.lat, lng: loc.lng, sqft, squares: squares(sqft), squares_waste: squaresWithWaste(sqft, DEFAULT_WASTE), waste_pct: DEFAULT_WASTE,
      pitch_degrees: avgPitchDegrees(segs), facets: segs.length, flat_pct: flatPercent(segs),
      segments: planes, ground_sqft: ground ? sqftFromM2(ground) : null, imagery_quality: sj.imageryQuality ?? null, formatted_address: formatted,
      imagery_date: d ? `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}` : null,
      source_raw: sj as unknown as Json,
      source_building_name: sj.name ?? null,
      source_building_id: sj.name?.split("/").filter(Boolean).at(-1) ?? null,
      source_building_center: sj.center && Number.isFinite(sj.center.latitude) && Number.isFinite(sj.center.longitude) ? { lat: sj.center.latitude, lng: sj.center.longitude } : null,
      building_match_status: "unverified",
    });
  });

type BoxIn = { pitchDegrees: number; rotationDegrees?: number; azimuthDegrees?: number; sw: { lat: number; lng: number }; ne: { lat: number; lng: number }; base?: { pitchDegrees: number; areaM2: number; groundAreaM2: number; sw: { lat: number; lng: number }; ne: { lat: number; lng: number } } };

/** Saves a hand-adjusted copy of a scan (boxes dragged/added/removed). No Google call, so it doesn't count against the daily limit. */
export const saveAdjustedRoof = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; leadRecId?: string; sourceId: string; planes: BoxIn[] }) => {
    if (!/^[0-9a-f-]{36}$/i.test(d.companyId)) throw new Error("Invalid company");
    if (!/^[0-9a-f-]{36}$/i.test(d.sourceId)) throw new Error("Invalid source report");
    const planes = (Array.isArray(d.planes) ? d.planes : []).slice(0, 60);
    if (!planes.length) throw new Error("Keep at least one roof plane");
    for (const p of planes) {
      const nums = [p.sw?.lat, p.sw?.lng, p.ne?.lat, p.ne?.lng];
      if (!nums.every((n) => Number.isFinite(n)) || Math.abs(p.sw.lat) > 85 || Math.abs(p.ne.lat) > 85 || Math.abs(p.sw.lng) > 180 || Math.abs(p.ne.lng) > 180) throw new Error("A plane sits outside the map");
      if (p.ne.lat <= p.sw.lat || p.ne.lng <= p.sw.lng) throw new Error("A plane box is inside out");
      if (!Number.isFinite(p.pitchDegrees) || p.pitchDegrees < 0 || p.pitchDegrees > 60) throw new Error("Pitch must be between 0/12 and 20/12");
      if (p.rotationDegrees !== undefined && (!Number.isFinite(p.rotationDegrees) || p.rotationDegrees < 0 || p.rotationDegrees >= 360)) throw new Error("Box rotation must be between 0 and 359 degrees");
      if (p.base) {
        const b = p.base;
        if (![b.pitchDegrees, b.areaM2, b.groundAreaM2, b.sw?.lat, b.sw?.lng, b.ne?.lat, b.ne?.lng].every((n) => Number.isFinite(n)) || b.areaM2 <= 0 || b.areaM2 > 10000 || b.groundAreaM2 < 0 || b.pitchDegrees < 0 || b.pitchDegrees > 60) throw new Error("A plane's original scan data is invalid");
      }
    }
    return { companyId: d.companyId, leadRecId: String(d.leadRecId ?? "").slice(0, 80), sourceId: d.sourceId, planes };
  })
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("has_perm", { _company: data.companyId, _area: "leads", _action: "edit" });
    if (!ok) throw new Error("You don't have permission to adjust measurements");
    if (!imageryRightsFromFlags(process.env).googleAdjustments) throw new Error(GOOGLE_TRACING_RIGHTS_MESSAGE);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: src } = await supabaseAdmin.from("roof_measurements").select("*").eq("id", data.sourceId).eq("company_id", data.companyId).single();
    if (!src || src.status !== "done" || typeof src.lat !== "number" || typeof src.lng !== "number") throw new Error("Original scan not found");
    if (src.lead_rec_id && data.leadRecId && src.lead_rec_id !== data.leadRecId) throw new Error("The correction must stay on the original report's lead");
    for (const p of data.planes) {
      if (Math.abs(p.sw.lat - src.lat) > 0.02 || Math.abs(p.ne.lat - src.lat) > 0.02 || Math.abs(p.sw.lng - src.lng) > 0.02 || Math.abs(p.ne.lng - src.lng) > 0.02) throw new Error("Planes must stay on the scanned property");
    }
    const t = planeTotals(data.planes.map((p) => ({ pitchDegrees: p.pitchDegrees, rotationDegrees: p.rotationDegrees ?? 0, sw: p.sw, ne: p.ne, ...(p.base ? { base: p.base } : {}) })));
    const segments = t.rows.map((r, i) => ({ pitchDegrees: r.pitchDegrees, rotationDegrees: r.rotationDegrees ?? 0, azimuthDegrees: data.planes[i]?.azimuthDegrees ?? 0, areaM2: r.areaM2, groundAreaM2: r.groundAreaM2, sw: { lat: r.sw.lat, lng: r.sw.lng }, ne: { lat: r.ne.lat, lng: r.ne.lng }, ...(r.base ? { base: { ...r.base, sw: { lat: r.base.sw.lat, lng: r.base.sw.lng }, ne: { lat: r.base.ne.lat, lng: r.base.ne.lng } } } : {}) }));
    const { data: saved, error } = await supabaseAdmin.from("roof_measurements").insert({
      company_id: data.companyId, lead_rec_id: src.lead_rec_id ?? (data.leadRecId || null), address: src.address, created_by: context.userId,
      status: "done", solar: src.solar, lat: src.lat, lng: src.lng, sqft: t.sqft, squares: squares(t.sqft), squares_waste: squaresWithWaste(t.sqft, DEFAULT_WASTE), waste_pct: DEFAULT_WASTE,
      pitch_degrees: t.pitchDegrees, facets: segments.length, flat_pct: t.flatPct, segments, ground_sqft: t.groundSqft,
      imagery_quality: src.imagery_quality, formatted_address: src.formatted_address, imagery_date: src.imagery_date,
      provider: "Hand-adjusted from Google Solar API scan",
      source_report_id: src.id,
      source_raw: src.source_raw, source_building_id: src.source_building_id, source_building_name: src.source_building_name, source_building_center: src.source_building_center,
      building_match_status: src.building_match_status, building_match_confirmed_by: src.building_match_confirmed_by, building_match_confirmed_at: src.building_match_confirmed_at,
      visual_source: src.visual_source,
      message: `Boxes adjusted by hand from report ${String(src.id).slice(0, 8).toUpperCase()}. Approximate rectangles, not measured facet edges. Verify on site before ordering.`, 
    }).select("*").single();
    if (error) throw new Error(error.message);
    return saved;
  });

/** Saves a map-traced correction (facet polygons drawn over satellite imagery). Areas are recomputed server-side from lat/lng geometry; client-sent areas are ignored. No Google call, so it doesn't count against the daily limit. */
export const saveTracedRoof = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; leadRecId?: string; sourceId: string; facets: TraceFacet[]; edgeKinds?: Record<string, TraceEdgeKindInput>; diagnostics?: boolean }) => {
    if (!/^[0-9a-f-]{36}$/i.test(d.companyId)) throw new Error("Invalid company");
    if (!/^[0-9a-f-]{36}$/i.test(d.sourceId)) throw new Error("Invalid source report");
    const input = Array.isArray(d.facets) ? d.facets : [];
    if (input.length > 60) throw new Error("Keep between 1 and 60 roof facets; nothing was truncated");
    if (input.some((f) => Array.isArray(f?.path) && f.path.length > 40)) throw new Error("Each facet needs 3 to 40 corners; nothing was truncated");
    const facets = input.map((f) => ({
      path: (Array.isArray(f?.path) ? f.path : []).map((p) => ({ lat: Number(p?.lat), lng: Number(p?.lng) })),
      pitchDegrees: Number(f?.pitchDegrees),
      source: f?.source,
      structure: String(f?.structure ?? "Main house").trim().slice(0, 60),
      included: f?.included !== false,
      ...(f?.uphillAzimuthDegrees !== undefined ? { uphillAzimuthDegrees: Number(f.uphillAzimuthDegrees) } : {}),
    })) as TraceFacet[];
    const err = traceFacetError(facets) ?? traceEdgeInputError(facets, d.edgeKinds ?? {});
    if (err) throw new Error(err);
    return { companyId: d.companyId, leadRecId: String(d.leadRecId ?? "").slice(0, 80), sourceId: d.sourceId, facets, edgeKinds: d.edgeKinds ?? {}, diagnostics: d.diagnostics === true };
  })
  .handler(async ({ data, context }) => {
    if (data.diagnostics) await requirePlatformSuperAdmin(context);
    const { data: ok } = await context.supabase.rpc("has_perm", { _company: data.companyId, _area: "leads", _action: "edit" });
    if (!ok) throw new Error("You don't have permission to adjust measurements");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: src } = await supabaseAdmin.from("roof_measurements").select("*").eq("id", data.sourceId).eq("company_id", data.companyId).single();
    if (!src || src.status !== "done") throw new Error("Original measurement workspace not found");
    if (src.lead_rec_id && data.leadRecId && src.lead_rec_id !== data.leadRecId) throw new Error("The correction must stay on the original report's lead");
    const { data: imageryWorkspace } = await supabaseAdmin.from("roof_imagery_workspaces").select("*").eq("company_id", data.companyId).eq("source_measurement_id", data.sourceId).maybeSingle();
    let selection: ImagerySelection = { provider: "google_maps", coverageReview: "not_reviewed", calibration: null };
    if (imageryWorkspace) selection = {
      provider: imageryWorkspace.selected_provider as ImagerySelection["provider"],
      referenceId: imageryWorkspace.selected_reference_id ?? undefined,
      coverageReview: imageryWorkspace.coverage_review as ImagerySelection["coverageReview"],
      calibration: imageryWorkspace.calibration as unknown as ImagerySelection["calibration"],
    };
    else if (src.visual_source && !Array.isArray(src.visual_source)) {
      const savedVisual = src.visual_source as unknown as VisualSourceSnapshot;
      if (savedVisual.provider === "google_maps" || savedVisual.provider === "upload") selection = {
        provider: savedVisual.provider, referenceId: savedVisual.referenceId,
        coverageReview: savedVisual.coverageReview, calibration: savedVisual.calibration ?? null,
      };
    }
    const rights = imageryRightsFromFlags(process.env);
    const sourceError = imageryTraceError(selection, data.facets, rights.googleTracing);
    if (sourceError) throw new Error(sourceError);
    let reference: ImageryReferenceMetadata | undefined;
    if (selection.provider === "upload") {
      const { data: row } = await supabaseAdmin.from("roof_imagery_references").select("*").eq("id", selection.referenceId!).eq("company_id", data.companyId).eq("source_measurement_id", data.sourceId).maybeSingle();
      if (!row || row.permission_confirmed !== true) throw new Error("The selected uploaded reference is unavailable or lacks its permission attestation");
      if (!selection.calibration || selection.calibration.pixelWidth !== row.pixel_width || selection.calibration.pixelHeight !== row.pixel_height) throw new Error("Calibration dimensions must match the uploaded image");
      reference = { id: row.id, captureDate: row.capture_date, scaleDescription: row.scale_description, projection: row.projection, attribution: row.attribution, pixelWidth: row.pixel_width, pixelHeight: row.pixel_height };
    }
    const visualSource = visualSourceSnapshot(selection, reference);
    const propertyCenter = selection.provider === "upload" ? { lat: selection.calibration!.centerLat, lng: selection.calibration!.centerLng } : { lat: src.lat, lng: src.lng };
    if (typeof propertyCenter.lat !== "number" || typeof propertyCenter.lng !== "number") throw new Error("A verified source or uploaded calibration center is required");
    for (const f of data.facets) {
      for (const p of f.path) {
        if (Math.abs(p.lat - propertyCenter.lat) > 0.02 || Math.abs(p.lng - propertyCenter.lng) > 0.02) throw new Error("Facets must stay on the measured property");
      }
    }
    const t = traceTotals(data.facets);
    const edges = classifyTracedEdges(data.facets, data.edgeKinds);
    const edgeTotals = tracedEdgeTotals(edges);
    const segmentRows = t.rows.map((r) => ({
      pitchDegrees: r.pitchDegrees, azimuthDegrees: 0, areaM2: r.areaM2, groundAreaM2: r.groundAreaM2,
      sw: { lat: r.sw.lat, lng: r.sw.lng }, ne: { lat: r.ne.lat, lng: r.ne.lng },
      path: r.path.map((p) => ({ lat: p.lat, lng: p.lng })), source: r.source,
      structure: r.structure ?? "Main house", included: r.included !== false,
      ...(r.uphillAzimuthDegrees !== undefined ? { uphillAzimuthDegrees: r.uphillAzimuthDegrees } : {}),
    }));
    const { data: saved, error } = await supabaseAdmin.from("roof_measurements").insert({
      company_id: data.companyId, lead_rec_id: src.lead_rec_id ?? (data.leadRecId || null), address: src.address, created_by: context.userId,
      status: "done", solar: selection.provider === "upload" ? null : src.solar, lat: propertyCenter.lat, lng: propertyCenter.lng, sqft: t.sqft, squares: squares(t.sqft), squares_waste: squaresWithWaste(t.sqft, DEFAULT_WASTE), waste_pct: DEFAULT_WASTE,
      pitch_degrees: t.pitchDegrees, facets: segmentRows.filter((r) => r.source === "hand-traced" && r.included).length, flat_pct: t.flatPct, segments: segmentRows as unknown as Json, ground_sqft: t.groundSqft,
      imagery_quality: selection.provider === "upload" ? null : src.imagery_quality, formatted_address: selection.provider === "upload" ? null : src.formatted_address, imagery_date: selection.provider === "upload" ? null : src.imagery_date,
      provider: selection.provider === "upload" ? "User-calibrated licensed ortho" : src.provider,
      visual_source: visualSource as unknown as Json,
      source_report_id: src.id,
      source_raw: selection.provider === "upload" ? null : src.source_raw, source_building_id: selection.provider === "upload" ? null : src.source_building_id, source_building_name: selection.provider === "upload" ? null : src.source_building_name, source_building_center: selection.provider === "upload" ? null : src.source_building_center,
      building_match_status: selection.provider === "upload" ? "unverified" : src.building_match_status, building_match_confirmed_by: selection.provider === "upload" ? null : src.building_match_confirmed_by, building_match_confirmed_at: selection.provider === "upload" ? null : src.building_match_confirmed_at,
      trace_edges: edges as unknown as Json, trace_edge_totals: edgeTotals as unknown as Json,
      trace_metadata: {
        tracingImageryDate: visualSource.captureDate,
        tracingImageryStatus: visualSource.provider === "google_maps" ? "provider_date_unknown" : visualSource.calibrationStatus,
        tracingImageryNote: `${visualSource.providerLabel} was the visual tracing source. ${visualSource.provider === "google_maps" ? "Interactive tile capture date is unknown; the Solar imagery date belongs only to the numerical scan." : "Uploaded capture metadata and calibration are user-supplied."} Source switching alone is not remeasurement or an accuracy claim.`, 
        uphillAzimuthSemantics: "Degrees clockwise from north; 0 north, 90 east.",
        edgeReview: edgeTotals.complete ? "classified_geometry" : "needs_review",
      },
      message: `Manual structure trace from report ${String(src.id).slice(0, 8).toUpperCase()} over ${visualSource.providerLabel}. Original report retained unchanged. ${selection.provider === "upload" ? "This independent ortho report imports no Google imagery, Solar response, building resource, panels, or guides." : "Numerical source retained."} Included hand-traced facets only; property boundaries and roof coverage require on-site verification. ${edgeTotals.complete ? "Edge lengths are classified traced geometry, not manufacturer-verified dimensions." : "Edge review is incomplete; unclassified or inconsistent edges have no reported length."}`, 
    }).select("*").single();
    if (error) throw new Error(error.message);
    return saved;
  });

/** Records a person's review of Google's closest-building match without changing source geometry. */
export const setRoofBuildingMatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; measurementId: string; status: "unverified" | "confirmed" | "rejected"; diagnostics?: boolean }) => {
    if (!/^[0-9a-f-]{36}$/i.test(d.companyId) || !/^[0-9a-f-]{36}$/i.test(d.measurementId)) throw new Error("Invalid measurement");
    if (!["unverified", "confirmed", "rejected"].includes(d.status)) throw new Error("Invalid building-match status");
    return { companyId: d.companyId, measurementId: d.measurementId, status: d.status, diagnostics: d.diagnostics === true };
  })
  .handler(async ({ data, context }) => {
    if (data.diagnostics) await requirePlatformSuperAdmin(context);
    const { data: ok } = await context.supabase.rpc("has_perm", { _company: data.companyId, _area: "leads", _action: "edit" });
    if (!ok) throw new Error("You don't have permission to review this building");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const confirmed = data.status === "confirmed";
    const { data: saved, error } = await supabaseAdmin.from("roof_measurements")
      .update({
        building_match_status: data.status,
        building_match_confirmed_by: confirmed ? context.userId : null,
        building_match_confirmed_at: confirmed ? new Date().toISOString() : null,
      })
      .eq("id", data.measurementId).eq("company_id", data.companyId).select("*").single();
    if (error) throw new Error(error.message);
    if (!saved) throw new Error("Measurement not found");
    return saved;
  });


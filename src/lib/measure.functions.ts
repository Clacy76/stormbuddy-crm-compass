import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { avgPitchDegrees, flatPercent, squares, squaresWithWaste, sqftFromM2, DEFAULT_WASTE, type Segment } from "@/lib/roof-math";

export const DAILY_MEASURE_LIMIT = 200;
export const IMG_ZOOM = 20, IMG_W = 640, IMG_H = 400;
const GW = "https://connector-gateway.lovable.dev/google_maps";

/** Measures one roof from Google's roof data and saves it to the company. Signed-in, leads-edit only, 200/company/day. */
export const measureRoof = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; leadRecId: string; address: string }) => {
    if (!/^[0-9a-f-]{36}$/i.test(d.companyId)) throw new Error("Invalid company");
    const address = String(d.address ?? "").trim();
    if (address.length < 5 || address.length > 200) throw new Error("Enter a full street address");
    return { companyId: d.companyId, leadRecId: String(d.leadRecId ?? "").slice(0, 80), address };
  })
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("has_perm", { _company: data.companyId, _area: "leads", _action: "edit" });
    if (!ok) throw new Error("You don't have permission to order measurements");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Double-click guard: reuse a measurement of the same lead from the last 2 minutes.
    const since2 = new Date(Date.now() - 120_000).toISOString();
    const { data: recent } = await supabaseAdmin.from("roof_measurements").select("*").eq("company_id", data.companyId).eq("lead_rec_id", data.leadRecId).gte("created_at", since2).limit(1);
    if (recent?.[0]) return recent[0];

    const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
    const { count } = await supabaseAdmin.from("roof_measurements").select("id", { count: "exact", head: true }).eq("company_id", data.companyId).gte("created_at", dayAgo);
    if ((count ?? 0) >= DAILY_MEASURE_LIMIT) throw new Error(`Daily limit of ${DAILY_MEASURE_LIMIT} measurements reached. Try again tomorrow.`);

    const lk = process.env["LOVABLE_API_KEY"], gk = process.env["GOOGLE_MAPS_API_KEY"];
    if (!lk || !gk) throw new Error("Measurements aren't connected yet");
    const headers = { Authorization: `Bearer ${lk}`, "X-Connection-Api-Key": gk };

    const save = async (row: Record<string, unknown>) => {
      const { data: saved, error } = await supabaseAdmin.from("roof_measurements").insert({ company_id: data.companyId, lead_rec_id: data.leadRecId, address: data.address, created_by: context.userId, ...row }).select("*").single();
      if (error) throw new Error(error.message);
      return saved;
    };

    const g = await fetch(`${GW}/maps/api/geocode/json?address=${encodeURIComponent(data.address)}`, { headers });
    if (!g.ok) throw new Error(`Address lookup failed [${g.status}]: ${(await g.text()).slice(0, 200)}`);
    const gj = await g.json() as { results?: { formatted_address?: string; geometry: { location: { lat: number; lng: number } } }[] };
    const formatted = gj.results?.[0]?.formatted_address ?? null;
    const loc = gj.results?.[0]?.geometry.location;
    if (!loc) return save({ status: "not_found", message: "Google couldn't find that address." });

    const s = await fetch(`${GW}/solar/v1/buildingInsights:findClosest?location.latitude=${loc.lat}&location.longitude=${loc.lng}&requiredQuality=LOW&fields=imageryDate,imageryQuality,solarPotential.wholeRoofStats(areaMeters2,groundAreaMeters2),solarPotential.roofSegmentStats(pitchDegrees,azimuthDegrees,stats.areaMeters2,stats.groundAreaMeters2,boundingBox)`, { headers });
    if (s.status === 404) return save({ status: "no_data", lat: loc.lat, lng: loc.lng, message: "Google has no roof data for this home yet (common for new builds and rural homes)." });
    if (!s.ok) throw new Error(`Roof data request failed [${s.status}]: ${(await s.text()).slice(0, 200)}`);
    type LL = { latitude?: number; longitude?: number };
    const sj = await s.json() as { imageryDate?: { year: number; month: number; day: number }; imageryQuality?: string; solarPotential?: { wholeRoofStats?: { areaMeters2?: number; groundAreaMeters2?: number }; roofSegmentStats?: { pitchDegrees?: number; azimuthDegrees?: number; stats?: { areaMeters2?: number; groundAreaMeters2?: number }; boundingBox?: { sw?: LL; ne?: LL } }[] } };
    const raw = sj.solarPotential?.roofSegmentStats ?? [];
    const planes = raw.slice(0, 60).map((x) => ({ pitchDegrees: x.pitchDegrees ?? 0, azimuthDegrees: x.azimuthDegrees ?? 0, areaM2: x.stats?.areaMeters2 ?? 0, groundAreaM2: x.stats?.groundAreaMeters2 ?? 0, sw: { lat: x.boundingBox?.sw?.latitude ?? 0, lng: x.boundingBox?.sw?.longitude ?? 0 }, ne: { lat: x.boundingBox?.ne?.latitude ?? 0, lng: x.boundingBox?.ne?.longitude ?? 0 } }));
    const area = sj.solarPotential?.wholeRoofStats?.areaMeters2;
    if (!area) return save({ status: "no_data", lat: loc.lat, lng: loc.lng, message: "Google returned no roof area for this home." });
    const segs: Segment[] = raw.map((x) => ({ pitchDegrees: x.pitchDegrees ?? 0, areaM2: x.stats?.areaMeters2 ?? 0 }));
    const ground = sj.solarPotential?.wholeRoofStats?.groundAreaMeters2;
    const sqft = sqftFromM2(area);
    const d = sj.imageryDate;
    return save({
      status: "done", lat: loc.lat, lng: loc.lng, sqft, squares: squares(sqft), squares_waste: squaresWithWaste(sqft, DEFAULT_WASTE), waste_pct: DEFAULT_WASTE,
      pitch_degrees: avgPitchDegrees(segs), facets: segs.length, flat_pct: flatPercent(segs),
      segments: planes, ground_sqft: ground ? sqftFromM2(ground) : null, imagery_quality: sj.imageryQuality ?? null, formatted_address: formatted,
      imagery_date: d ? `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}` : null,
    });
  });

/** Satellite photo of a saved measurement's location (same record's coordinates). */
export const measurementImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => { if (!/^[0-9a-f-]{36}$/i.test(d.id)) throw new Error("Invalid measurement"); return d; })
  .handler(async ({ data, context }): Promise<{ image: string | null; error?: string }> => {
    const { data: m } = await context.supabase.from("roof_measurements").select("lat,lng").eq("id", data.id).maybeSingle();
    if (!m?.lat || !m?.lng) return { image: null, error: "No location saved for this measurement" };
    const lk = process.env["LOVABLE_API_KEY"], gk = process.env["GOOGLE_MAPS_API_KEY"];
    if (!lk || !gk) return { image: null, error: "Maps not connected" };
    const loc = `${m.lat},${m.lng}`;
    const r = await fetch(`${GW}/maps/api/staticmap?center=${loc}&zoom=${IMG_ZOOM}&size=${IMG_W}x${IMG_H}&scale=2&maptype=satellite`, { headers: { Authorization: `Bearer ${lk}`, "X-Connection-Api-Key": gk } });
    if (!r.ok) { const t = await r.text(); console.error("Static map", r.status, t); return { image: null, error: `Property image unavailable [${r.status}]` }; }
    const buf = new Uint8Array(await r.arrayBuffer());
    let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return { image: `data:${r.headers.get("content-type") ?? "image/png"};base64,${btoa(bin)}` };
  });

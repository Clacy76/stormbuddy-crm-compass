import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { computeExterior, type ExteriorKind } from "@/lib/exterior-math";
import type { Json } from "@/integrations/supabase/types";

const KINDS: ExteriorKind[] = ["siding", "wall", "roof_lines", "solar"];
const ID = /^[0-9a-f-]{36}$/i;

/** Saves one siding / wall / roof-line / solar measurement for a lead. Results are recomputed here from the inputs, never trusted from the browser. */
export const saveExteriorMeasurement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string; leadRecId: string; roofMeasurementId?: string | null; structure: string; kind: ExteriorKind; source: string; inputs: Record<string, unknown> }) => {
    if (!ID.test(d.companyId)) throw new Error("Invalid company");
    const leadRecId = String(d.leadRecId ?? "").slice(0, 80);
    if (!leadRecId) throw new Error("Open a lead to save measurements");
    if (!KINDS.includes(d.kind)) throw new Error("Unknown measurement type");
    if (d.roofMeasurementId && !ID.test(d.roofMeasurementId)) throw new Error("Invalid roof report");
    const structure = String(d.structure ?? "").trim().slice(0, 60) || "Main house";
    const source = String(d.source ?? "").trim().slice(0, 160) || "Entered by user";
    return { companyId: d.companyId, leadRecId, roofMeasurementId: d.roofMeasurementId || null, structure, kind: d.kind, source, inputs: (d.inputs ?? {}) as Record<string, unknown> };
  })
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("has_perm", { _company: data.companyId, _area: "leads", _action: "edit" });
    if (!ok) throw new Error("You don't have permission to save measurements");
    const { data: live } = await context.supabase.rpc("account_operational", { _company: data.companyId });
    if (!live) throw new Error("This account is suspended");
    let kwh: number[] | null = null;
    if (data.roofMeasurementId) {
      // Read the roof report as the user (RLS) so it must belong to this company.
      const { data: rm } = await context.supabase.from("roof_measurements").select("id,solar").eq("id", data.roofMeasurementId).eq("company_id", data.companyId).maybeSingle();
      if (!rm) throw new Error("Roof report not found");
      const s = rm.solar as { kwh?: number[] } | null;
      kwh = Array.isArray(s?.kwh) ? s.kwh.filter((x) => Number.isFinite(x)) : null;
    }
    if (data.kind === "solar" && !kwh?.length) throw new Error("This roof report has no Google solar panel data. Re-measure the roof to fetch it.");
    const { inputs, results } = computeExterior(data.kind, data.inputs, kwh);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.from("exterior_measurements").insert({
      company_id: data.companyId, lead_rec_id: data.leadRecId, roof_measurement_id: data.roofMeasurementId, structure: data.structure,
      kind: data.kind, source: data.source, inputs: inputs as unknown as NonNullable<Json>, results: results as unknown as NonNullable<Json>, created_by: context.userId,
    }).select("*").single();
    if (error) throw new Error(error.message);
    return row;
  });

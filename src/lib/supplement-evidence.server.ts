import { findLeadByAddress } from "@/lib/field-intake";
import { buildSupplementEvidence, type EvidenceInput, type SupplementEvidence } from "@/lib/supplement-evidence";

type Db = { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
type Rec = { rec_id: string; kind: string; data: Record<string, unknown> | null };

/**
 * Reads, as the signed-in user (row-level access applies), the saved evidence for one supplement's own job/lead only.
 * Photo and file contents are never opened here: only names, folders and counts.
 */
export async function loadSupplementEvidence(supabase: Db, sup: { company_id: string; job_rec_id?: string | null; address?: string | null; carrier_estimate_text?: string | null; notes?: string | null }): Promise<SupplementEvidence> {
  const base: EvidenceInput = { sup, lead: null, measurements: [], fieldUploads: [], photos: [] };
  if (!sup.job_rec_id) return buildSupplementEvidence(base);
  const { data: recs } = await supabase.from("crm_records").select("rec_id,kind,data").eq("company_id", sup.company_id).eq("rec_id", sup.job_rec_id).in("kind", ["jobs", "leads"]);
  const rows = (recs ?? []) as Rec[];
  let leadRec = rows.find((r) => r.kind === "leads");
  let linkNote: string | undefined;
  const job = rows.find((r) => r.kind === "jobs");
  if (!leadRec && job) {
    const address = String(job.data?.["address"] ?? sup.address ?? "");
    const first = (address.split(",")[0] ?? "").trim().replace(/[%_\\,()]/g, " ").trim();
    if (first) {
      const { data: near } = await supabase.from("crm_records").select("rec_id,kind,data").eq("company_id", sup.company_id).eq("kind", "leads").ilike("data->>address", `${first.replace(/\s+/g, "%")}%`).limit(20);
      const cands = ((near ?? []) as Rec[]).map((r) => ({ id: r.rec_id, address: String(r.data?.["address"] ?? ""), rec: r }));
      const hit = findLeadByAddress(cands, address);
      const all = hit ? cands.filter((c) => findLeadByAddress([c], address)) : [];
      if (all.length === 1) { leadRec = all[0]!.rec; linkNote = "Evidence comes only from the one lead at this job's street address."; }
      else if (all.length > 1) linkNote = "More than one lead shares this job's street address, so no saved lead evidence is used. Add the evidence in the editor.";
    }
  }
  if (!leadRec) return buildSupplementEvidence({ ...base, ...(linkNote ? { linkNote } : {}) });
  const id = leadRec.rec_id; const d = leadRec.data ?? {};
  const [m, u, p] = await Promise.all([
    supabase.from("roof_measurements").select("id,provider,created_at,status,building_match_status,sqft,squares,squares_waste,waste_pct,pitch_degrees,facets,trace_edge_totals").eq("company_id", sup.company_id).eq("lead_rec_id", id).order("created_at", { ascending: false }).limit(3),
    supabase.from("field_uploads").select("id,source,created_at,measurements,photos,report_url").eq("company_id", sup.company_id).eq("lead_rec_id", id).order("created_at", { ascending: false }).limit(3),
    supabase.from("lead_photos").select("id,name,folder").eq("company_id", sup.company_id).eq("lead_rec_id", id).limit(60),
  ]);
  return buildSupplementEvidence({
    sup, lead: { id, name: String(d["name"] ?? ""), city: typeof d["city"] === "string" ? d["city"] : undefined, state: typeof d["state"] === "string" ? d["state"] : undefined },
    ...(linkNote ? { linkNote } : {}),
    measurements: (m.data ?? []) as EvidenceInput["measurements"], fieldUploads: (u.data ?? []) as EvidenceInput["fieldUploads"], photos: (p.data ?? []) as EvidenceInput["photos"],
  });
}

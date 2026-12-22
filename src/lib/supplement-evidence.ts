/**
 * Stormy Supplements (powered by Macy specialist analysis): pure rules for picking the exact job/lead and
 * supplement a request is about, and for listing the SAVED evidence that may go into an analysis.
 * Nothing here reads files or photo contents; photos are references only until a person adds them in the editor.
 */
import { normalizeAddress } from "@/lib/field-intake";

const street = (a: string | null | undefined) => normalizeAddress(String(a ?? "").split(",")[0] ?? "");
const lc = (s: unknown) => String(s ?? "").toLowerCase().trim();

export interface SupJob { id: string; customer: string; address: string }
export interface SupLead { id: string; name: string; address: string; city?: string | undefined; state?: string | undefined }
export interface SupTarget { primaryId: string; kind: "job" | "lead"; customer: string; address: string; recIds: string[] }
export interface SupRow { id: string; orderNo: string; customer: string; address: string; status: string; jobRecId: string | null; items: number; paid: boolean }

/** Jobs and leads this user can already see that match the words; a job and the lead at the same street are one target. */
export function supplementTargets(query: string, jobs: SupJob[], leads: SupLead[]): SupTarget[] {
  const q = lc(query);
  if (!q) return [];
  const exactJob = jobs.filter((j) => lc(j.id) === q); const exactLead = leads.filter((l) => lc(l.id) === q);
  const hitJobs = exactJob.length || exactLead.length ? exactJob : jobs.filter((j) => lc(`${j.id} ${j.customer} ${j.address}`).includes(q));
  const hitLeads = exactJob.length || exactLead.length ? exactLead : leads.filter((l) => lc(`${l.id} ${l.name} ${l.address}`).includes(q));
  const targets: SupTarget[] = hitJobs.map((j) => ({ primaryId: j.id, kind: "job", customer: j.customer, address: j.address, recIds: [j.id] }));
  for (const l of hitLeads) {
    const st = street(l.address);
    const same = st ? targets.find((t) => t.kind === "job" && street(t.address) === st) : undefined;
    if (same) { if (!same.recIds.includes(l.id)) same.recIds.push(l.id); continue; }
    targets.push({ primaryId: l.id, kind: "lead", customer: l.name, address: l.address, recIds: [l.id] });
  }
  // A supplement may have been started from either record at the same street, so look both up.
  for (const t of targets) {
    const st = street(t.address); if (!st) continue;
    for (const r of [...jobs, ...leads]) if (street(r.address) === st && !t.recIds.includes(r.id)) t.recIds.push(r.id);
  }
  return targets;
}

export type SupResolution =
  | { kind: "none" }
  | { kind: "ambiguous"; targets: SupTarget[]; supplements: SupRow[] }
  | { kind: "existing"; supplement: SupRow; target: SupTarget | null; canAnalyze: boolean; why: string }
  | { kind: "new"; target: SupTarget };

/** One exact match or nothing: never guesses between two jobs or two open supplements, and never starts a draft itself. */
export function resolveSupplementRequest(targets: SupTarget[], supplements: SupRow[]): SupResolution {
  const open = supplements.filter((s) => s.status !== "Closed");
  if (targets.length > 1) return { kind: "ambiguous", targets, supplements: [] };
  const target = targets[0] ?? null;
  const mine = target ? open.filter((s) => s.jobRecId != null && target.recIds.includes(s.jobRecId)) : open;
  if (mine.length > 1) return { kind: "ambiguous", targets: target ? [target] : [], supplements: mine };
  const sup = mine[0];
  if (sup) {
    const canAnalyze = sup.status === "Draft";
    return { kind: "existing", supplement: sup, target, canAnalyze,
      why: canAnalyze ? "Draft: analysis can start after the person confirms." : `Already at "${sup.status}". It is reopened for review; a re-run is started by a person in the editor so reviewed lines are not overwritten.` };
  }
  return target ? { kind: "new", target } : { kind: "none" };
}

export type EvidenceKind = "carrier_estimate" | "notes" | "location" | "measurement" | "field_upload" | "photo";
export interface EvidenceItem {
  id: string; kind: EvidenceKind; label: string;
  /** Where the saved record came from, shown to the person and written into the text sent for analysis. */
  source: string; limitation: string;
  /** True when the current engine can read this as text. Photos and files are never sent from saved references. */
  sendable: boolean;
  text?: string;
}
export interface SupplementEvidence {
  linkedLead: { id: string; name: string } | null; linkNote: string;
  items: EvidenceItem[]; missing: string[]; location: { city: string; state: string };
}

export interface EvidenceInput {
  sup: { carrier_estimate_text?: string | null; notes?: string | null; job_rec_id?: string | null };
  lead: { id: string; name: string; city?: string | undefined; state?: string | undefined } | null;
  linkNote?: string;
  measurements: { id: string; provider: string; created_at: string; status: string; building_match_status?: string | null; sqft: number | null; squares: number | null; squares_waste: number | null; waste_pct: number | null; pitch_degrees: number | null; facets: number | null; trace_edge_totals?: unknown }[];
  fieldUploads: { id: string; source: string; created_at: string; measurements: unknown; photos?: string[] | null; report_url?: string | null }[];
  photos: { id: string; name: string; folder: string }[];
}

const num = (n: number | null | undefined, d = 2) => n == null || !Number.isFinite(n) ? null : Number(n.toFixed(d)).toLocaleString("en-US");
const day = (iso: string) => String(iso).slice(0, 10);

function measurementText(m: EvidenceInput["measurements"][number]): string {
  const parts = [
    num(m.sqft, 0) && `${num(m.sqft, 0)} sq ft roof surface`, num(m.squares) && `${num(m.squares)} squares`,
    num(m.squares_waste) && `${num(m.squares_waste)} squares with ${num(m.waste_pct, 0) ?? "?"}% waste`,
    num(m.pitch_degrees, 1) && `average pitch ${num(m.pitch_degrees, 1)} degrees`, num(m.facets, 0) && `${num(m.facets, 0)} facets`,
  ].filter(Boolean);
  const edges = m.trace_edge_totals && typeof m.trace_edge_totals === "object" && !Array.isArray(m.trace_edge_totals)
    ? Object.entries(m.trace_edge_totals as Record<string, unknown>).filter(([, v]) => typeof v === "number" && Number.isFinite(v) && v > 0).map(([k, v]) => `${k} ${num(v as number, 1)} ft`) : [];
  return `${parts.join(", ")}${edges.length ? `. Traced edges: ${edges.join(", ")}` : ""}.`;
}

/** Lists what is saved for the supplement's own job/lead, what is missing, and what each item can and cannot prove. */
export function buildSupplementEvidence(input: EvidenceInput): SupplementEvidence {
  const items: EvidenceItem[] = []; const missing: string[] = [];
  const carrier = String(input.sup.carrier_estimate_text ?? "").trim();
  if (carrier) items.push({ id: "carrier_estimate", kind: "carrier_estimate", label: "Carrier estimate text", source: "Pasted on this supplement by your team", limitation: "Read as pasted text; not checked against the carrier's original document.", sendable: true });
  else missing.push("Carrier estimate or loss report text (paste it in the editor).");
  if (String(input.sup.notes ?? "").trim()) items.push({ id: "notes", kind: "notes", label: "Notes for the analysis", source: "Typed on this supplement by your team", limitation: "Your team's notes, not evidence.", sendable: true });

  const usable = input.measurements.filter((m) => m.squares != null || m.sqft != null);
  for (const m of usable.slice(0, 2)) {
    const src = `Storm Buddy saved roof measurement (${m.provider || "provider not recorded"}, saved ${day(m.created_at)}${m.building_match_status ? `, building match: ${m.building_match_status}` : ""})`;
    items.push({ id: `measurement:${m.id}`, kind: "measurement", label: `Roof measurement saved ${day(m.created_at)}`, source: src,
      limitation: "An estimate from imagery, not a field measurement. Confirm quantities before approving any line.", sendable: true, text: `${src}: ${measurementText(m)} Estimate from imagery; quantities must be confirmed by the roofer.` });
  }
  for (const u of input.fieldUploads.slice(0, 2)) {
    const json = u.measurements && typeof u.measurements === "object" && Object.keys(u.measurements as object).length ? JSON.stringify(u.measurements).slice(0, 1200) : "";
    const src = `${u.source || "Field app"} upload saved ${day(u.created_at)}`;
    if (json) items.push({ id: `field:${u.id}`, kind: "field_upload", label: `Field measurements uploaded ${day(u.created_at)}`, source: src, limitation: "As recorded in the field app; not re-checked.", sendable: true, text: `${src} (as recorded in the field app): ${json}` });
    const n = u.photos?.length ?? 0;
    if (n) items.push({ id: `fieldphotos:${u.id}`, kind: "photo", label: `${n} field ${n === 1 ? "photo" : "photos"} uploaded ${day(u.created_at)}`, source: src, limitation: "Reference only. The contents were not examined. Add the photos in the editor to include them.", sendable: false });
  }
  if (!items.some((i) => i.kind === "measurement" || i.kind === "field_upload")) missing.push(input.lead ? "Roof measurements: none saved on the linked lead. Type them in the editor or run a measurement on the lead." : "Roof measurements: type them in the editor.");

  if (input.photos.length) {
    const folders = [...new Set(input.photos.map((p) => p.folder).filter(Boolean))].slice(0, 6);
    items.push({ id: "leadphotos", kind: "photo", label: `${input.photos.length} saved lead ${input.photos.length === 1 ? "photo" : "photos"}${folders.length ? ` (${folders.join(", ")})` : ""}`, source: "Photos saved on the linked lead", limitation: "Reference only. The contents were not examined. Add the photos you want reviewed in the editor.", sendable: false });
  }
  if (!items.some((i) => i.kind === "photo")) missing.push("Photos: none saved on the linked lead. Add damage photos in the editor.");
  else missing.push("Photos are not sent from saved references. Add the ones you want reviewed in the editor (up to 12).");

  const location = { city: String(input.lead?.city ?? "").trim().slice(0, 100), state: String(input.lead?.state ?? "").trim().slice(0, 50) };
  if (location.city || location.state) items.push({ id: "location", kind: "location", label: `Property location: ${[location.city, location.state].filter(Boolean).join(", ")}`, source: "City and state saved on the linked lead", limitation: "Used only to name the likely code jurisdiction; every code note still needs local verification.", sendable: true });
  return {
    linkedLead: input.lead ? { id: input.lead.id, name: input.lead.name } : null,
    linkNote: input.linkNote ?? (input.lead ? "Evidence comes only from the lead linked to this supplement's job." : input.sup.job_rec_id ? "No single lead matches this supplement's job, so no saved lead evidence is used." : "This supplement is not linked to a job or lead, so no saved lead evidence is used."),
    items, missing, location,
  };
}

/** Text the analysis may receive for the measurements the person chose; empty when nothing was chosen. Capped to the editor's limit. */
export function selectedMeasurementText(ev: SupplementEvidence, ids: string[] | "all"): string {
  return ev.items.filter((i) => (i.kind === "measurement" || i.kind === "field_upload") && i.sendable && i.text && (ids === "all" || ids.includes(i.id))).map((i) => i.text).join("\n").slice(0, 4000);
}

export interface StormyRunInput {
  extra: { city: string; county: string; state: string; workScope: string; priceSheet: string; measurements: string };
  photos: never[]; included: string[]; notIncluded: string[]; startEvent: string;
}
/** What a Stormy-started analysis sends: only saved text the person confirmed. Photos, files and price sheets stay with the editor. */
export function stormyRunInput(ev: SupplementEvidence, opts: { includeMeasurements: boolean }): StormyRunInput {
  const measurements = opts.includeMeasurements ? selectedMeasurementText(ev, "all") : "";
  const chosen = ev.items.filter((i) => i.sendable && (i.kind === "carrier_estimate" || i.kind === "notes" || i.kind === "location" || (Boolean(measurements) && (i.kind === "measurement" || i.kind === "field_upload"))));
  const left = ev.items.filter((i) => !chosen.includes(i));
  return {
    extra: { city: ev.location.city, county: "", state: ev.location.state, workScope: "", priceSheet: "", measurements },
    photos: [], included: chosen.map((i) => `${i.label} (${i.source})`),
    notIncluded: [...left.map((i) => `${i.label}: ${i.sendable ? "not selected" : "not examined"}`), "Your price sheet (add it in the editor)"],
    startEvent: `Supplement analysis started from Stormy (saved documents${measurements ? " and saved roof measurements" : ""}, no photos)`,
  };
}

/** Confirm-card wording: says exactly what goes in and what does not, before any AI credits are used. */
export function supplementConfirmText(label: string, includeMeasurements: boolean): string {
  return `Start the supplement analysis on ${label || "this draft"}? Included: the carrier estimate and notes saved on the draft${includeMeasurements ? ", plus the roof measurements saved on its linked lead (imagery estimates, labeled with their source)" : ""}. Not included: photos, files and your price sheet. Add those in the editor if you want them reviewed. It uses AI credits and is powered by Macy specialist analysis. You approve every quantity, price and line afterwards. Nothing is paid, submitted or emailed to an adjuster.`;
}

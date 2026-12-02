import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Camera, Loader2, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { jsPDF } from "jspdf";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { useCompany } from "@/lib/company";
import { usePerms } from "@/lib/dash-role";
import { useCrm } from "@/components/app/CrmContext";
import { Panel } from "@/components/app/P2";
import { devicePhoto, isNative, requireConnection, requireSession } from "@/lib/mobile";
import {
  inspectionPhotoCount,
  inspectionPhotoPath,
  validateInspectionPhoto,
  type InspectionAttachment,
} from "@/lib/inspection-photos";
import { INSPECTION_CONDITIONS, inspectionsForLead, normalizeReport, withInspectionLead, type HealthReport } from "@/lib/inspections";

export const Route = createFileRoute("/_authenticated/dashboard/health-reports")({
  validateSearch: (s: Record<string, unknown>): { lead?: string; inspection?: string; new?: boolean } => ({
    ...(typeof s["lead"] === "string" && s["lead"] ? { lead: s["lead"] } : {}),
    ...(typeof s["inspection"] === "string" && s["inspection"] ? { inspection: s["inspection"] } : {}),
    ...(s["new"] === true || s["new"] === "true" ? { new: true } : {}),
  }),
  head: () => ({ meta: [
    { title: "Property Inspection · StormBuddy" },
    { name: "description", content: "Create customer-ready property inspections with photos, roof condition and recommended work." },
    { property: "og:title", content: "Property Inspection · StormBuddy" },
    { property: "og:description", content: "Visual property inspections linked to your leads and jobs." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: HealthReports,
});

const CONDITIONS = INSPECTION_CONDITIONS;
const DAMAGE = ["Hail impacts", "Wind-lifted shingles", "Missing shingles", "Granule loss", "Damaged flashing", "Gutter damage", "Soft spots / decking", "Leaks / interior staining"];

/** Converts selected photos to a bounded JPEG for private storage and reliable PDF rendering. */
async function preparePhoto(file: File): Promise<{ file: File; dataUrl: string }> {
  const source = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = source;
    await img.decode();
    if (!img.width || !img.height) throw new Error("This photo could not be read.");
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Photo preparation is unavailable in this browser.");
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("This photo could not be prepared.")), "image/jpeg", 0.82));
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("This photo could not be previewed."));
      reader.readAsDataURL(blob);
    });
    const base = file.name.replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-") || "inspection-photo";
    return { file: new File([blob], `${base}.jpg`, { type: "image/jpeg" }), dataUrl };
  } finally {
    URL.revokeObjectURL(source);
  }
}

async function blobDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("A stored photo could not be read."));
    reader.readAsDataURL(blob);
  });
}

export function reportPdf(r: HealthReport, company: string, mode: "save" | "print" = "save") {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const W = doc.internal.pageSize.getWidth(); let y = 50;
  const line = (label: string, text: string) => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.text(label, 50, y); y += 14;
    doc.setFont("helvetica", "normal"); const lines = doc.splitTextToSize(text || "—", W - 100) as string[];
    doc.text(lines, 50, y); y += lines.length * 13 + 8;
    if (y > 700) { doc.addPage(); y = 50; }
  };
  doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.text("Property Inspection", 50, y); y += 18;
  doc.setFontSize(10); doc.setFont("helvetica", "normal"); doc.text(company, 50, y); y += 24;
  line("Customer", r.customer); line("Property", r.address); line("Inspection date", r.date); line("Inspector", r.inspector);
  line("Overall roof condition", r.condition); line("Visible damage", r.damage.join(", ") || "None observed");
  line("Inspection notes", r.notes); line("Measurements", r.measurements); line("Recommended work", r.recommended);
  for (const p of r.photos) {
    if (y > 480) { doc.addPage(); y = 50; }
    const props = doc.getImageProperties(p); const w = 300; const h = (props.height / props.width) * w;
    doc.addImage(p, "JPEG", 50, y, w, h); y += h + 12;
  }
  if (y > 680) { doc.addPage(); y = 50; }
  doc.setFontSize(8); doc.setTextColor(110);
  doc.text(doc.splitTextToSize("This report reflects a visual inspection only. It is not a certified engineering assessment, insurance determination or guarantee of roof condition.", W - 100) as string[], 50, Math.max(y + 10, 720));
  if (mode === "print") {
    const url = URL.createObjectURL(doc.output("blob"));
    const frame = document.createElement("iframe");
    frame.style.position = "fixed"; frame.style.width = "0"; frame.style.height = "0"; frame.style.border = "0";
    frame.src = url; document.body.appendChild(frame);
    frame.onload = () => { frame.contentWindow?.focus(); frame.contentWindow?.print(); setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 60_000); };
    return;
  }
  doc.save(`property-inspection-${r.address.replace(/[^a-z0-9]+/gi, "-")}.pdf`);
}

function HealthReports() {
  const { active, userId, displayName } = useCompany();
  const { leads, loaded: leadsLoaded } = useCrm();
  const perms = usePerms();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const handledRequest = useRef("");
  const cameraInput = useRef<HTMLInputElement>(null);
  const uploadInput = useRef<HTMLInputElement>(null);
  const savedIds = useRef<Set<string>>(new Set());
  const [list, setList] = useState<HealthReport[]>([]);
  const [reportsLoaded, setReportsLoaded] = useState(false);
  const [draft, setDraft] = useState<HealthReport | null>(null);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<{ src: string; name: string; attachment?: InspectionAttachment } | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [saving, setSaving] = useState(false);
  const [pdfBusy, setPdfBusy] = useState("");

  useEffect(() => {
    const camera = cameraInput.current;
    const upload = uploadInput.current;
    const cameraCancelled = () => { toast.message("No photo selected"); };
    const uploadCancelled = () => { toast.message("No photos selected"); };
    camera?.addEventListener("cancel", cameraCancelled);
    upload?.addEventListener("cancel", uploadCancelled);
    return () => {
      camera?.removeEventListener("cancel", cameraCancelled);
      upload?.removeEventListener("cancel", uploadCancelled);
    };
  }, [draft?.id]);

  const blank = (leadId = ""): HealthReport => {
    const l = leads.find((x) => x.id === leadId);
    const report: HealthReport = { id: `HR-${Date.now()}`, leadId, customer: l?.name ?? "", address: l?.address ?? "", date: new Date().toISOString().slice(0, 10), inspector: displayName, condition: "Fair", damage: [], notes: "", measurements: "", recommended: "", photos: [], attachments: [] };
    return l ? withInspectionLead(report, l) : report;
  };

  const load = async () => {
    setReportsLoaded(false);
    const { data, error } = await supabase.from("crm_records").select("data").eq("company_id", active.companyId).eq("kind", "health_reports").order("created_at", { ascending: false });
    if (error) { setReportsLoaded(true); toast.error("Couldn't load inspections."); return; }
    const reports = (data ?? []).map((r) => normalizeReport(r.data as unknown as HealthReport));
    savedIds.current = new Set(reports.map((report) => report.id));
    setList(reports);
    setReportsLoaded(true);
  };
  useEffect(() => { void load(); }, [active.companyId]);
  const canCreate = perms("health_reports", "create") !== "none";
  const canEdit = perms("health_reports", "edit") !== "none";
  useEffect(() => {
    const requestKey = `${search.lead ?? ""}|${search.inspection ?? ""}|${search.new ? "new" : ""}`;
    if (!requestKey.replace(/[|]/g, "")) { handledRequest.current = ""; return; }
    if (!reportsLoaded || !leadsLoaded || handledRequest.current === requestKey) return;
    handledRequest.current = requestKey;
    if (search.inspection) {
      const report = list.find((item) => item.id === search.inspection && (!search.lead || item.leadId === search.lead));
      if (report) setDraft(normalizeReport(report));
      else toast.error("That inspection was not found for this authorized lead.");
      return;
    }
    if (search.new) {
      if (search.lead && !leads.some((lead) => lead.id === search.lead)) toast.error("That lead is not available in your company access. Choose an authorized lead instead.");
      else setDraft(blank(search.lead));
    }
  }, [reportsLoaded, leadsLoaded, list, leads, search.lead, search.inspection, search.new]);

  const persistDraft = async (report: HealthReport): Promise<HealthReport> => {
    const lead = leads.find((item) => item.id === report.leadId);
    if (!lead) throw new Error("Choose an authorized lead before saving or adding photos.");
    const normalized = normalizeReport(withInspectionLead(report, lead));
    const exists = savedIds.current.has(normalized.id);
    const q = exists
      ? supabase.from("crm_records").update({ data: normalized as unknown as NonNullable<Json>, updated_at: new Date().toISOString() }).eq("company_id", active.companyId).eq("kind", "health_reports").eq("rec_id", normalized.id).select("rec_id")
      : supabase.from("crm_records").insert({ company_id: active.companyId, kind: "health_reports", rec_id: normalized.id, data: normalized as unknown as NonNullable<Json>, owner_id: userId }).select("rec_id");
    const { error, data } = await q;
    if (error || !data?.length) throw new Error("Couldn't save this inspection — your role may not allow it.");
    savedIds.current.add(normalized.id);
    setList((current) => exists ? current.map((r) => r.id === normalized.id ? normalized : r) : [normalized, ...current]);
    return normalized;
  };

  const save = async () => {
    if (!draft || saving) return;
    setSaving(true);
    try {
      await requireSession();
      const saved = await persistDraft(draft);
      toast.success("Inspection saved to the linked lead");
      void navigate({ search: { lead: saved.leadId, inspection: saved.id }, replace: true });
      setDraft(null);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Couldn't save this inspection.");
    } finally { setSaving(false); }
  };
  const set = (p: Partial<HealthReport>) => setDraft((d) => (d ? { ...d, ...p } : d));

  const loadPhotoUrls = async (report: HealthReport) => {
    const attachments = report.attachments ?? [];
    if (!attachments.length) { setPhotoUrls({}); return; }
    const entries = await Promise.all(attachments.map(async (attachment) => {
      const { data, error } = await supabase.storage.from("field-photos").createSignedUrl(attachment.path, 3600);
      return error || !data?.signedUrl ? null : [attachment.id, data.signedUrl] as const;
    }));
    setPhotoUrls(Object.fromEntries(entries.filter((entry): entry is readonly [string, string] => !!entry)));
    if (entries.some((entry) => !entry)) setPhotoError("Some inspection photos couldn't be loaded. Try reopening the inspection.");
  };
  useEffect(() => {
    setPhotoUrls({}); setPhotoError(""); setPreview(null);
    if (draft) void loadPhotoUrls(draft);
  }, [draft?.id, active.companyId]);

  const addPhotos = async (selected: File[]) => {
    if (!draft || photoBusy || !selected.length) return;
    setPhotoBusy(true); setPhotoError("");
    const files: File[] = [];
    const failures: string[] = [];
    for (const file of selected) {
      const problem = validateInspectionPhoto(file);
      if (problem) failures.push(`${file.name}: ${problem}`); else files.push(file);
    }
    if (!files.length) {
      const message = failures.join(" ");
      setPhotoError(message); toast.error(message); setPhotoBusy(false); return;
    }
    let current = draft;
    let added = 0;
    try {
      requireConnection();
      await requireSession();
      current = await persistDraft(current);
      setDraft(current);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Save the inspection before adding photos.";
      setPhotoError(message); toast.error(message); setPhotoBusy(false); return;
    }
    for (const original of files) {
      let path = "";
      try {
        const prepared = await preparePhoto(original);
        const id = crypto.randomUUID();
        path = inspectionPhotoPath(active.companyId, current.id, id);
        const { error: uploadError } = await supabase.storage.from("field-photos").upload(path, prepared.file, { contentType: "image/jpeg", upsert: false });
        if (uploadError) throw new Error(uploadError.message);
        const attachment: InspectionAttachment = { id, path, name: prepared.file.name, type: "image/jpeg", size: prepared.file.size, createdAt: new Date().toISOString() };
        const next = { ...current, attachments: [...(current.attachments ?? []), attachment] };
        try {
          current = await persistDraft(next);
        } catch (cause) {
          await supabase.storage.from("field-photos").remove([path]);
          throw cause;
        }
        setDraft(current);
        setPhotoUrls((urls) => ({ ...urls, [id]: prepared.dataUrl }));
        added++;
      } catch (cause) {
        failures.push(`${original.name}: ${cause instanceof Error ? cause.message : "Upload failed."}`);
      }
    }
    setPhotoBusy(false);
    if (added) toast.success(`${added} inspection photo${added === 1 ? "" : "s"} saved`);
    if (failures.length) {
      const message = failures.join(" ");
      setPhotoError(message); toast.error(message);
    }
  };

  const takePhoto = async () => {
    if (!isNative()) { cameraInput.current?.click(); return; }
    try {
      const file = await devicePhoto("camera");
      await addPhotos([file]);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Camera unavailable";
      if (/no photo selected/i.test(message)) toast.message(message); else { setPhotoError(message); toast.error(message); }
    }
  };

  const removeAttachment = async (attachment: InspectionAttachment) => {
    if (!draft || photoBusy || !confirm("Remove this photo from the inspection?")) return;
    setPhotoBusy(true); setPreview(null);
    const next = { ...draft, attachments: (draft.attachments ?? []).filter((item) => item.id !== attachment.id) };
    try {
      const saved = await persistDraft(next);
      setDraft(saved);
      setPhotoUrls((urls) => { const copy = { ...urls }; delete copy[attachment.id]; return copy; });
      const { error } = await supabase.storage.from("field-photos").remove([attachment.path]);
      if (error) toast.warning("Photo removed from the inspection, but stored-file cleanup failed."); else toast.success("Inspection photo removed");
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Couldn't remove this photo.");
    } finally { setPhotoBusy(false); }
  };

  const reportWithStoredPhotos = async (report: HealthReport): Promise<HealthReport> => {
    const stored = await Promise.all((report.attachments ?? []).map(async (attachment) => {
      const { data, error } = await supabase.storage.from("field-photos").createSignedUrl(attachment.path, 600);
      if (error || !data?.signedUrl) throw new Error(`Couldn't access ${attachment.name}.`);
      const response = await fetch(data.signedUrl);
      if (!response.ok) throw new Error(`Couldn't load ${attachment.name} for the report.`);
      return blobDataUrl(await response.blob());
    }));
    return { ...report, photos: [...(report.photos ?? []), ...stored] };
  };

  const exportPdf = async (report: HealthReport, mode: "save" | "print") => {
    const key = `${report.id}-${mode}`;
    if (pdfBusy) return;
    setPdfBusy(key);
    try {
      const withPhotos = await reportWithStoredPhotos(report);
      reportPdf(withPhotos, active.name, mode);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Couldn't prepare the inspection PDF.");
    } finally { setPdfBusy(""); }
  };

  const visibleList = search.lead ? inspectionsForLead(list, search.lead) : list;
  const closeDraft = () => {
    const leadId = draft?.leadId || search.lead;
    setDraft(null);
    if (search.inspection || search.new) void navigate({ search: leadId ? { lead: leadId } : {}, replace: true });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-bold text-ink">Property Inspection</h2>
          <p className="mt-1 text-sm text-muted-foreground">Visual inspections linked to your leads. Not a certified engineering assessment.</p>
        </div>
        {canCreate && !draft && <Button onClick={() => setDraft(blank(search.lead && leads.some((lead) => lead.id === search.lead) ? search.lead : ""))}>New inspection</Button>}
      </div>

      {draft && <Panel title="Inspection" action={<div className="flex items-center gap-1">{draft.leadId && leads.some((lead) => lead.id === draft.leadId) && <Button variant="ghost" size="sm" asChild><Link to="/dashboard/leads/$leadId" params={{ leadId: draft.leadId }}>Back to linked lead</Link></Button>}<Button variant="ghost" size="sm" onClick={closeDraft}>Close</Button></div>}>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-sm">Lead
            <select required aria-label="Inspection lead" className="mt-1 w-full rounded-md border border-input bg-background px-2 py-2 text-sm" value={draft.leadId} onChange={(e) => { const l = leads.find((x) => x.id === e.target.value); if (l) setDraft((current) => current ? withInspectionLead(current, l) : current); }}>
              <option value="" disabled>Choose an authorized lead</option>{leads.map((l) => <option key={l.id} value={l.id}>{l.name} · {l.address}</option>)}
            </select>
          </label>
          <label className="text-sm">Inspection date<Input type="date" className="mt-1" value={draft.date} onChange={(e) => set({ date: e.target.value })} /></label>
          <label className="text-sm">Customer<Input className="mt-1" value={draft.customer} readOnly aria-readonly="true" /></label>
          <label className="text-sm">Property address<Input className="mt-1" value={draft.address} readOnly aria-readonly="true" /></label>
          <label className="text-sm">Inspector<Input className="mt-1" value={draft.inspector} onChange={(e) => set({ inspector: e.target.value })} /></label>
          <label className="text-sm">Roof condition
            <select className="mt-1 w-full rounded-md border border-input bg-background px-2 py-2 text-sm" value={draft.condition} onChange={(e) => set({ condition: e.target.value as HealthReport["condition"] })}>{CONDITIONS.map((c) => <option key={c}>{c}</option>)}</select>
          </label>
        </div>
        <p className="mt-3 text-sm font-medium">Visible damage</p>
        <div className="mt-1 flex flex-wrap gap-2">{DAMAGE.map((d) => { const on = draft.damage.includes(d); return <button key={d} type="button" onClick={() => set({ damage: on ? draft.damage.filter((x) => x !== d) : [...draft.damage, d] })} className={`rounded-full border px-3 py-1 text-xs ${on ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>{d}</button>; })}</div>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <label className="text-sm">Inspection notes<Textarea className="mt-1" rows={4} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
          <label className="text-sm">Measurements<Textarea className="mt-1" rows={4} placeholder="e.g. 32 squares, 6/12 pitch (from Buddy Scope)" value={draft.measurements} onChange={(e) => set({ measurements: e.target.value })} /></label>
          <label className="text-sm">Recommended work<Textarea className="mt-1" rows={4} value={draft.recommended} onChange={(e) => set({ recommended: e.target.value })} /></label>
        </div>

        <div className="mt-4 rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div><p className="text-sm font-semibold text-ink">Inspection photos</p><p className="mt-0.5 text-xs text-muted-foreground">PNG, JPEG or WebP · 15 MB maximum each · adding a photo saves this draft first.</p></div>
            <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:flex">
              <Button type="button" variant="outline" disabled={photoBusy || saving || (!canCreate && !canEdit)} onClick={() => void takePhoto()}><Camera />Take Photo</Button>
              <Button type="button" disabled={photoBusy || saving || (!canCreate && !canEdit)} onClick={() => uploadInput.current?.click()}>{photoBusy ? <Loader2 className="animate-spin" /> : <Upload />}Upload Photos</Button>
            </div>
          </div>
          <input ref={cameraInput} aria-label="Take Photo camera input" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" onChange={(e) => { void addPhotos(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
          <input ref={uploadInput} aria-label="Upload Photos file input" type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => { void addPhotos(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
          {photoError && <p role="alert" className="mt-3 rounded-md border border-destructive/30 bg-destructive/5 p-2 text-sm text-destructive">{photoError}</p>}

          {(draft.photos.length > 0 || (draft.attachments?.length ?? 0) > 0) ? <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {draft.photos.map((src, index) => <li key={`legacy-${index}`} className="overflow-hidden rounded-md border border-border bg-card">
              <button type="button" className="block w-full" onClick={() => setPreview({ src, name: `Inspection photo ${index + 1}` })}><img src={src} alt={`Inspection photo ${index + 1}`} className="aspect-square w-full object-cover" /></button>
              <div className="flex items-center justify-between gap-1 p-2"><span className="truncate text-xs text-muted-foreground">Original photo {index + 1}</span><Button aria-label={`Remove original photo ${index + 1}`} type="button" size="icon" variant="ghost" className="h-8 w-8" onClick={() => set({ photos: draft.photos.filter((_, i) => i !== index) })}><Trash2 className="h-4 w-4" /></Button></div>
            </li>)}
            {(draft.attachments ?? []).map((attachment) => <li key={attachment.id} className="overflow-hidden rounded-md border border-border bg-card">
              <button type="button" className="block w-full" disabled={!photoUrls[attachment.id]} onClick={() => setPreview({ src: photoUrls[attachment.id]!, name: attachment.name, attachment })}>
                {photoUrls[attachment.id] ? <img src={photoUrls[attachment.id]} alt={attachment.name} className="aspect-square w-full object-cover" /> : <span className="grid aspect-square w-full place-items-center bg-muted text-xs text-muted-foreground">Loading photo…</span>}
              </button>
              <div className="flex items-center justify-between gap-1 p-2"><span className="truncate text-xs text-muted-foreground">{attachment.name}</span><Button aria-label={`Remove ${attachment.name}`} type="button" size="icon" variant="ghost" className="h-8 w-8" disabled={photoBusy} onClick={() => void removeAttachment(attachment)}><Trash2 className="h-4 w-4" /></Button></div>
            </li>)}
          </ul> : <p className="mt-3 text-sm text-muted-foreground">No photos yet. Take a photo or choose one or more files.</p>}
        </div>

        <div className="mt-4 flex flex-wrap gap-2"><Button disabled={saving || photoBusy} onClick={() => void save()}>{saving && <Loader2 className="animate-spin" />}Save inspection</Button><Button variant="outline" disabled={!!pdfBusy || photoBusy} onClick={() => void exportPdf(draft, "save")}>{pdfBusy === `${draft.id}-save` && <Loader2 className="animate-spin" />}Preview PDF</Button></div>
      </Panel>}

      <Panel title={`Saved inspections${search.lead ? " for this lead" : ""} (${visibleList.length})`}>
        {visibleList.length === 0 ? <p className="text-sm text-muted-foreground">No inspections yet{search.lead ? " for this lead" : ""}.</p> :
          <ul className="divide-y divide-border">{visibleList.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <div><p className="font-semibold">{r.address}</p><p className="text-xs text-muted-foreground">{r.customer} · {r.date} · {r.condition} · {inspectionPhotoCount(r)} photo(s)</p></div>
            <div className="flex flex-wrap gap-2">
              {perms("health_reports", "export") !== "none" && <><Button size="sm" variant="outline" disabled={!!pdfBusy} onClick={() => void exportPdf(r, "print")}>{pdfBusy === `${r.id}-print` && <Loader2 className="animate-spin" />}Print</Button><Button size="sm" variant="outline" disabled={!!pdfBusy} onClick={() => void exportPdf(r, "save")}>{pdfBusy === `${r.id}-save` && <Loader2 className="animate-spin" />}Download PDF</Button></>}
              {canEdit && <Button size="sm" variant="ghost" onClick={() => void navigate({ search: { lead: r.leadId, inspection: r.id } })}>Open</Button>}
              {r.leadId && <Button size="sm" variant="ghost" asChild><Link to="/dashboard/proposals">Proposal</Link></Button>}
            </div>
          </li>)}</ul>}
      </Panel>

      {preview && <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/60 p-3" role="dialog" aria-modal="true" aria-label="Inspection photo preview" onClick={() => setPreview(null)}>
        <div className="max-h-full w-full max-w-3xl overflow-auto rounded-lg bg-card p-3" onClick={(event) => event.stopPropagation()}>
          <div className="mb-2 flex items-center justify-between gap-2"><p className="truncate text-sm font-medium">{preview.name}</p><Button aria-label="Close photo preview" size="icon" variant="ghost" onClick={() => setPreview(null)}><X /></Button></div>
          <img src={preview.src} alt={preview.name} className="max-h-[70vh] w-full rounded object-contain" />
          {preview.attachment && <Button className="mt-3" variant="outline" disabled={photoBusy} onClick={() => void removeAttachment(preview.attachment!)}><Trash2 />Remove photo</Button>}
        </div>
      </div>}
    </div>
  );
}

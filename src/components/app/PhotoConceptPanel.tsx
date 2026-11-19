import { useCallback, useEffect, useState } from "react";
import { Camera, ImagePlus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { uploadConceptPlanUnderlay } from "@/lib/concept-plan.functions";
import { attachJobPhoto, draftPhotoConcept, listPhotoSources } from "@/lib/photo-concept.functions";
import { ADDITION_LABEL, ESTIMATE_DEFAULTS, buildAddition, removeAddition, updateAddition, type AdditionType, type Attachment, type PlanAddition } from "@/lib/photo-addition";
import type { PlanDocument } from "@/lib/concept-plan";
import type { RelativeSide } from "@/lib/plan-views";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Photo = { source: "plan" | "lead"; id: string; name: string; concept: boolean; url: string | null };
const sel = "h-8 w-full rounded-md border border-input bg-background px-2 text-sm";

/** Shrinks camera/desktop photos to a JPEG ≤ 2048 px so phone pictures fit the 8 MB private-file limit. */
async function toJpegBase64(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const scale = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas"); canvas.width = Math.round(img.naturalWidth * scale); canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.88).split(",")[1]!;
  } finally { URL.revokeObjectURL(url); }
}

export function PhotoConceptPanel({ companyId, planId, doc, canEdit, onApply }: { companyId: string; planId: string | null; doc: PlanDocument; canEdit: boolean; onApply: (next: PlanDocument, note: string) => void }) {
  const list = useServerFn(listPhotoSources), attach = useServerFn(attachJobPhoto), draft = useServerFn(draftPhotoConcept), upload = useServerFn(uploadConceptPlanUnderlay);
  const [photos, setPhotos] = useState<Photo[]>([]); const [jobPhotos, setJobPhotos] = useState<Photo[]>([]);
  const [picked, setPicked] = useState<string[]>([]); const [busy, setBusy] = useState<string | null>(null);
  const [type, setType] = useState<AdditionType>("pergola"); const [attachment, setAttachment] = useState<Attachment>("detached"); const [side, setSide] = useState<RelativeSide>("back");
  const [request, setRequest] = useState(""); const [concept, setConcept] = useState<{ id: string; url: string | null; sourceId: string; provider: string } | null>(null); const [conceptError, setConceptError] = useState<string | null>(null);
  const [dims, setDims] = useState({ widthFt: 12, depthFt: 16, heightFt: 9 as number | "", offsetFt: "" as number | "", gapFt: 10 }); const [touched, setTouched] = useState(false); const [confirmed, setConfirmed] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!planId) return;
    try { const r = await list({ data: { companyId, planId } }); setPhotos(r.planPhotos); setJobPhotos(r.jobPhotos); } catch (e) { toast.error(e instanceof Error ? e.message : "Could not load photos"); }
  }, [companyId, planId, list]);
  useEffect(() => { void refresh(); }, [refresh]);
  const chooseType = (t: AdditionType) => { setType(t); setConfirmed(false); setEditing(null); if (t !== "other") { const d = ESTIMATE_DEFAULTS[t]; setAttachment(d.attachment); setDims((c) => ({ ...c, widthFt: d.widthFt, depthFt: d.depthFt, heightFt: d.heightFt })); setTouched(false); } };

  const addFiles = async (files: FileList | null) => {
    if (!planId || !files?.length) return; setBusy("upload"); let n = 0;
    try {
      for (const file of Array.from(files).slice(0, 6)) {
        const saved = await upload({ data: { companyId, planId, name: file.name.replace(/\.[^.]+$/, "") + ".jpg", mime: "image/jpeg", dataBase64: await toJpegBase64(file) } });
        setPicked((p) => [...p, saved.id]); n++;
      }
      toast.success(`${n} photo${n === 1 ? "" : "s"} saved privately to this plan (originals kept)`);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not save photo"); }
    finally { setBusy(null); await refresh(); }
  };
  const useJob = async (id: string) => { if (!planId) return; setBusy(id); try { const saved = await attach({ data: { companyId, planId, photoId: id } }); setPicked((p) => [...p, saved.id]); await refresh(); toast.success("Job photo copied into this plan; the job photo itself is unchanged"); } catch (e) { toast.error(e instanceof Error ? e.message : "Could not use photo"); } finally { setBusy(null); } };
  const makeConcept = async () => {
    const fileId = picked.find((id) => photos.some((p) => p.id === id && !p.concept)); if (!planId || !fileId) return;
    setBusy("concept"); setConceptError(null);
    try {
      const r = await draft({ data: { companyId, planId, fileId, type, attachment, side, request, ...(type !== "other" ? { widthFt: dims.widthFt, depthFt: dims.depthFt } : {}) } });
      if (!r.ok) { setConceptError(`${r.reason} Your photo and plan are unchanged.`); return; }
      setConcept({ id: r.concept.id, url: r.concept.url, sourceId: r.sourceFileId, provider: r.provider }); await refresh();
    } catch (e) { setConceptError(e instanceof Error ? e.message : "Concept image failed"); } finally { setBusy(null); }
  };
  const spec = () => ({ type: type as Exclude<AdditionType, "other">, attachment, side, widthFt: Number(dims.widthFt), depthFt: Number(dims.depthFt), heightFt: dims.heightFt === "" ? null : Number(dims.heightFt), offsetFt: dims.offsetFt === "" ? null : Number(dims.offsetFt), gapFt: Number(dims.gapFt), request, photoFileIds: picked.filter((id) => photos.some((p) => p.id === id)), conceptFileId: concept?.id ?? null });
  const applyGeometry = () => {
    if (type === "other") return;
    const result = editing ? updateAddition(doc, editing, spec()) : buildAddition(doc, spec(), `ADD-${crypto.randomUUID().slice(0, 8)}`);
    if ("error" in result) { toast.error(result.error); return; }
    onApply(result.document, `${editing ? "Updated" : "Added"} ${ADDITION_LABEL[type].toLowerCase()}: ${result.summary.join(" ")}`);
    setConfirmed(false); setEditing(null);
  };
  const startEdit = (a: PlanAddition) => { setEditing(a.id); setType(a.type); setAttachment(a.attachment); setSide(a.side); setDims({ widthFt: a.widthFt, depthFt: a.depthFt, heightFt: a.heightFt ?? "", offsetFt: a.offsetFt, gapFt: a.gapFt || 10 }); setTouched(true); setConfirmed(false); };
  const sourceUrl = concept ? photos.find((p) => p.id === concept.sourceId)?.url : null;
  const pickedOriginal = picked.some((id) => photos.some((p) => p.id === id && !p.concept));

  return <div className="space-y-3" aria-label="Photo to concept">
    <div className="flex items-center gap-2"><Camera className="h-4 w-4" /><h2 className="font-semibold">Photo to concept</h2></div>
    {!planId ? <p className="text-xs text-muted-foreground">Save the plan once to add private photos.</p> : <>
      <div className="flex flex-wrap gap-2">
        <label className={`inline-flex cursor-pointer items-center gap-1 rounded-md border border-input px-2 py-1 text-xs ${!canEdit || busy ? "pointer-events-none opacity-50" : ""}`}><Camera className="h-3.5 w-3.5" />Take photo<input aria-label="Take photo with camera" type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} /></label>
        <label className={`inline-flex cursor-pointer items-center gap-1 rounded-md border border-input px-2 py-1 text-xs ${!canEdit || busy ? "pointer-events-none opacity-50" : ""}`}><ImagePlus className="h-3.5 w-3.5" />Upload photos<input aria-label="Upload property photos" type="file" accept="image/png,image/jpeg,image/webp" multiple className="sr-only" onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} /></label>
      </div>
      {busy === "upload" && <p className="text-xs text-muted-foreground">Saving private photo…</p>}
      {photos.length > 0 && <div className="grid grid-cols-3 gap-1">{photos.map((p) => <button key={p.id} type="button" aria-pressed={picked.includes(p.id)} title={p.name} onClick={() => setPicked((c) => c.includes(p.id) ? c.filter((x) => x !== p.id) : [...c, p.id])} className={`relative overflow-hidden rounded border-2 ${picked.includes(p.id) ? "border-primary" : "border-transparent"}`}>{p.url ? <img src={p.url} alt={p.name} className="h-16 w-full object-cover" /> : <span className="block h-16 bg-muted" />}{p.concept && <span className="absolute bottom-0 left-0 bg-warning px-1 text-[9px] font-bold text-warning-foreground">AI CONCEPT</span>}</button>)}</div>}
      {jobPhotos.length > 0 && <details className="text-xs"><summary className="cursor-pointer">Use a job photo from the linked lead ({jobPhotos.length})</summary><div className="mt-1 grid grid-cols-3 gap-1">{jobPhotos.map((p) => <button key={p.id} type="button" disabled={!canEdit || !!busy} onClick={() => void useJob(p.id)} title={`Use ${p.name}`}>{p.url ? <img src={p.url} alt={p.name} className="h-14 w-full rounded object-cover" /> : p.name}</button>)}</div></details>}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <label className="col-span-2">Addition<select aria-label="Addition type" className={sel} value={type} onChange={(e) => chooseType(e.target.value as AdditionType)}>{(["garage", "room", "pergola", "shed", "other"] as AdditionType[]).map((t) => <option key={t} value={t}>{ADDITION_LABEL[t]}</option>)}</select></label>
        <label>Placement<select aria-label="Attached or detached" className={sel} value={attachment} disabled={type === "shed"} onChange={(e) => { setAttachment(e.target.value as Attachment); setConfirmed(false); }}><option value="attached">Attached</option><option value="detached">Detached</option></select></label>
        <label>Side of house<select aria-label="Side of house" className={sel} value={side} onChange={(e) => { setSide(e.target.value as RelativeSide); setConfirmed(false); }}><option value="back">Back</option><option value="front">Front</option><option value="left">Left</option><option value="right">Right</option></select></label>
        <label className="col-span-2">Describe it<Input aria-label="Describe the addition" value={request} maxLength={400} placeholder="e.g. cedar pergola over the back patio" onChange={(e) => setRequest(e.target.value)} /></label>
      </div>
      <Button size="sm" variant="outline" className="w-full" disabled={!canEdit || !pickedOriginal || !!busy} onClick={() => void makeConcept()}><Sparkles className="h-4 w-4" />{busy === "concept" ? "Creating concept image…" : "Create concept image"}</Button>
      {!pickedOriginal && <p className="text-[11px] text-muted-foreground">Select an original photo above to create a concept image.</p>}
      {conceptError && <p role="alert" className="rounded bg-destructive/10 p-2 text-xs text-destructive">{conceptError}</p>}
      {concept && <div className="space-y-1 rounded border border-border p-2 text-xs"><div className="grid grid-cols-2 gap-1"><figure>{sourceUrl && <img src={sourceUrl} alt="Original photo" className="w-full rounded" />}<figcaption>Original (kept)</figcaption></figure><figure>{concept.url && <img src={concept.url} alt="AI concept image" className="w-full rounded" />}<figcaption>AI concept</figcaption></figure></div><p className="text-muted-foreground">Illustration only, by {concept.provider}. Not to scale — no dimensions or attachment are read from it. Plan geometry comes only from the sizes you confirm below.</p></div>}

      <div className="space-y-2 rounded bg-muted/40 p-2 text-xs" aria-label="Confirm addition size">
        {type === "other" ? <p>Plan geometry isn't supported for generic additions yet. The concept image is saved with the plan; draw this part with the wall tools.</p> : <>
          <p className="font-semibold">{editing ? "Edit" : "Confirm"} location and size {!touched && <span className="ml-1 rounded bg-warning/20 px-1 font-normal text-warning-ink">Estimate — confirm before use</span>}</p>
          <div className="grid grid-cols-3 gap-1">
            {([["widthFt", "Width ft"], ["depthFt", "Depth ft"], ["heightFt", "Height ft (opt.)"]] as const).map(([k, l]) => <label key={k}>{l}<Input aria-label={l} type="number" min="1" step="0.5" value={dims[k]} onChange={(e) => { setDims((c) => ({ ...c, [k]: e.target.value === "" ? "" : Number(e.target.value) })); setTouched(true); setConfirmed(false); }} /></label>)}
            <label className="col-span-2">Offset along side ft (blank = centred)<Input aria-label="Offset along side" type="number" step="0.5" value={dims.offsetFt} onChange={(e) => { setDims((c) => ({ ...c, offsetFt: e.target.value === "" ? "" : Number(e.target.value) })); setConfirmed(false); }} /></label>
            {attachment === "detached" && <label>Gap ft<Input aria-label="Gap from house" type="number" min="3" step="0.5" value={dims.gapFt} onChange={(e) => { setDims((c) => ({ ...c, gapFt: Number(e.target.value) })); setConfirmed(false); }} /></label>}
          </div>
          <label className="flex items-start gap-1"><input type="checkbox" aria-label="Confirm dimensions" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />I confirm this location and size (not measured from the photo).</label>
          <div className="flex gap-1"><Button size="sm" disabled={!canEdit || !confirmed} onClick={applyGeometry}>{editing ? "Update on plan" : "Add to plan"}</Button>{editing && <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>}</div>
        </>}
      </div>
    </>}
    {(doc.additions ?? []).length > 0 && <ul className="space-y-1 text-xs" aria-label="Plan additions">{doc.additions!.map((a) => <li key={a.id} className="flex items-center justify-between gap-1 rounded border border-border px-2 py-1"><span>{ADDITION_LABEL[a.type]} · {a.widthFt}×{a.depthFt} ft · {a.attachment}, {a.side}{a.type === "pergola" ? ` · ${a.posts.length} posts` : ""}</span><span className="flex gap-1"><Button size="sm" variant="ghost" disabled={!canEdit} onClick={() => startEdit(a)}>Edit</Button><Button size="sm" variant="ghost" aria-label={`Remove ${ADDITION_LABEL[a.type]}`} disabled={!canEdit} onClick={() => onApply(removeAddition(doc, a.id), `Removed ${ADDITION_LABEL[a.type].toLowerCase()}`)}><Trash2 className="h-3.5 w-3.5" /></Button></span></li>)}</ul>}
  </div>;
}

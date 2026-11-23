import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ImagePlus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CollapseSection } from "@/components/app/CollapseSection";
import { getImageryAccess, getRoofImageryWorkspace, saveRoofImagerySelection, uploadRoofImageryReference } from "@/lib/roof-imagery.functions";
import type { ImageryRights } from "@/lib/imagery-rights";
import { IMAGERY_PROVIDER_CATALOG, type CoverageReview, type ImagerySelection, type UploadCalibration } from "@/lib/roof-imagery";

export interface ImageryReferenceView {
  id: string;
  name: string;
  signedUrl: string | null;
  captureDate: string | null;
  scaleDescription: string | null;
  projection: string | null;
  attribution: string;
  pixelWidth: number;
  pixelHeight: number;
  byteSize: number;
  createdAt: string;
}

const defaultSelection: ImagerySelection = { provider: "google_maps", coverageReview: "not_reviewed", calibration: null };

function fileDetails(file: File): Promise<{ dataBase64: string; pixelWidth: number; pixelHeight: number }> {
  return new Promise((resolve, reject) => {
    if (file.size > 6_000_000) { reject(new Error("Reference image must be smaller than 6 MB")); return; }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      const reader = new FileReader();
      reader.onload = () => resolve({ dataBase64: String(reader.result).split(",")[1] ?? "", pixelWidth: image.naturalWidth, pixelHeight: image.naturalHeight });
      reader.onerror = () => reject(new Error("Couldn't read the reference image"));
      reader.readAsDataURL(file);
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("The selected file is not a readable image")); };
    image.src = url;
  });
}

/** Shared CRM/Buddy Scope-style source selection: workspace choices never mutate the saved measurement. */
export function ImagerySourcesPanel({ companyId, sourceId, canEdit, center, onSelectionChange, diagnostics = false }: {
  companyId: string;
  sourceId: string;
  canEdit: boolean;
  center: { lat: number | null; lng: number | null };
  onSelectionChange?: (selection: ImagerySelection, reference: ImageryReferenceView | null) => void;
  diagnostics?: boolean;
}) {
  const [selection, setSelection] = useState<ImagerySelection>(defaultSelection);
  const [expanded, setExpanded] = useState(!diagnostics);
  const [references, setReferences] = useState<ImageryReferenceView[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [widthMeters, setWidthMeters] = useState("");
  const [centerLat, setCenterLat] = useState(String(center.lat ?? ""));
  const [centerLng, setCenterLng] = useState(String(center.lng ?? ""));
  const [northUp, setNorthUp] = useState(false);
  const [captureDate, setCaptureDate] = useState("");
  const [scaleDescription, setScaleDescription] = useState("");
  const [projection, setProjection] = useState("");
  const [attribution, setAttribution] = useState("");
  const [permission, setPermission] = useState(false);
  const loadFn = useServerFn(getRoofImageryWorkspace);
  const saveFn = useServerFn(saveRoofImagerySelection);
  const uploadFn = useServerFn(uploadRoofImageryReference);
  const accessFn = useServerFn(getImageryAccess);
  const [access, setAccess] = useState<ImageryRights | null>(null);
  useEffect(() => { void accessFn({ data: { companyId } }).then(setAccess).catch(() => setAccess(null)); }, [companyId, accessFn]);

  const selectedReference = references.find((reference) => reference.id === selection.referenceId) ?? null;
  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const result = await loadFn({ data: { companyId, sourceId, diagnostics } });
      const next = result.selection as ImagerySelection;
      const refs = result.references as ImageryReferenceView[];
      setSelection(next); setReferences(refs);
      if (next.calibration) {
        setWidthMeters(String(next.calibration.metersPerPixel * next.calibration.pixelWidth));
        setCenterLat(String(next.calibration.centerLat)); setCenterLng(String(next.calibration.centerLng)); setNorthUp(next.calibration.northUpConfirmed);
      }
      onSelectionChange?.(next, refs.find((reference) => reference.id === next.referenceId) ?? null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Couldn't load imagery sources"); }
    finally { setLoading(false); }
  }, [companyId, sourceId, diagnostics, loadFn, onSelectionChange]);
  useEffect(() => { if (!diagnostics || expanded) void load(); }, [diagnostics, expanded, load]);

  const chooseProvider = (provider: "google_maps" | "upload") => {
    if (!canEdit || (provider === "google_maps" && !access?.googleTracing)) return;
    if (provider === "google_maps") setSelection((current) => ({ provider, coverageReview: current.coverageReview, calibration: null }));
    else setSelection((current) => ({ provider, referenceId: current.referenceId ?? references[0]?.id, coverageReview: current.coverageReview, calibration: null }));
  };

  const save = async () => {
    setSaving(true); setError(null);
    try {
      let calibration: UploadCalibration | null = null;
      if (selection.provider === "upload" && selectedReference && widthMeters.trim()) {
        calibration = {
          metersPerPixel: Number(widthMeters) / selectedReference.pixelWidth,
          centerLat: Number(centerLat), centerLng: Number(centerLng),
          pixelWidth: selectedReference.pixelWidth, pixelHeight: selectedReference.pixelHeight, northUpConfirmed: northUp,
        };
      }
      const next: ImagerySelection = { ...selection, calibration };
      await saveFn({ data: { companyId, sourceId, provider: next.provider, referenceId: next.referenceId, coverageReview: next.coverageReview, calibration, diagnostics } });
      setSelection(next); onSelectionChange?.(next, selectedReference);
      toast.success(next.provider === "upload" && !calibration ? "Visual-only comparison saved · tracing over this upload stays disabled" : "Imagery comparison saved · old measurements unchanged");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Couldn't save imagery selection"); }
    finally { setSaving(false); }
  };

  const upload = async (file?: File) => {
    if (!file) return;
    setUploading(true); setError(null);
    try {
      const details = await fileDetails(file);
      const result = await uploadFn({ data: {
        companyId, sourceId, name: file.name, mime: file.type, ...details,
        captureDate: captureDate || undefined, scaleDescription: scaleDescription || undefined, projection: projection || undefined,
        attribution, permissionConfirmed: permission, diagnostics,
      } });
      await load();
      setSelection((current) => ({ provider: "upload", referenceId: result.id, coverageReview: current.coverageReview, calibration: null }));
      setCaptureDate(""); setScaleDescription(""); setProjection(""); setAttribution(""); setPermission(false); setWidthMeters(""); setNorthUp(false);
      toast.success("Private reference uploaded · choose Save source selection to persist it");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Couldn't upload reference"); }
    finally { setUploading(false); }
  };

  return <CollapseSection title={diagnostics ? "Image Resource Provider View · Platform Super Admin" : "Imagery sources"} defaultExpanded={!diagnostics} onExpandedChange={setExpanded} className="rounded-md border p-3 text-sm">
    <p className="text-xs text-muted-foreground">Provider views stay separate. Selection never changes an old measurement and is not a remeasurement or accuracy claim. Google tracing is disabled unless applicable rights are verified; uploaded ortho imagery is never overlaid on Google.</p>
    <p className="mt-1 text-xs text-muted-foreground">Rights references: <a href="https://cloud.google.com/maps-platform/terms" target="_blank" rel="noreferrer" className="text-primary underline">Google Maps Terms §3.2.3(c,e)</a> · <a href="https://cloud.google.com/maps-platform/terms/maps-service-terms/" target="_blank" rel="noreferrer" className="text-primary underline">Solar Terms §20</a> · <a href="https://developer.nearmap.com/docs/coverage-api" target="_blank" rel="noreferrer" className="text-primary underline">Nearmap Coverage</a> / <a href="https://developer.nearmap.com/docs/tile-api" target="_blank" rel="noreferrer" className="text-primary underline">Tile API</a>.</p>
    <div className="mt-2 grid gap-2 sm:grid-cols-2">
      {IMAGERY_PROVIDER_CATALOG.map((provider) => {
        const active = selection.provider === provider.id;
        const available = provider.id === "upload" || (provider.id === "google_maps" && access?.googleTracing === true);
        return <div key={provider.id} className={`rounded-md border p-2 ${active ? "border-primary" : ""}`}>
          <div className="flex items-center justify-between gap-2"><p className="font-semibold">{provider.label}</p><span className={`text-xs ${available ? "text-primary" : "text-muted-foreground"}`}>{provider.status}</span></div>
          <p className="mt-1 text-xs text-muted-foreground">{provider.detail}</p>
          {available ? <Button className="mt-2" size="sm" variant={active ? "default" : "outline"} disabled={!canEdit || loading} onClick={() => chooseProvider(provider.id)}>{active ? "Selected" : provider.action}</Button> : <Button className="mt-2" size="sm" variant="outline" disabled>{provider.id === "google_maps" ? "Rights verification required" : "Not connected"}</Button>}
        </div>;
      })}
    </div>
    {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    {loading && <p className="mt-2 text-xs text-muted-foreground">Loading saved source selection…</p>}
    {selection.provider === "upload" && <div className="mt-3 space-y-3 border-t pt-3">
      {references.length > 0 && <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{references.map((reference) => <button type="button" disabled={!canEdit} key={reference.id} onClick={() => { setSelection((current) => ({ ...current, referenceId: reference.id, calibration: null })); setWidthMeters(""); setNorthUp(false); }} className={`rounded-md border p-2 text-left ${selection.referenceId === reference.id ? "border-primary" : ""}`}>
        {reference.signedUrl ? <img src={reference.signedUrl} alt={`Uploaded roof reference ${reference.name}`} className="h-32 w-full rounded object-cover" /> : <div className="grid h-32 place-items-center bg-muted text-xs text-muted-foreground">Private preview unavailable</div>}
        <p className="mt-1 truncate font-medium">{reference.name}</p><p className="text-xs text-muted-foreground">{reference.captureDate ?? "Capture date unknown"} · {reference.pixelWidth}×{reference.pixelHeight}px</p><p className="text-xs text-muted-foreground">{reference.attribution}</p>
      </button>)}</div>}
      {canEdit && <details className="rounded-md border p-2"><summary className="cursor-pointer font-medium">Upload a private reference</summary><div className="mt-2 grid gap-2 sm:grid-cols-2">
        <label className="text-xs">Capture date (optional)<input aria-label="Reference capture date" type="date" value={captureDate} onChange={(event) => setCaptureDate(event.target.value)} className="mt-1 h-9 w-full rounded-md border bg-background px-2" /></label>
        <label className="text-xs">Attribution / source (required)<input aria-label="Reference attribution" value={attribution} maxLength={300} onChange={(event) => setAttribution(event.target.value)} className="mt-1 h-9 w-full rounded-md border bg-background px-2" placeholder="Who supplied this image?" /></label>
        <label className="text-xs">Scale note (optional)<input aria-label="Reference scale note" value={scaleDescription} maxLength={300} onChange={(event) => setScaleDescription(event.target.value)} className="mt-1 h-9 w-full rounded-md border bg-background px-2" placeholder="Unknown unless supplied" /></label>
        <label className="text-xs">Projection (optional)<input aria-label="Reference projection" value={projection} maxLength={200} onChange={(event) => setProjection(event.target.value)} className="mt-1 h-9 w-full rounded-md border bg-background px-2" placeholder="Unknown / screenshot" /></label>
        <label className="flex items-center gap-2 text-xs sm:col-span-2"><input type="checkbox" checked={permission} onChange={(event) => setPermission(event.target.checked)} />I have permission to use and privately store this reference.</label>
        <label className="sm:col-span-2"><span className="sr-only">Reference image file</span><input aria-label="Reference image file" type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading || !permission || attribution.trim().length < 3} onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ""; }} className="text-xs" /></label>
      </div></details>}
      {selectedReference && <div className="rounded-md bg-muted/40 p-2">
        <p className="text-xs font-semibold">Optional tracing calibration · leave width blank for visual-only</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <label className="text-xs">Full image width (meters)<input aria-label="Calibration image width meters" type="number" min="0" step="0.01" value={widthMeters} disabled={!canEdit} onChange={(event) => setWidthMeters(event.target.value)} className="mt-1 h-9 w-full rounded-md border bg-background px-2" placeholder="Visual only" /></label>
          <label className="text-xs">Image center latitude<input aria-label="Calibration center latitude" type="number" step="0.0000001" value={centerLat} disabled={!canEdit} onChange={(event) => setCenterLat(event.target.value)} className="mt-1 h-9 w-full rounded-md border bg-background px-2" /></label>
          <label className="text-xs">Image center longitude<input aria-label="Calibration center longitude" type="number" step="0.0000001" value={centerLng} disabled={!canEdit} onChange={(event) => setCenterLng(event.target.value)} className="mt-1 h-9 w-full rounded-md border bg-background px-2" /></label>
        </div>
        <label className="mt-2 flex items-center gap-2 text-xs"><input type="checkbox" checked={northUp} disabled={!canEdit} onChange={(event) => setNorthUp(event.target.checked)} />The image is north-up, unrotated and unskewed; I entered its real-world center and width.</label>
        <p className="mt-1 text-xs text-muted-foreground">This user calibration is a local-tangent approximation, not provider georeferencing or proof of accuracy. Rotated/skewed screenshots stay visual-only.</p>
      </div>}
    </div>}
    <label className="mt-3 flex flex-wrap items-center gap-2 text-xs">Roof-coverage review<select aria-label="Roof coverage review" value={selection.coverageReview} disabled={!canEdit} onChange={(event) => setSelection((current) => ({ ...current, coverageReview: event.target.value as CoverageReview }))} className="h-9 rounded-md border bg-background px-2"><option value="not_reviewed">Not reviewed</option><option value="complete">Complete visible coverage</option><option value="partial">Partial / uncertain coverage</option><option value="obstructed">Obstructed coverage</option></select></label>
    {canEdit && <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" disabled={saving || loading || (selection.provider === "google_maps" && !access?.googleTracing) || (selection.provider === "upload" && !selectedReference)} onClick={() => void save()}>{saving ? "Saving…" : "Save source selection"}</Button><Button size="sm" variant="ghost" disabled={loading || uploading} onClick={() => void load()}><RefreshCw className="h-4 w-4" /> Refresh</Button></div>}
    {uploading && <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"><ImagePlus className="h-4 w-4" /> Uploading private reference…</p>}
  </CollapseSection>;
}

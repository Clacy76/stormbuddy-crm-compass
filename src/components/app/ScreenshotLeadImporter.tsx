import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { BellPlus, Camera, Check, FileImage, MapPin, Navigation, ScanLine, Upload } from "lucide-react";
import { toast } from "sonner";
import { AddressAutocomplete } from "./AddressAutocomplete";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { addLeadToPersonalRoute, addPersonalLeadReminder, correctImportedLeadAddress, extractScreenshotLead, importScreenshotLead } from "@/lib/screenshot-lead.functions";
import { emptyScreenshotLead, hasVerifiedDestination, localDateKey, SCREENSHOT_LEAD_FIELDS, type AddressVerification, type DuplicateLead, type ImportedLead, type ScreenshotLeadDraft, type ScreenshotLeadField, type ScreenshotLeadImportInput } from "@/lib/screenshot-lead";
import { devicePhoto, isNative } from "@/lib/mobile";
import type { SharedScreenshot } from "@/lib/share-intake";

const LABELS: Record<ScreenshotLeadField, string> = { name: "Name", phone: "Phone", email: "Email", address: "Service address", notes: "Job notes" };
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function readImage(file: File) {
  return new Promise<string>((resolve, reject) => {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return reject(new Error("Choose a PNG, JPEG or WebP screenshot"));
    if (file.size > MAX_IMAGE_BYTES) return reject(new Error("Screenshot is larger than 8 MB"));
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The screenshot could not be opened"));
    reader.readAsDataURL(file);
  });
}

export function ScreenshotLeadImporter({ companyId, open, onOpenChange, shared, onSharedHandled, onSaved }: {
  companyId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shared?: SharedScreenshot | null;
  onSharedHandled?: () => void;
  onSaved: (lead: ImportedLead) => void;
}) {
  const extract = useServerFn(extractScreenshotLead);
  const importLead = useServerFn(importScreenshotLead);
  const addRoute = useServerFn(addLeadToPersonalRoute);
  const addReminder = useServerFn(addPersonalLeadReminder);
  const correctAddress = useServerFn(correctImportedLeadAddress);
  const fileInput = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState("");
  const [imageName, setImageName] = useState("");
  const [fields, setFields] = useState<ScreenshotLeadDraft>(emptyScreenshotLead);
  const [uncertain, setUncertain] = useState<ScreenshotLeadField[]>([]);
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState<"read" | "save" | "route" | "next" | "reminder" | null>(null);
  const [error, setError] = useState("");
  const [importKey, setImportKey] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<DuplicateLead[]>([]);
  const [saved, setSaved] = useState<ImportedLead | null>(null);
  const [routeSaved, setRouteSaved] = useState(false);
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [verification, setVerification] = useState<AddressVerification>({ status: "missing" });
  const [reminderOpen, setReminderOpen] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const [reminderDate, setReminderDate] = useState(() => { const date = new Date(); date.setDate(date.getDate() + 1); return localDateKey(date); });
  const [reminderNote, setReminderNote] = useState("Follow up about the screenshot lead");

  const reset = () => {
    setImage(""); setImageName(""); setFields(emptyScreenshotLead()); setUncertain([]); setReviewing(false); setError(""); setImportKey(null); setDuplicates([]); setSaved(null); setRouteSaved(false); setLat(null); setLng(null); setVerification({ status: "missing" }); setReminderOpen(false);
  };
  useEffect(() => { if (open && !shared && !image && !saved) reset(); }, [open]);
  useEffect(() => {
    if (!open || !shared) return;
    reset(); setImage(shared.dataUrl); setImageName(shared.name || "Phone-shared screenshot"); onSharedHandled?.();
  }, [open, shared]);

  const choose = async (file?: File) => {
    if (!file) return;
    try { const dataUrl = await readImage(file); reset(); setImage(dataUrl); setImageName(file.name || "Pasted screenshot"); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The screenshot could not be opened"); }
  };
  const read = async () => {
    if (!image) return;
    setBusy("read"); setError("");
    try {
      const result = await extract({ data: { companyId, imageDataUrl: image } });
      setFields(result.fields); setUncertain(result.uncertain); setReviewing(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The screenshot could not be read"); }
    finally { setBusy(null); }
  };
  const update = (key: ScreenshotLeadField, value: string) => {
    setFields((current) => ({ ...current, [key]: value })); setImportKey(null); setDuplicates([]); setUncertain((current) => current.filter((field) => field !== key));
    if (key === "address") { setLat(null); setLng(null); setVerification(value.trim() ? { status: "unverified" } : { status: "missing" }); }
  };
  const save = async (resolution: ScreenshotLeadImportInput["resolution"] = null) => {
    if (!fields.name.trim()) { setError("Name is required. Other fields may remain blank."); return; }
    const key = importKey ?? crypto.randomUUID(); setImportKey(key); setBusy("save"); setError("");
    try {
      const result = await importLead({ data: { companyId, importKey: key, fields, lat, lng, addressVerification: verification, resolution } });
      if (result.status === "duplicates") { setDuplicates(result.duplicates); return; }
      setDuplicates([]); setSaved(result.lead); onSaved(result.lead);
      toast.success(result.action === "merged_missing" ? "Existing lead kept; only blank fields were filled" : result.action === "existing_request" ? "This import was already saved" : "Lead saved");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The lead could not be saved"); }
    finally { setBusy(null); }
  };
  const route = async (makeNext: boolean) => {
    if (!saved || !hasVerifiedDestination(saved)) return;
    setBusy(makeNext ? "next" : "route"); setError("");
    try {
      const result = await addRoute({ data: { companyId, leadId: saved.id, routeDate: localDateKey(), makeNext } });
      setRouteSaved(true);
      toast.success(result.fixedAppointment ? `Saved with the existing ${result.stop.fixed_time?.slice(0, 5)} appointment unchanged` : makeNext ? "Saved as your next flexible stop" : "Added to today's personal route");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The route stop could not be saved"); }
    finally { setBusy(null); }
  };
  const saveCorrection = async () => {
    if (!saved) return;
    setBusy("save"); setError("");
    try {
      const lead = await correctAddress({ data: { companyId, leadId: saved.id, address: fields.address, lat, lng, addressVerification: verification } });
      setSaved(lead); onSaved(lead); setCorrecting(false); setRouteSaved(false); toast.success("Corrected address saved");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The corrected address could not be saved"); }
    finally { setBusy(null); }
  };
  const remind = async () => {
    if (!saved) return;
    setBusy("reminder"); setError("");
    try { await addReminder({ data: { companyId, leadId: saved.id, dueDate: reminderDate, note: reminderNote } }); setReminderOpen(false); toast.success("Personal in-app reminder saved"); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The reminder could not be saved"); }
    finally { setBusy(null); }
  };
  const verified = verification.status === "verified" && lat !== null && lng !== null;

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[94dvh] w-[calc(100%-1rem)] max-w-2xl overflow-y-auto p-4 sm:p-6" onPaste={(event) => { const file = [...event.clipboardData.files].find((item) => item.type.startsWith("image/")); if (file) { event.preventDefault(); void choose(file); } }}>
      <DialogHeader><DialogTitle className="flex items-center gap-2"><ScanLine className="h-5 w-5" />Add lead from screenshot</DialogTitle><DialogDescription>Choose or paste a screenshot. Review every extracted field before anything is saved; missing details stay blank.</DialogDescription></DialogHeader>
      {!reviewing && !saved && <div className="grid gap-4">
        <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Choose lead screenshot" onChange={(event) => void choose(event.target.files?.[0])} />
        <button type="button" className="grid min-h-40 place-items-center rounded-lg border border-dashed border-border bg-muted/20 p-4 text-center hover:bg-muted/40" onClick={() => fileInput.current?.click()}>
          {image ? <img src={image} alt="Selected lead screenshot preview" className="max-h-72 max-w-full rounded-md object-contain" /> : <span><FileImage className="mx-auto mb-2 h-8 w-8 text-muted-foreground" /><span className="block text-sm font-semibold">Choose or paste a screenshot</span><span className="mt-1 block text-xs text-muted-foreground">PNG, JPEG or WebP · up to 8 MB</span></span>}
        </button>
        <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={() => fileInput.current?.click()}><Upload className="h-4 w-4" />{image ? "Choose another" : "Choose screenshot"}</Button>{isNative() && <Button type="button" variant="outline" onClick={() => void devicePhoto("photos").then(choose).catch((cause) => setError(cause instanceof Error ? cause.message : "Photo library unavailable"))}><Camera className="h-4 w-4" />Photo library</Button>}{image && <Button type="button" disabled={busy !== null} onClick={() => void read()}>{busy === "read" ? "Reading…" : "Read screenshot"}</Button>}</div>
        <p className="text-xs text-muted-foreground">The image is sent only for this private reading and is not saved in StormBuddy. Android shares can arrive here after the installed app is rebuilt; browser and iOS sharing use Choose screenshot or paste.</p>
      </div>}
      {reviewing && !saved && <div className="grid gap-3">
        <p className="rounded-md border border-border bg-muted/30 p-3 text-xs text-muted-foreground">Image text is untrusted and may be wrong. Correct it now. Blank fields are allowed except Name; no missing value is inferred.</p>
        {SCREENSHOT_LEAD_FIELDS.map((key) => <div key={key} className="grid gap-1.5"><div className="flex items-center gap-2"><Label htmlFor={`screenshot-${key}`}>{LABELS[key]}{key === "name" ? " *" : ""}</Label>{uncertain.includes(key) && <Badge variant="warning">Check reading</Badge>}</div>
          {key === "notes" ? <Textarea id={`screenshot-${key}`} rows={3} value={fields[key]} maxLength={4000} onChange={(event) => update(key, event.target.value)} /> : key === "address" ? <><AddressAutocomplete id={`screenshot-${key}`} value={fields[key]} onChange={(value) => update(key, value)} onPick={(suggestion) => {
            if (!Number.isFinite(suggestion.lat) || !Number.isFinite(suggestion.lng) || (suggestion.lat === 0 && suggestion.lng === 0)) { setVerification({ status: "unverified" }); setError("That address could not be mapped. Choose another suggestion or correct it before routing."); return; }
            setLat(suggestion.lat); setLng(suggestion.lng); setVerification({ status: "verified", source: suggestion.placeId ? "Google Places selection" : "Address suggestion" }); setImportKey(null); setError("");
          }} placeholder="Optional — select a suggestion to verify for routing" /><p className={`text-xs ${verified ? "text-kpi-green" : "text-muted-foreground"}`}>{verified ? "Mapped property selected. You can save or route this lead." : fields.address ? "Address is unverified. You can save the lead, but routing needs a mapped suggestion." : "No address is needed to save a partial lead."}</p></> : <Input id={`screenshot-${key}`} type={key === "email" ? "email" : key === "phone" ? "tel" : "text"} value={fields[key]} onChange={(event) => update(key, event.target.value)} />}
        </div>)}
        {verified && <div className="overflow-hidden rounded-md border border-border"><iframe title="Verified property pin" className="h-44 w-full" loading="lazy" referrerPolicy="no-referrer" src={`https://maps.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}&z=18&t=k&output=embed`} /></div>}
        {duplicates.length > 0 && <div role="alert" className="rounded-md border border-warning/40 bg-warning/10 p-3"><p className="text-sm font-semibold">Possible duplicate — choose explicitly</p><p className="mt-1 text-xs text-muted-foreground">Nothing was saved. Filling blanks preserves every existing value; creating separately confirms these are distinct leads.</p><div className="mt-3 space-y-3">{duplicates.map((duplicate) => <div key={duplicate.id} className="rounded-md border border-border bg-card p-3"><p className="text-sm font-medium">{duplicate.name || duplicate.id}</p><p className="text-xs text-muted-foreground">{duplicate.address || "No address"}{duplicate.phone ? ` · ${duplicate.phone}` : ""}</p><div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void save({ mode: "merge_missing", duplicateId: duplicate.id })}>Use existing & fill blanks</Button><Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void save({ mode: "create_separate", duplicateId: duplicate.id })}>Create separate lead</Button></div></div>)}</div></div>}
      </div>}
      {saved && <div className="grid gap-4"><p role="status" className="flex items-start gap-2 rounded-md border border-kpi-green/30 bg-kpi-green/10 p-3 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-kpi-green" /><span><strong>{saved.name}</strong> is saved as {saved.id}. {saved.address || "No address was provided; this partial lead is valid."}</span></p>
        {!hasVerifiedDestination(saved) && <div className="rounded-md border border-warning/40 bg-warning/10 p-3 text-sm"><p>Routing is unavailable until the address is corrected and a mapped property is selected. Your lead is still saved.</p><Button className="mt-2" size="sm" variant="outline" onClick={() => setCorrecting((current) => !current)}>{correcting ? "Cancel correction" : "Correct address"}</Button></div>}
        {correcting && <div className="grid gap-2 rounded-md border border-border p-3"><Label htmlFor="screenshot-correction">Service address</Label><AddressAutocomplete id="screenshot-correction" value={fields.address} onChange={(value) => update("address", value)} onPick={(suggestion) => {
          if (!Number.isFinite(suggestion.lat) || !Number.isFinite(suggestion.lng) || (suggestion.lat === 0 && suggestion.lng === 0)) { setVerification({ status: "unverified" }); setError("That address could not be mapped. Choose another suggestion."); return; }
          setLat(suggestion.lat); setLng(suggestion.lng); setVerification({ status: "verified", source: suggestion.placeId ? "Google Places selection" : "Address suggestion" }); setError("");
        }} /><p className="text-xs text-muted-foreground">Select a mapped suggestion to enable routing. Saving an unverified correction keeps routing disabled.</p>{correcting && <Button size="sm" disabled={busy !== null} onClick={() => void saveCorrection()}>{busy === "save" ? "Saving…" : "Save corrected address"}</Button>}</div>}
        <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!hasVerifiedDestination(saved) || busy !== null} onClick={() => void route(false)}><MapPin className="h-4 w-4" />{routeSaved ? "Saved in Today's Route" : "Add to Today's Route"}</Button><Button variant="outline" disabled={!hasVerifiedDestination(saved) || busy !== null} onClick={() => void route(true)}><Navigation className="h-4 w-4" />Make Next Stop</Button><Button variant="outline" disabled={busy !== null} onClick={() => setReminderOpen((current) => !current)}><BellPlus className="h-4 w-4" />Follow-up reminder</Button></div>
        {reminderOpen && <div className="grid gap-3 rounded-md border border-border p-3"><div><Label htmlFor="screenshot-reminder-date">Follow-up date</Label><Input id="screenshot-reminder-date" type="date" value={reminderDate} onChange={(event) => setReminderDate(event.target.value)} /></div><div><Label htmlFor="screenshot-reminder-note">Reminder</Label><Input id="screenshot-reminder-note" value={reminderNote} maxLength={500} onChange={(event) => setReminderNote(event.target.value)} /></div><Button disabled={busy !== null || !reminderDate} onClick={() => void remind()}>{busy === "reminder" ? "Saving…" : "Save in-app reminder"}</Button><p className="text-xs text-muted-foreground">Appears in your Daily Plan. No text, email or push notification is sent.</p></div>}
        <Link to="/dashboard/leads/$leadId" params={{ leadId: saved.id }} className="text-sm font-semibold text-primary hover:underline" onClick={() => onOpenChange(false)}>Open saved lead</Link>
      </div>}
      {error && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      {!saved && <DialogFooter>{reviewing ? <><Button variant="ghost" disabled={busy !== null} onClick={() => { setReviewing(false); setDuplicates([]); }}>Back to image</Button><Button variant="hero" disabled={busy !== null || !fields.name.trim()} onClick={() => void save()}>{busy === "save" ? "Saving…" : "Save lead"}</Button></> : <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>}</DialogFooter>}
    </DialogContent>
  </Dialog>;
}

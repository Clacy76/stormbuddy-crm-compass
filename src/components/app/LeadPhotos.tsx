import { useEffect, useMemo, useState } from "react";
import { Camera, FolderPlus, PenLine, RotateCw, Trash2, ZoomIn } from "lucide-react";
import { PhotoEditor } from "@/components/app/PhotoEditor";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {devicePhoto,requireConnection,shareDocument} from '@/lib/mobile';

interface Photo { id: string; path: string; name: string; folder: string; created_at: string }
const DEFAULT_FOLDERS = ["General", "Before", "Damage", "During", "After"];

async function rotate(url: string): Promise<Blob> {
  const img = new Image(); img.crossOrigin = "anonymous"; img.src = url; await img.decode();
  const c = document.createElement("canvas"); c.width = img.height; c.height = img.width;
  const ctx = c.getContext("2d")!; ctx.translate(c.width / 2, c.height / 2); ctx.rotate(Math.PI / 2); ctx.drawImage(img, -img.width / 2, -img.height / 2);
  return new Promise((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error("rotate"))), "image/jpeg", 0.9));
}

/** Named photos in folders for one lead: add, rename, move, rotate, delete. */
export function LeadPhotos({ companyId, leadId, canEdit, onCount }: { companyId: string; leadId: string; canEdit: boolean; onCount?: (n: number) => void }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [folder, setFolder] = useState("All");
  const [extra, setExtra] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<Photo | null>(null);
  const [editing, setEditing] = useState<Photo | null>(null);

  const load = async () => {
    const { data } = await supabase.from("lead_photos").select("id,path,name,folder,created_at").eq("company_id", companyId).eq("lead_rec_id", leadId).not("folder", "in", "(Contracts,Insurance,Permits,Invoices,Warranty,Other)").order("created_at", { ascending: false });
    const list = (data ?? []) as Photo[];
    setPhotos(list); onCount?.(list.length);
    if (list.length) {
      const { data: s } = await supabase.storage.from("field-photos").createSignedUrls(list.map((p) => p.path), 3600);
      setUrls(Object.fromEntries((s ?? []).flatMap((x) => (x.signedUrl && x.path ? [[x.path, x.signedUrl] as const] : []))));
    }
  };
  useEffect(() => { void load(); }, [companyId, leadId]);

  const folders = useMemo(() => Array.from(new Set([...DEFAULT_FOLDERS, ...extra, ...photos.map((p) => p.folder)])), [photos, extra]);
  const shown = folder === "All" ? photos : photos.filter((p) => p.folder === folder);

  const add = async (files: FileList | File[] | null) => {
    if (!files?.length) return;
    try{requireConnection();if(!canEdit)throw new Error('Photo editing permission required');}catch(e){toast.error(e instanceof Error?e.message:'Upload unavailable');return;}
    setBusy(true);
    const target = folder === "All" ? "General" : folder;
    let n = 0;
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("image/")) continue;
      const path = `${companyId}/lead-${leadId}/${crypto.randomUUID()}.${file.name.split(".").pop()?.toLowerCase() || "jpg"}`;
      const { error } = await supabase.storage.from("field-photos").upload(path, file, { contentType: file.type });
      if (error) continue;
      const { error: e2 } = await supabase.from("lead_photos").insert({ company_id: companyId, lead_rec_id: leadId, path, folder: target, name: file.name.replace(/\.[^.]+$/, "") });
      if (!e2) n++;else await supabase.storage.from('field-photos').remove([path]);
    }
    setBusy(false);
    n ? toast.success(`${n} photo${n > 1 ? "s" : ""} added to ${target}`) : toast.error("No photos were added");
    void load();
  };
  const patch = async (p: Photo, change: Partial<Photo>) => {
    const { error } = await supabase.from("lead_photos").update({ ...change, updated_at: new Date().toISOString() }).eq("id", p.id);
    if (error) { toast.error("Couldn't save"); return; }
    setPhotos((list) => list.map((x) => (x.id === p.id ? { ...x, ...change } : x)));
    setOpen((o) => (o && o.id === p.id ? { ...o, ...change } : o));
  };
  const turn = async (p: Photo) => {
    const url = urls[p.path]; if (!url) return;
    setBusy(true);
    try {
      const blob = await rotate(url);
      const path = `${companyId}/lead-${leadId}/${crypto.randomUUID()}.jpg`;
      const { error } = await supabase.storage.from("field-photos").upload(path, blob, { contentType: "image/jpeg" });
      if (error) throw error;
      await supabase.from("lead_photos").update({ path, updated_at: new Date().toISOString() }).eq("id", p.id);
      await supabase.storage.from("field-photos").remove([p.path]);
      setOpen(null); await load();
    } catch { toast.error("Couldn't rotate this photo"); }
    setBusy(false);
  };
  /** Saves a marked-up copy next to the original; the original photo is never overwritten. */
  const saveCopy = async (p: Photo, blob: Blob) => {
    const path = `${companyId}/lead-${leadId}/${crypto.randomUUID()}.jpg`;
    const { error } = await supabase.storage.from("field-photos").upload(path, blob, { contentType: "image/jpeg" });
    if (error) { toast.error("Couldn't save the marked-up photo"); return; }
    const { error: e2 } = await supabase.from("lead_photos").insert({ company_id: companyId, lead_rec_id: leadId, path, folder: p.folder, name: `${p.name || "Photo"} (marked up)` });
    if (e2) { await supabase.storage.from("field-photos").remove([path]); toast.error("Couldn't save the marked-up photo"); return; }
    toast.success("Marked-up copy saved; the original is unchanged");
    setEditing(null); setOpen(null); await load();
  };
  const remove = async (p: Photo) => {
    if (!confirm(`Delete "${p.name || "this photo"}"?`)) return;
    await supabase.from("lead_photos").delete().eq("id", p.id);
    await supabase.storage.from("field-photos").remove([p.path]);
    setOpen(null); void load();
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        {["All", ...folders].map((f) => {
          const n = f === "All" ? photos.length : photos.filter((p) => p.folder === f).length;
          return <button key={f} onClick={() => setFolder(f)} className={`rounded-full px-3 py-1 text-xs font-medium ${folder === f ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{f} ({n})</button>;
        })}
        {canEdit && <button className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-3 py-1 text-xs" onClick={() => { const n = prompt("New folder name")?.trim(); if (n) { setExtra((e) => [...e, n]); setFolder(n); } }}><FolderPlus className="h-3 w-3" /> New folder</button>}
        {canEdit && <label className={`ml-auto inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground ${busy ? "opacity-60" : ""}`}>
          <Camera className="h-4 w-4" />{busy ? "Working…" : `Add photos${folder !== "All" ? ` to ${folder}` : ""}`}
          <input type="file" accept="image/*" multiple className="sr-only" disabled={busy} onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
        </label>}
        {canEdit&&<Button size="sm" variant="outline" disabled={busy} onClick={async()=>{try{await add([await devicePhoto('camera')]);}catch(e){toast.error(e instanceof Error?e.message:'Camera unavailable');}}}><Camera/>Take photo</Button>}
        {canEdit&&<Button size="sm" variant="outline" disabled={busy} onClick={async()=>{try{await add([await devicePhoto('photos')]);}catch(e){toast.error(e instanceof Error?e.message:'Photo library unavailable');}}}>Device photos</Button>}
      </div>
      {shown.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No photos in {folder === "All" ? "this lead" : folder} yet.</p> : (
        <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {shown.map((p) => (
            <li key={p.id}>
              <button className="block w-full" onClick={() => setOpen(p)}>{urls[p.path] ? <img src={urls[p.path]} alt={p.name || "Lead photo"} className="aspect-square w-full rounded object-cover" /> : <div className="aspect-square w-full rounded bg-muted" />}</button>
              <p className="mt-1 truncate text-xs font-medium">{p.name || "Untitled"}</p>
              <p className="text-[11px] text-muted-foreground">{p.folder}</p>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/60 p-4" onClick={() => setOpen(null)}>
          <div className="w-full max-w-2xl rounded-lg bg-card p-4" onClick={(e) => e.stopPropagation()}>
            {urls[open.path] && <button className="block w-full" title="Open to zoom and mark up" onClick={() => setEditing(open)}><img src={urls[open.path]} alt={open.name} className="max-h-[60vh] w-full cursor-zoom-in rounded object-contain" /></button>}
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <label className="text-xs">Name<Input disabled={!canEdit} defaultValue={open.name} key={open.id + open.name} onBlur={(e) => e.target.value !== open.name && patch(open, { name: e.target.value })} /></label>
              <label className="text-xs">Folder
                <select disabled={!canEdit} className="mt-0.5 block h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={open.folder} onChange={(e) => { const v = e.target.value === "__new" ? prompt("New folder name")?.trim() : e.target.value; if (v) { setExtra((x) => [...x, v]); void patch(open, { folder: v }); } }}>
                  {folders.map((f) => <option key={f}>{f}</option>)}<option value="__new">+ New folder…</option>
                </select>
              </label>
            </div>
            <div className="mt-3 flex flex-wrap justify-between gap-2">
              {urls[open.path]&&<Button size="sm" variant="outline" onClick={async()=>{try{const r=await fetch(urls[open.path]??'');if(!r.ok)throw new Error();await shareDocument(await r.blob(),`${open.name||'photo'}.jpg`);}catch{toast.error('Could not share this photo');}}}>Share photo</Button>}
              {canEdit ? <div className="flex flex-wrap gap-2"><Button size="sm" disabled={!urls[open.path]} onClick={() => setEditing(open)}><PenLine /> Edit & mark up</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => turn(open)}><RotateCw /> Rotate</Button><Button size="sm" variant="outline" onClick={() => remove(open)}><Trash2 /> Delete</Button></div> : <span />}
              <div className="flex gap-2">{!canEdit && urls[open.path] && <Button size="sm" variant="outline" onClick={() => setEditing(open)}><ZoomIn /> Zoom</Button>}<Button size="sm" onClick={() => setOpen(null)}>Done</Button></div>
            </div>
          </div>
        </div>
      )}
      {editing && urls[editing.path] && <PhotoEditor src={urls[editing.path]!} name={editing.name || "photo"} onCancel={() => setEditing(null)} onSave={canEdit ? (b) => saveCopy(editing, b) : undefined} />}
    </div>
  );
}

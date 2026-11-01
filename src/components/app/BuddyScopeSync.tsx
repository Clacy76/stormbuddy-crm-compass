import { useEffect, useState } from "react";
import { Camera, Copy, KeyRound, Link2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { usePerms } from "@/lib/dash-role";
import { hashKey } from "@/lib/field-intake";

interface Upload { id: string; address: string; lead_rec_id: string | null; photos: string[]; measurements: Record<string, unknown>; estimate_total: number | null; report_url: string | null; created_at: string }
interface Key { id: string; key_hint: string; created_at: string; last_used_at: string | null }

const ENDPOINT = "https://project--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app/api/public/buddyscope/intake";

export function BuddyScopeSync() {
  const { active } = useCompany();
  const perms = usePerms();
  const canManage = perms("integrations", "manage") !== "none";
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [keys, setKeys] = useState<Key[]>([]);
  const [newKey, setNewKey] = useState<string | null>(null);

  const load = async () => {
    const { data } = await supabase.from("field_uploads").select("id,address,lead_rec_id,photos,measurements,estimate_total,report_url,created_at").eq("company_id", active.companyId).order("created_at", { ascending: false }).limit(20);
    const list = (data ?? []) as Upload[];
    setUploads(list);
    const paths = list.flatMap((u) => u.photos.slice(0, 4));
    if (paths.length) {
      const { data: signed } = await supabase.storage.from("field-photos").createSignedUrls(paths, 3600);
      setUrls(Object.fromEntries((signed ?? []).flatMap((s) => (s.signedUrl && s.path ? [[s.path, s.signedUrl] as const] : []))));
    }
    if (canManage) {
      const { data: k } = await supabase.from("integration_keys").select("id,key_hint,created_at,last_used_at").eq("company_id", active.companyId).eq("kind", "buddyscope").is("revoked_at", null);
      setKeys((k ?? []) as Key[]);
    }
  };
  useEffect(() => { void load(); }, [active.companyId, canManage]);

  const createKey = async () => {
    const raw = "sbk_" + Array.from(crypto.getRandomValues(new Uint8Array(24))).map((b) => b.toString(16).padStart(2, "0")).join("");
    const { error } = await supabase.from("integration_keys").insert({ company_id: active.companyId, kind: "buddyscope", key_hash: await hashKey(raw), key_hint: raw.slice(-4) });
    if (error) { toast.error("Couldn't create the key"); return; }
    setNewKey(raw);
    void load();
  };
  const revoke = async (id: string) => {
    await supabase.from("integration_keys").update({ revoked_at: new Date().toISOString() }).eq("id", id);
    void load();
  };

  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-ink"><Camera className="h-4 w-4" /> From the Buddy Scope app</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Photos and measurements taken in the Buddy Scope phone app land here and attach to the lead with the same address.</p>
        </div>
        {canManage && <button onClick={createKey} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"><KeyRound className="h-4 w-4" /> New connection key</button>}
      </div>

      {canManage && newKey && (
        <div className="mt-3 rounded-md border border-primary bg-primary/5 p-3 text-sm">
          <p className="font-semibold text-ink">Copy this key into Buddy Scope now — it won't be shown again.</p>
          <div className="mt-2 flex items-center gap-2"><code className="break-all rounded bg-muted px-2 py-1 text-xs">{newKey}</code>
            <button onClick={() => { void navigator.clipboard.writeText(newKey); toast.success("Copied"); }} aria-label="Copy key"><Copy className="h-4 w-4" /></button></div>
          <p className="mt-2 text-xs text-muted-foreground">Sends to: <code>{ENDPOINT}</code></p>
        </div>
      )}
      {canManage && keys.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
          {keys.map((k) => <li key={k.id} className="rounded-full bg-muted px-2.5 py-1">Key …{k.key_hint} · {k.last_used_at ? `last used ${new Date(k.last_used_at).toLocaleDateString()}` : "not used yet"} <button className="ml-1 underline" onClick={() => revoke(k.id)}>Turn off</button></li>)}
        </ul>
      )}

      {uploads.length === 0 ? (
        <p className="mt-3 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">Nothing received from the Buddy Scope app yet.</p>
      ) : (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {uploads.map((u) => (
            <li key={u.id} className="rounded-md border border-border p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-ink">{u.address}</p>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${u.lead_rec_id ? "bg-primary/10 text-ink-primary" : "bg-muted text-muted-foreground"}`}>{u.lead_rec_id ? <><Link2 className="mr-1 inline h-3 w-3" />On lead</> : "No matching lead"}</span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {new Date(u.created_at).toLocaleString()} · {u.photos.length} photos
                {Object.entries(u.measurements).slice(0, 3).map(([k, v]) => ` · ${k}: ${String(v)}`).join("")}
                {u.estimate_total != null && ` · estimate $${u.estimate_total.toLocaleString()}`}
              </p>
              {u.photos.length > 0 && <div className="mt-2 flex gap-1.5">{u.photos.slice(0, 4).map((p) => urls[p] && <img key={p} src={urls[p]} alt={`Roof photo at ${u.address}`} className="h-16 w-16 rounded object-cover" />)}</div>}
              {u.report_url && <a href={u.report_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-medium text-ink-primary underline">Open report</a>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

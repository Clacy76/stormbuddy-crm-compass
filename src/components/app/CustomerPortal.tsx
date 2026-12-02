import { useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Copy, Eye, EyeOff, ShieldCheck, Share2, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { normalizeRoadmap, setCurrent, type RoadmapStage, type RoadmapUpdate } from "@/lib/roadmap";
import { PropertyMonitoring } from "@/components/app/PropertyMonitoring";
import { HarborSyncPanel } from "@/components/app/HarborSyncPanel";
import { HarborInvite } from "@/components/app/HarborInvite";

type Link = { id: string; email: string; accepted_at: string | null; revoked_at: string | null; expires_at: string; created_at: string };
type Photo = { id: string; path: string; name: string; folder: string };
type Shared = { id: string; path: string; name: string; category: string; from_homeowner: boolean; created_at: string };

/** StormBuddy side of HarborShield 360: invite the homeowner, run their roadmap, choose what they see. */
export function CustomerPortal({ companyId, leadId, label, address, email, canEdit }: { companyId: string; leadId: string; label: string; address: string; email?: string; canEdit: boolean }) {
  const [links, setLinks] = useState<Link[]>([]);
  const [stages, setStages] = useState<RoadmapStage[]>(normalizeRoadmap([]));
  const [updates, setUpdates] = useState<RoadmapUpdate[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [shared, setShared] = useState<Shared[]>([]);
  const [inviteEmail, setInviteEmail] = useState(email ?? "");
  const [inviteUrl, setInviteUrl] = useState("");
  const [note, setNote] = useState("");
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [roadmapOpen, setRoadmapOpen] = useState(false);
  const [open, setOpen] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    const [l, r, p, s] = await Promise.all([
      supabase.from("homeowner_links").select("id,email,accepted_at,revoked_at,expires_at,created_at").eq("company_id", companyId).eq("lead_rec_id", leadId).order("created_at", { ascending: false }),
      supabase.from("project_roadmaps").select("stages,updates").eq("company_id", companyId).eq("lead_rec_id", leadId).maybeSingle(),
      supabase.from("lead_photos").select("id,path,name,folder").eq("company_id", companyId).eq("lead_rec_id", leadId).order("created_at", { ascending: false }),
      supabase.from("shared_items").select("id,path,name,category,from_homeowner,created_at").eq("company_id", companyId).eq("lead_rec_id", leadId).order("created_at", { ascending: false }),
    ]);
    setLinks((l.data ?? []) as Link[]);
    setStages(normalizeRoadmap(r.data?.stages));
    setUpdates(Array.isArray(r.data?.updates) ? (r.data!.updates as unknown as RoadmapUpdate[]) : []);
    setPhotos((p.data ?? []) as Photo[]);
    setShared((s.data ?? []) as Shared[]);
    const fromHome = (s.data ?? []).filter((x) => x.from_homeowner).map((x) => x.path);
    if (fromHome.length) {
      const { data } = await supabase.storage.from("field-photos").createSignedUrls(fromHome, 3600);
      setUrls(Object.fromEntries((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path!, d.signedUrl as string])));
    }
  }, [companyId, leadId]);
  useEffect(() => { void load(); }, [load]);

  const save = async (next: RoadmapStage[], nextUpdates = updates) => {
    setStages(next); setUpdates(nextUpdates);
    const { error } = await supabase.from("project_roadmaps").upsert({ company_id: companyId, lead_rec_id: leadId, stages: next as unknown as NonNullable<Json>, updates: nextUpdates as unknown as NonNullable<Json>, updated_at: new Date().toISOString() });
    if (error) toast.error("Couldn't save the roadmap"); else toast.success("Homeowner roadmap updated");
  };

  const invite = async () => {
    const { data, error } = await supabase.rpc("create_homeowner_invite", { _company: companyId, _lead: leadId, _email: inviteEmail, _label: label, _address: address });
    if (error || !data) { toast.error(error?.message ?? "Couldn't create the invite"); return; }
    const url = `${window.location.origin}/join/${data}`;
    setInviteUrl(url);
    await navigator.clipboard?.writeText(url).catch(() => {});
    toast.success("Storm Buddy project page link copied. It is not a HarborShield 360 link");
    void load();
  };

  const revoke = async (id: string) => {
    const { error } = await supabase.from("homeowner_links").update({ revoked_at: new Date().toISOString() }).eq("id", id);
    if (error) { toast.error("Couldn't remove homeowner access"); return; }
    toast.success("Homeowner access removed"); void load();
  };

  const toggleShare = async (p: Photo) => {
    const s = shared.find((x) => x.path === p.path && !x.from_homeowner);
    if (s) await supabase.from("shared_items").delete().eq("id", s.id);
    else await supabase.from("shared_items").insert({ company_id: companyId, lead_rec_id: leadId, kind: "photo", ref_id: p.id, path: p.path, name: p.name, category: p.folder });
    void load();
  };

  const active = links.find((l) => !l.revoked_at);
  const fromHomeowner = shared.filter((s) => s.from_homeowner);
  // Slim bar until there is something to show; the homeowner can click to open it either way.
  const expanded = open ?? (!!active || inviteUrl !== "" || shared.length > 0 || photos.length > 0);
  const summary = !active && photos.length === 0 && shared.length === 0
    ? "Nothing shared yet — invite the homeowner to open this"
    : `${active ? (active.accepted_at ? "Connected" : "Invited") : "Not connected"} · ${photos.length} photo${photos.length === 1 ? "" : "s"} · ${shared.length} shared`;

  return (
    <Card className="space-y-4 p-4">
      <button type="button" aria-expanded={expanded} onClick={() => setOpen(!expanded)} className="flex w-full flex-wrap items-center gap-2 text-left">
        <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${expanded ? "rotate-180" : ""}`} />
        <span className="flex items-center gap-2 font-display text-sm font-bold text-ink"><ShieldCheck className="h-4 w-4" /> HarborShield 360 customer portal</span>
        {active ? <Badge variant={active.accepted_at ? "success" : "secondary"}>{active.accepted_at ? `Connected · ${active.email}` : `Invited · ${active.email}`}</Badge> : <Badge variant="secondary">Not connected</Badge>}
        {!expanded && <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{summary}</span>}
      </button>
      {expanded && (<>
      <p className="text-xs text-muted-foreground">The homeowner sees only the stages, photos and files you share here. Prices, notes, pay and other customers are never shown.</p>
      <PropertyMonitoring companyId={companyId} leadId={leadId} canEdit={canEdit} />
      <HarborSyncPanel companyId={companyId} leadId={leadId} canEdit={canEdit} />

      <HarborInvite companyId={companyId} leadId={leadId} label={label} address={address} email={inviteEmail} onEmailChange={setInviteEmail} canEdit={canEdit} onChanged={load} />

      {canEdit && (
        <div className="space-y-2 rounded-md border border-dashed border-border p-3">
          <p className="text-xs text-muted-foreground"><span className="font-semibold text-foreground">Storm Buddy project page (not the HarborShield 360 app).</span> This older link opens Storm Buddy sign-in and the project page inside this CRM. No email is sent with it.</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={invite} disabled={!inviteEmail.includes("@")}><Share2 />{active ? "Create a new Storm Buddy page link" : "Create Storm Buddy page link"}</Button>
            {active && <Button size="sm" variant="outline" onClick={() => revoke(active.id)}>Remove access</Button>}
            {inviteUrl && <Button size="sm" variant="ghost" onClick={() => navigator.clipboard?.writeText(inviteUrl)}><Copy />Copy Storm Buddy page link</Button>}
          </div>
          {inviteUrl && <p className="break-all rounded bg-muted p-2 text-xs">{inviteUrl} <span className="text-muted-foreground">· Storm Buddy sign-in link · expires in 14 days, works only for {inviteEmail}</span></p>}
        </div>
      )}

      <div>
        <button type="button" aria-expanded={roadmapOpen} onClick={() => setRoadmapOpen((v) => !v)} className="flex w-full flex-wrap items-center gap-2 text-left">
          <ChevronRight className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${roadmapOpen ? "rotate-90" : ""}`} />
          <span className="text-sm font-semibold">Homeowner roadmap</span>
          <Badge variant="secondary">{stages.filter((s) => s.status === "done").length} of {stages.length} done</Badge>
          {!roadmapOpen && <span className="min-w-0 truncate text-xs text-muted-foreground">{(() => { const c = stages.find((s) => s.status === "current"); return c ? `Now: ${c.label}` : stages.every((s) => s.status === "done") ? "Complete" : ""; })()}</span>}
        </button>
        {roadmapOpen && (
          <>
            <ol className="mt-2 space-y-1">
              {stages.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-2 rounded border border-border p-2 text-sm">
                  <span className={`min-w-0 flex-1 ${s.status === "skipped" ? "text-muted-foreground line-through" : ""}`}>{s.label}{s.date && <span className="text-xs text-muted-foreground"> · {s.date}</span>}</span>
                  <Badge variant={s.status === "done" ? "success" : s.status === "current" ? "info" : "secondary"}>{s.status}</Badge>
                  {canEdit && <>
                    <Button size="sm" variant="outline" disabled={s.status === "current"} onClick={() => save(setCurrent(stages, s.id))}>Set current</Button>
                    <Button size="sm" variant="ghost" onClick={() => save(stages.map((x) => x.id === s.id ? { ...x, status: x.status === "skipped" ? "upcoming" : "skipped" } : x))}>{s.status === "skipped" ? "Un-skip" : "Skip"}</Button>
                    <Button size="sm" variant="ghost" aria-label={s.visible ? "Hide from homeowner" : "Show to homeowner"} onClick={() => save(stages.map((x) => x.id === s.id ? { ...x, visible: !x.visible } : x))}>{s.visible ? <Eye /> : <EyeOff />}</Button>
                  </>}
                </li>
              ))}
            </ol>
            {canEdit && (
              <div className="mt-2 flex gap-2">
                <Textarea aria-label="Update for the homeowner" rows={2} placeholder="Short update the homeowner will see, e.g. 'Shingles arrive Thursday.'" value={note} onChange={(e) => setNote(e.target.value)} />
                <Button size="sm" disabled={!note.trim()} onClick={() => { void save(stages, [{ at: new Date().toISOString(), text: note.trim().slice(0, 500) }, ...updates].slice(0, 50)); setNote(""); }}>Post</Button>
              </div>
            )}
            {updates.length > 0 && <ul className="mt-2 space-y-1 text-xs">{updates.slice(0, 5).map((u, i) => <li key={i}><span className="text-muted-foreground">{new Date(u.at).toLocaleDateString()}</span> · {u.text}</li>)}</ul>}
          </>
        )}
      </div>

      <div>
        <h3 className="text-sm font-semibold">Share photos & files with the homeowner</h3>
        {photos.length === 0 ? <p className="mt-1 text-xs text-muted-foreground">No photos or files on this lead yet.</p> : (
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
            {photos.map((p) => {
              const on = shared.some((x) => x.path === p.path && !x.from_homeowner);
              return <li key={p.id} className="flex items-center justify-between gap-2 rounded border border-border p-2 text-sm"><span className="truncate">{p.name || "Photo"} <span className="text-xs text-muted-foreground">· {p.folder}</span></span>{canEdit ? <Button size="sm" variant={on ? "default" : "outline"} onClick={() => toggleShare(p)}>{on ? "Shared" : "Share"}</Button> : on && <Badge>Shared</Badge>}</li>;
            })}
          </ul>
        )}
      </div>

      <div>
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Upload className="h-4 w-4" />From the homeowner ({fromHomeowner.length})</h3>
        {fromHomeowner.length === 0 ? <p className="mt-1 text-xs text-muted-foreground">Insurance papers and photos the homeowner uploads in HarborShield 360 show up here.</p> : (
          <ul className="mt-2 space-y-1 text-sm">{fromHomeowner.map((f) => <li key={f.id}><a className="text-ink-primary underline" href={urls[f.path]} target="_blank" rel="noreferrer">{f.name}</a> <span className="text-xs text-muted-foreground">· {f.category} · {new Date(f.created_at).toLocaleString()}</span></li>)}</ul>
        )}
      </div>
      </>)}
    </Card>
  );
}

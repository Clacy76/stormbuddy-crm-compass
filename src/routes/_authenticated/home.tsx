import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, CloudSun, FileText, Home as HomeIcon, ImageIcon, LogOut, ShieldCheck, Upload } from "lucide-react";
import { toast, Toaster } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RoomChat } from "@/components/app/RoomChat";
import { PropertyMonitoring } from "@/components/app/PropertyMonitoring";
import { customerProgress, customerStages, normalizeRoadmap, type RoadmapStage, type RoadmapUpdate } from "@/lib/roadmap";
import { clearOpenRoomUnread, readTimeByRoom } from "@/lib/communications";

export const Route = createFileRoute("/_authenticated/home")({
  head: () => ({ meta: [
    { title: "My home · HarborShield 360" },
    { name: "description", content: "Your properties, project progress, photos and documents in one place." },
    { property: "og:title", content: "My home · HarborShield 360" },
    { property: "og:description", content: "Your properties, project progress, photos and documents in one place." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: HomeDashboard,
});

type Project = { company_id: string; lead_rec_id: string; label: string; address: string; company: string };
type Item = { id: string; path: string; name: string; category: string; from_homeowner: boolean; created_at: string; url?: string };

const UPLOAD_TYPES = ["Insurance", "Claim", "Adjuster", "Damage photos", "Signed forms", "Other"];

function HomeDashboard() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [sel, setSel] = useState(0);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      const { data } = await supabase.from("homeowner_links").select("company_id,lead_rec_id,label,address,company_name").eq("homeowner_id", u.user.id).is("revoked_at", null).not("accepted_at", "is", null);
      setProjects((data ?? []).map((d) => ({ company_id: d.company_id, lead_rec_id: d.lead_rec_id, label: d.label, address: d.address, company: d.company_name || "Your contractor" })));
    })();
  }, []);

  const [rooms, setRooms] = useState<{ id: string; company_id: string; name: string; kind: string; role: string; unread: boolean; me: string }[]>([]);
  const [openRoom, setOpenRoom] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      // Make sure each connected project has its customer chat.
      const { data: links } = await supabase.from("homeowner_links").select("company_id,lead_rec_id").eq("homeowner_id", u.user.id).is("revoked_at", null).not("accepted_at", "is", null);
      for (const l of links ?? []) await supabase.rpc("ensure_direct_room", { _company: l.company_id, _lead: l.lead_rec_id });
      const [{ data: mem }, { data: reads }] = await Promise.all([
        supabase.from("room_members").select("room_id,role,display_name,project_rooms(id,company_id,name,kind)").eq("user_id", u.user.id).is("revoked_at", null).not("joined_at", "is", null),
        supabase.from("room_reads").select("room_id,last_read_at").eq("user_id", u.user.id),
      ]);
      const readTimes = readTimeByRoom(reads ?? []);
      const out = [];
      for (const m of mem ?? []) {
        const r = m.project_rooms as { id: string; company_id: string; name: string; kind: string } | null;
        if (!r) continue;
        const { count } = await supabase.from("room_messages").select("id", { count: "exact", head: true }).eq("room_id", r.id).gt("created_at", readTimes.get(r.id) ?? "1970-01-01T00:00:00.000Z").neq("author_id", u.user.id);
        out.push({ ...r, role: m.role, unread: !!count, me: m.display_name || u.user.email || "Me" });
      }
      setRooms(out);
    })();
  }, []);
  const signOut = async () => { await supabase.auth.signOut(); navigate({ to: "/auth", replace: true }); };
  const p = projects?.[sel];

  return (
    <div className="theme-harbor min-h-screen bg-background text-foreground">
      <Toaster richColors />
      <header className="flex items-center justify-between border-b border-border bg-card px-4 py-3">
        <p className="flex items-center gap-2 text-lg font-extrabold"><ShieldCheck className="h-6 w-6 text-ink-primary" />HarborShield 360</p>
        <Button variant="ghost" size="sm" onClick={signOut}><LogOut />Sign out</Button>
      </header>
      <main className="mx-auto max-w-5xl space-y-5 p-4">
        {rooms.length > 0 && (
          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="text-lg font-bold">My messages</h2>
            <div className="mt-2 flex flex-wrap gap-2">{rooms.map((r) => <Button key={r.id} size="sm" variant={openRoom === r.id ? "default" : "outline"} onClick={() => { setOpenRoom(r.id); setRooms((current) => clearOpenRoomUnread(current, r.id)); }}>{r.kind === "direct" ? "Chat with your contractor" : r.name}{r.unread && <Badge className="ml-1">New</Badge>}</Button>)}</div>
            {(() => { const r = rooms.find((x) => x.id === openRoom); return r ? <div className="mt-3"><RoomChat key={r.id} roomId={r.id} companyId={r.company_id} side={r.role === "homeowner" ? "homeowner" : "guest"} myName={r.me} /></div> : null; })()}
          </section>
        )}
        {projects === null ? <p className="text-sm text-muted-foreground">Loading…</p> : projects.length === 0 ? (
          <section className="rounded-xl border border-border bg-card p-6 text-center">
            <h1 className="text-2xl font-extrabold">Welcome to HarborShield 360</h1>
            <p className="mt-2 text-sm text-muted-foreground">No projects yet. When your contractor invites you, your project shows up here.</p>
          </section>
        ) : <>
          <section>
            <h1 className="text-2xl font-extrabold">My properties</h1>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((x, i) => (
                <button key={`${x.company_id}:${x.lead_rec_id}`} onClick={() => setSel(i)} className={`rounded-lg border p-4 text-left ${i === sel ? "border-primary ring-1 ring-primary" : "border-border"} bg-card`}>
                  <p className="flex items-center gap-2 font-semibold"><HomeIcon className="h-4 w-4" />{x.address || x.label}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Roofing project with {x.company}</p>
                </button>
              ))}
            </div>
          </section>
          {p && <ProjectView key={`${p.company_id}:${p.lead_rec_id}`} project={p} />}
        </>}
      </main>
    </div>
  );
}

function ProjectView({ project }: { project: Project }) {
  const [stages, setStages] = useState<RoadmapStage[]>([]);
  const [updates, setUpdates] = useState<RoadmapUpdate[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [category, setCategory] = useState(UPLOAD_TYPES[0]!);
  const [busy, setBusy] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { company_id: c, lead_rec_id: l } = project;

  const load = useCallback(async () => {
    const [r, s] = await Promise.all([
      supabase.from("project_roadmaps").select("stages,updates").eq("company_id", c).eq("lead_rec_id", l).maybeSingle(),
      supabase.from("shared_items").select("id,path,name,category,from_homeowner,created_at").eq("company_id", c).eq("lead_rec_id", l).order("created_at", { ascending: false }),
    ]);
    setStages(customerStages(normalizeRoadmap(r.data?.stages)));
    setUpdates(Array.isArray(r.data?.updates) ? (r.data!.updates as unknown as RoadmapUpdate[]) : []);
    const list = (s.data ?? []) as Item[];
    if (list.length) {
      const { data } = await supabase.storage.from("field-photos").createSignedUrls(list.map((x) => x.path), 600);
      const m = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
      list.forEach((x) => { const u = m.get(x.path); if (u) x.url = u; });
    }
    setItems(list);
  }, [c, l]);
  useEffect(() => { void load(); }, [load]);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    for (const f of Array.from(files)) {
      if (f.size > 20 * 1024 * 1024) { toast.error(`${f.name} is over 20 MB`); continue; }
      if (!/^(image\/|application\/pdf)/.test(f.type)) { toast.error(`${f.name}: only photos and PDFs`); continue; }
      const path = `${c}/homeowner/${l}/${crypto.randomUUID()}-${f.name.replace(/[^\w.-]+/g, "_")}`;
      const up = await supabase.storage.from("field-photos").upload(path, f, { contentType: f.type });
      if (up.error) { toast.error(`Couldn't upload ${f.name}`); continue; }
      const ins = await supabase.from("shared_items").insert({ company_id: c, lead_rec_id: l, kind: f.type.startsWith("image") ? "photo" : "document", path, name: f.name, category, from_homeowner: true, shared_by: u.user?.id ?? null });
      if (ins.error) toast.error(`Couldn't share ${f.name}`); else toast.success(`${f.name} sent to your contractor`);
    }
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
    void load();
  };

  const pct = customerProgress(stages);
  const current = stages.find((s) => s.status === "current");
  const fromContractor = items.filter((i) => !i.from_homeowner);
  const mine = items.filter((i) => i.from_homeowner);

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <section className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">My project · {project.company}</h2>
          <Badge variant="info">{current ? current.label : pct === 100 ? "Complete" : "Getting started"}</Badge>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${pct}%` }} /></div>
        <button type="button" aria-expanded={showSteps} onClick={() => setShowSteps((v) => !v)} className="mt-4 flex items-center gap-1 text-sm font-semibold text-ink-primary">
          <ChevronDown className={`h-4 w-4 transition-transform ${showSteps ? "" : "-rotate-90"}`} />
          {showSteps ? "Hide all steps" : `Show all ${stages.length} steps`}
        </button>
        {showSteps && (
          <ol className="mt-2 space-y-2">
            {stages.map((s) => (
              <li key={s.id} className="flex items-center gap-3 text-sm">
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${s.status === "done" ? "border-primary bg-primary text-primary-foreground" : s.status === "current" ? "border-primary text-ink-primary" : "border-border text-muted-foreground"}`}>{s.status === "done" ? <Check className="h-3 w-3" /> : ""}</span>
                <span className={s.status === "current" ? "font-semibold" : s.status === "upcoming" ? "text-muted-foreground" : ""}>{s.label}</span>
                {s.date && <span className="ml-auto text-xs text-muted-foreground">{s.date}</span>}
              </li>
            ))}
          </ol>
        )}
        {updates.length > 0 && <div className="mt-4 border-t border-border pt-3"><h3 className="text-sm font-semibold">Updates from your contractor</h3><ul className="mt-2 space-y-1 text-sm">{updates.slice(0, 8).map((u, i) => <li key={i}><span className="text-xs text-muted-foreground">{new Date(u.at).toLocaleDateString()}</span> · {u.text}</li>)}</ul></div>}
      </section>

      <aside className="space-y-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><CloudSun className="h-4 w-4" />Property</h3>
          <p className="mt-1 text-sm">{project.address}</p>
          <PropertyMonitoring companyId={c} leadId={l} homeowner />
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><Upload className="h-4 w-4" />Send files to your contractor</h3>
          <select aria-label="Document type" className="mt-2 w-full rounded-md border border-input bg-background p-2 text-sm" value={category} onChange={(e) => setCategory(e.target.value)}>{UPLOAD_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
          <input ref={fileRef} type="file" multiple accept="image/*,application/pdf" className="hidden" onChange={(e) => upload(e.target.files)} />
          <Button className="mt-2 w-full" disabled={busy} onClick={() => fileRef.current?.click()}><Upload />{busy ? "Uploading…" : "Upload photos or PDFs"}</Button>
        </div>
      </aside>

      <section className="rounded-xl border border-border bg-card p-5 lg:col-span-3">
        <h2 className="flex items-center gap-2 text-lg font-bold"><ImageIcon className="h-5 w-5" />Photos & documents</h2>
        {fromContractor.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Your contractor hasn't shared anything yet.</p> : (
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{fromContractor.map((i) => <FileTile key={i.id} item={i} />)}</div>
        )}
        {mine.length > 0 && <><h3 className="mt-5 text-sm font-semibold">Sent by you</h3><div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">{mine.map((i) => <FileTile key={i.id} item={i} />)}</div></>}
      </section>
    </div>
  );
}

function FileTile({ item }: { item: Item }) {
  const isImg = !/\.pdf$/i.test(item.path);
  return (
    <a href={item.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-border">
      {isImg && item.url ? <img src={item.url} alt={item.name} className="h-28 w-full object-cover" /> : <div className="flex h-28 items-center justify-center bg-muted"><FileText className="h-8 w-8 text-muted-foreground" /></div>}
      <p className="truncate p-2 text-xs">{item.name}<span className="block text-muted-foreground">{item.category} · {new Date(item.created_at).toLocaleDateString()}</span></p>
    </a>
  );
}

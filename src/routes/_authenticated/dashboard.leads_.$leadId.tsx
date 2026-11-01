import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, CalendarDays, Camera, ClipboardCheck, FileSignature, FileText, Hammer, MapPin, ScanLine } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { usePerms } from "@/lib/dash-role";
import { useCrm } from "@/components/app/CrmContext";
import { SalesWorkflow } from "@/components/app/SalesWorkflow";
import { findLeadByAddress, normalizeAddress } from "@/lib/field-intake";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { usd, type Lead, type LeadStatus } from "@/lib/demo-data";

export const Route = createFileRoute("/_authenticated/dashboard/leads_/$leadId")({
  head: () => ({ meta: [
    { title: "Lead workspace — StormBuddy" },
    { name: "description", content: "Everything for one lead: contact, sales steps, photos, reports, proposals, documents and job." },
    { property: "og:title", content: "Lead workspace — StormBuddy" },
    { property: "og:description", content: "Everything for one lead in one place." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: LeadWorkspace,
});

const statuses: LeadStatus[] = ["New", "Contacted", "Inspection", "Proposal", "Won", "Lost"];
type Note = { notes?: string; phone?: string; email?: string };

function LeadWorkspace() {
  const { leadId } = Route.useParams();
  const { leads, setLeads, jobs, events, loaded } = useCrm();
  const { active } = useCompany();
  const perms = usePerms();
  const canEdit = perms("leads", "edit") !== "none";
  const lead = leads.find((l) => l.id === leadId) as (Lead & Note) | undefined;
  const [reports, setReports] = useState<{ id: string; date: string; condition: string; photos: string[] }[]>([]);
  const [proposals, setProposals] = useState<{ id: number; summary: string; created_at: string }[]>([]);
  const [docs, setDocs] = useState<{ id: string; title: string; status: string; created_at: string }[]>([]);
  const [uploads, setUploads] = useState<{ id: string; source: string; photos: string[]; measurements: Record<string, unknown>; created_at: string }[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");

  useEffect(() => { setNotes(lead?.notes ?? ""); }, [lead?.id]);
  const [uploading, setUploading] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!lead) return;
    const c = active.companyId;
    void (async () => {
      const [r, p, d, u] = await Promise.all([
        supabase.from("crm_records").select("data").eq("company_id", c).eq("kind", "health_reports"),
        supabase.from("proposals").select("id,summary,created_at,address").eq("company_id", c),
        supabase.from("documents").select("id,title,status,created_at,signer_name").eq("company_id", c).eq("signer_name", lead.name),
        supabase.from("field_uploads").select("id,source,photos,measurements,created_at,lead_rec_id,address").eq("company_id", c).order("created_at", { ascending: false }),
      ]);
      setReports((r.data ?? []).map((x) => x.data as { id: string; leadId: string; date: string; condition: string; photos: string[] }).filter((x) => x.leadId === lead.id));
      const same = (a: string) => !!findLeadByAddress([{ id: "x", address: lead.address }], a);
      setProposals((p.data ?? []).filter((x) => same(x.address)));
      setDocs(d.data ?? []);
      const ups = (u.data ?? []).filter((x) => x.lead_rec_id === lead.id || same(x.address)) as typeof uploads;
      setUploads(ups);
      const paths = ups.flatMap((x) => x.photos).slice(0, 24);
      if (paths.length) {
        const { data: s } = await supabase.storage.from("field-photos").createSignedUrls(paths, 3600);
        setUrls(Object.fromEntries((s ?? []).flatMap((x) => (x.signedUrl && x.path ? [[x.path, x.signedUrl] as const] : []))));
      }
    })();
  }, [lead?.id, lead?.address, lead?.name, active.companyId, tick]);

  if (!lead) return (
    <div className="space-y-3">
      <Link to="/dashboard/leads" className="inline-flex items-center gap-1 text-sm text-primary underline"><ArrowLeft className="h-4 w-4" /> Back to leads</Link>
      <p className="text-sm text-muted-foreground">{loaded ? "This lead wasn't found, or you don't have access to it." : "Loading…"}</p>
    </div>
  );

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    const folder = `${active.companyId}/lead-${lead.id}/${crypto.randomUUID()}`;
    const paths: string[] = [];
    for (const [i, file] of Array.from(files).entries()) {
      if (!file.type.startsWith("image/")) continue;
      const path = `${folder}/${i + 1}.${file.name.split(".").pop()?.toLowerCase() || "jpg"}`;
      const { error } = await supabase.storage.from("field-photos").upload(path, file, { contentType: file.type });
      if (!error) paths.push(path);
    }
    if (paths.length) {
      const { error } = await supabase.from("field_uploads").insert({ company_id: active.companyId, source: "manual", address: lead.address, lead_rec_id: lead.id, photos: paths });
      if (error) toast.error("Photos uploaded but couldn't be linked to the lead"); else toast.success(`${paths.length} photo${paths.length > 1 ? "s" : ""} added`);
      setTick((t) => t + 1);
    } else toast.error("No photos were uploaded");
    setUploading(false);
  };
  const update = (patch: Partial<Lead & Note>) => setLeads((p) => p.map((x) => (x.id === lead.id ? { ...x, ...patch } : x)));
  const job = jobs.find((j) => normalizeAddress(j.address) === normalizeAddress(lead.address));
  const appts = events.filter((e) => e.client === lead.name);
  const photoCount = uploads.reduce((n, u) => n + u.photos.length, 0) + reports.reduce((n, r) => n + (r.photos?.length ?? 0), 0);

  return (
    <div className="space-y-4">
      <Link to="/dashboard/leads" className="inline-flex items-center gap-1 text-sm text-primary underline"><ArrowLeft className="h-4 w-4" /> Back to leads</Link>

      <Card className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs text-muted-foreground">{lead.id} · {lead.source} · created {lead.created}</p>
            <h1 className="font-display text-2xl font-bold text-ink">{lead.name}</h1>
            <p className="mt-1 inline-flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="h-4 w-4" />{lead.address}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canEdit ? (
              <select aria-label="Lead status" className="rounded-md border border-input bg-background px-2 py-1.5 text-sm" value={lead.status} onChange={(e) => { update({ status: e.target.value as LeadStatus }); toast.success(`Status: ${e.target.value}`); }}>
                {statuses.map((s) => <option key={s}>{s}</option>)}
              </select>
            ) : <Badge>{lead.status}</Badge>}
            <span className="rounded-md bg-muted px-3 py-1.5 text-sm font-semibold">{usd(lead.value)}</span>
            <span className="rounded-md bg-muted px-3 py-1.5 text-sm">Rep: {lead.rep}</span>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button asChild size="sm"><Link to="/dashboard/buddyscope" search={{ address: lead.address }}><ScanLine /> Measure & estimate</Link></Button>
          <Button asChild size="sm" variant="outline"><Link to="/dashboard/health-reports" search={{ lead: lead.id }}><ClipboardCheck /> Health report</Link></Button>
          <Button asChild size="sm" variant="outline"><Link to="/dashboard/agreements"><FileSignature /> Send contract</Link></Button>
          <Button asChild size="sm" variant="outline"><Link to="/dashboard/calendar"><CalendarDays /> Schedule</Link></Button>
        </div>
      </Card>

      <SalesWorkflow lead={lead} hasReport={reports.length > 0} hasProposal={proposals.length > 0} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-1">
          <h2 className="font-display text-sm font-bold text-ink">Contact & notes</h2>
          <div className="mt-3 grid gap-2">
            <div><Label htmlFor="ph">Phone</Label><Input id="ph" disabled={!canEdit} defaultValue={lead.phone ?? ""} onBlur={(e) => e.target.value !== (lead.phone ?? "") && update({ phone: e.target.value })} /></div>
            <div><Label htmlFor="em">Email</Label><Input id="em" type="email" disabled={!canEdit} defaultValue={lead.email ?? ""} onBlur={(e) => e.target.value !== (lead.email ?? "") && update({ email: e.target.value })} /></div>
            <div><Label htmlFor="nt">Notes</Label><Textarea id="nt" rows={5} disabled={!canEdit} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Gate code, insurance company, roof age…" /></div>
            {canEdit && <Button size="sm" disabled={notes === (lead.notes ?? "")} onClick={() => { update({ notes }); toast.success("Notes saved"); }}>Save notes</Button>}
          </div>
        </Card>

        <Card className="p-4 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-sm font-bold text-ink"><Camera className="h-4 w-4" /> Photos & measurements ({photoCount} photos)</h2>
            {canEdit && <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground ${uploading ? "opacity-60" : ""}`}>
              <Camera className="h-4 w-4" />{uploading ? "Uploading…" : "Add photos"}
              <input type="file" accept="image/*" multiple className="sr-only" disabled={uploading} onChange={(e) => { void addPhotos(e.target.files); e.target.value = ""; }} />
            </label>}
          </div>
          {uploads.length === 0 && reports.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No photos yet. Tap Add photos, or photos from the Buddy Scope app and health reports will show up here.</p> : (
            <div className="mt-3 space-y-3">
              {uploads.map((u) => (
                <div key={u.id}>
                  <p className="text-xs text-muted-foreground">{u.source === "manual" ? "Added here" : "Buddy Scope"} · {new Date(u.created_at).toLocaleString()}{Object.entries(u.measurements).slice(0, 4).map(([k, v]) => ` · ${k}: ${String(v)}`).join("")}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">{u.photos.map((p) => urls[p] && <a key={p} href={urls[p]} target="_blank" rel="noreferrer"><img src={urls[p]} alt={`Roof photo at ${lead.address}`} className="h-20 w-20 rounded object-cover" /></a>)}</div>
                </div>
              ))}
              {reports.map((r) => (
                <div key={r.id}>
                  <p className="text-xs text-muted-foreground">Health report · {r.date} · {r.condition}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">{(r.photos ?? []).slice(0, 8).map((p, i) => <img key={i} src={p} alt={`Inspection photo ${i + 1}`} className="h-20 w-20 rounded object-cover" />)}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Panel icon={ClipboardCheck} title="Health reports" empty="None yet" items={reports.map((r) => `${r.date} · ${r.condition}`)} />
        <Panel icon={FileText} title="Proposals" empty="None yet" items={proposals.map((p) => `${new Date(p.created_at).toLocaleDateString()} · ${p.summary || "Proposal"}`)} />
        <Panel icon={FileSignature} title="Documents" empty="None sent" items={docs.map((d) => `${d.title} · ${d.status}`)} />
        <Panel icon={CalendarDays} title="Appointments" empty="None scheduled" items={appts.map((a) => `${a.date} ${a.time} · ${a.title}`)} />
      </div>
      <Card className="flex flex-wrap items-center justify-between gap-2 p-4">
        <p className="flex items-center gap-2 text-sm"><Hammer className="h-4 w-4" />{job ? <>Job <b>{job.id}</b> · {job.type} · {job.crew}</> : "No job yet — hand off to production from the steps above once signed."}</p>
        {job && <Link to="/dashboard/jobs" className="text-sm text-primary underline">Open jobs board</Link>}
      </Card>
    </div>
  );
}

function Panel({ icon: Icon, title, items, empty }: { icon: typeof FileText; title: string; items: string[]; empty: string }) {
  return (
    <Card className="p-4">
      <h3 className="flex items-center gap-2 font-display text-sm font-bold text-ink"><Icon className="h-4 w-4" />{title}</h3>
      {items.length ? <ul className="mt-2 space-y-1 text-sm">{items.map((t, i) => <li key={i} className="truncate">{t}</li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">{empty}</p>}
    </Card>
  );
}

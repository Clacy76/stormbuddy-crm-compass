import { Link } from "@tanstack/react-router";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { Plus, ChevronRight, Hammer, Check, Clock, Users, Ruler } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCrm } from "@/components/app/CrmContext";
import { MetricRow, DemoNotice } from "@/components/app/CrmUi";
import { jobStages, usd } from "@/lib/demo-data";
import { usePerms } from "@/lib/dash-role";
import { useMembers } from "@/lib/members";
import { ArrangeBar, ArrangeProvider, useWidgetOrder, WidgetFrame } from "@/components/app/WidgetArrange";
import { jobMeasurementTarget } from "@/lib/measure-entry";
import { canManageVendors } from "@/lib/permissions";
import { useCompany } from "@/lib/company";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/dashboard/jobs")({
  head: () => ({ meta: [
    { title: "Jobs — StormBuddy" },
    { name: "description", content: "Track your company's saved contractor jobs through production stages." },
    { property: "og:title", content: "Jobs — StormBuddy" },
    { property: "og:description", content: "Track your company's saved contractor jobs through production stages." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Jobs,
});

/** Panels on the jobs page the user can reorder. */
const JOB_WIDGETS = ["metrics", "board", "assignments"] as const;
type JobWidget = (typeof JOB_WIDGETS)[number];
const JOB_WIDGET_LABEL: Record<JobWidget, string> = { metrics: "Job numbers", board: "Jobs board", assignments: "Job assignments" };

function Jobs() {
  const perms = usePerms();
  const showAssignments = perms("jobs", "edit") === "company";
  const { order, arranging, setArranging, saved, save, ctx } = useWidgetOrder("sb-job-widgets", JOB_WIDGETS, (u) => u !== "assignments" || showAssignments);
  const blocks: Record<JobWidget, ReactNode> = { metrics: <JobMetrics />, board: <JobsBoard />, assignments: <JobAssignments /> };
  return (
    <ArrangeProvider value={ctx}>
      <div className="space-y-4">
        <ArrangeBar arranging={arranging} onToggle={() => setArranging((v) => !v)} onReset={() => save(null)} showReset={!!saved} />
        {order.map((u) => <WidgetFrame key={u} id={u} label={JOB_WIDGET_LABEL[u]}>{blocks[u]}</WidgetFrame>)}
      </div>
    </ArrangeProvider>
  );
}

/** Office / owners assign internal project managers and crew-member logins; external vendor obligations stay owner-only. */
function JobAssignments() {
  const { jobs, meta, assign } = useCrm();
  const perms = usePerms();
  const { members } = useMembers();
  if (perms("jobs", "edit") !== "company") return null;
  const field = members.filter((m) => m.role === "pm" || m.role === "crew");
  return <section className="rounded-lg border border-border bg-card p-4">
    <p className="font-display text-sm font-bold text-ink">Job assignments</p>
    <p className="text-xs text-muted-foreground">Project managers and crews see only the jobs checked for them. External crew/vendor obligations are assigned separately by the company owner.</p>
    {field.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Invite a project manager or crew member on Team &amp; access first.</p> :
    <div className="mt-2 overflow-x-auto"><table className="w-full text-xs"><thead><tr><th className="p-1 text-left">Job</th>{field.map((m) => <th key={m.user_id} className="p-1 text-left">{m.name}</th>)}</tr></thead>
      <tbody>{jobs.map((j) => { const a = meta[`jobs:${j.id}`]?.assignees ?? []; return <tr key={j.id} className="border-t border-border"><td className="p-1">{j.id} · {j.address}</td>
        {field.map((m) => <td key={m.user_id} className="p-1"><input type="checkbox" aria-label={`Assign ${j.id} to ${m.name}`} checked={a.includes(m.user_id)} onChange={(e) => void assign("jobs", j.id, { assignees: e.target.checked ? [...a, m.user_id] : a.filter((x) => x !== m.user_id) })} /></td>)}</tr>; })}</tbody></table></div>}
  </section>;
}

function JobMetrics() {
  const { jobs } = useCrm();
  return <><DemoNotice /><MetricRow items={[{ label: "Total jobs", value: jobs.length, icon: Hammer }, { label: "New jobs", value: jobs.filter((j) => j.stage === 0).length, icon: Plus }, { label: "In progress", value: jobs.filter((j) => j.stage === 3).length, icon: Clock }, { label: "Invoiced", value: jobs.filter((j) => j.stage === 5).length, icon: Check }]} /></>;
}

/** Owners may select only active, owner-verified companies. There is no inline add or free-text assignment. */
function ApprovedCrewField() {
  const { active } = useCompany();
  const [options, setOptions] = useState<{ id: string; name: string; trade: string }[]>([]);
  useEffect(() => {
    let alive = true;
    void supabase.rpc("list_company_vendors", { _company: active.companyId }).then(({ data }) => {
      if (alive) setOptions((data ?? []).filter((vendor) => vendor.active && vendor.credentials_verified).map((vendor) => ({ id: vendor.id, name: vendor.name, trade: vendor.trade })));
    });
    return () => { alive = false; };
  }, [active.companyId]);
  return <div>
    <Label htmlFor="job-crew">Approved crew / vendor</Label>
    <select id="job-crew" name="crew" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" defaultValue="Unassigned">
      <option value="Unassigned">Unassigned — no crew obligation</option>
      {options.map((vendor) => <option key={vendor.id} value={vendor.name}>{vendor.name}{vendor.trade ? ` · ${vendor.trade}` : ""}</option>)}
    </select>
    <p className="mt-1 text-xs text-muted-foreground">Only active vendors whose license and insurance you verified appear here. Add or approve vendors in My Vendors.</p>
  </div>;
}

function JobsBoard() {
  const { jobs, setJobs, leads } = useCrm();
  const perms = usePerms();
  const showMoney = perms("job_costs") !== "none" || perms("accounting") !== "none";
  const canCreate = perms("jobs", "create") !== "none";
  const ownerVendorManagement = canManageVendors(perms);
  const [q, setQ] = useState("");
  const [view, setView] = useState("Board");
  const [open, setOpen] = useState(false);
  const filtered = jobs.filter((j) => (j.customer + j.address + j.type).toLowerCase().includes(q.toLowerCase()));
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const moveTo = (id: string, stage: number) => setJobs((p) => p.map((j) => j.id === id ? { ...j, stage } : j));
  const advance = (id: string) => setJobs((p) => p.map((j) => j.id === id ? { ...j, stage: Math.min(j.stage + 1, jobStages.length - 1) } : j));
  const measurementLink = (address: string) => {
    const target = jobMeasurementTarget(address, leads);
    return target.kind === "lead"
      ? <Link to="/dashboard/leads/$leadId" params={{ leadId: target.leadId }} search={{ measurements: true }} className="inline-flex items-center gap-1 text-xs font-semibold text-ink-primary hover:underline"><Ruler className="h-3 w-3" />Measurements</Link>
      : <Link to="/dashboard/measurements" search={{ q: target.query }} className="inline-flex items-center gap-1 text-xs font-semibold text-ink-primary hover:underline"><Ruler className="h-3 w-3" />Measurements</Link>;
  };
  return <div className="space-y-4">
    <div className="flex flex-wrap justify-between gap-3"><div className="flex gap-1">{["Board", "List"].map((v) => <Button key={v} variant={view === v ? "default" : "outline"} onClick={() => setView(v)}>{v}</Button>)}</div><div className="flex gap-2"><Input aria-label="Search jobs" placeholder="Search jobs…" className="w-44" value={q} onChange={(e) => setQ(e.target.value)} />{canCreate && <Button onClick={() => setOpen(true)}><Plus />New job</Button>}</div></div>
    <div className={view === "Board" ? "flex items-start gap-3 overflow-x-auto pb-3" : "space-y-4"}>{jobStages.map((stage, i) => <section key={stage} onDragOver={(e) => { e.preventDefault(); setOver(i); }} onDragLeave={() => setOver((o) => o === i ? null : o)} onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData("text/plain") || drag; if (id) moveTo(id, i); setDrag(null); setOver(null); }} className={`${view === "Board" ? "w-[240px] shrink-0" : ""} min-h-[200px] rounded-lg transition-colors ${over === i ? "bg-primary/10 ring-2 ring-primary" : ""}`}>
      <h2 className="mb-3 flex items-center justify-between border-t-2 border-primary bg-primary/5 p-3 text-sm font-semibold">{stage}<Badge variant="secondary">{filtered.filter((j) => j.stage === i).length}</Badge></h2>
      <div className="space-y-3">{filtered.filter((j) => j.stage === i).map((j) => <article key={j.id} draggable onDragStart={(e) => { e.dataTransfer.setData("text/plain", j.id); e.dataTransfer.effectAllowed = "move"; setDrag(j.id); }} onDragEnd={() => { setDrag(null); setOver(null); }} className={`cursor-grab rounded-lg border border-border bg-card p-4 active:cursor-grabbing ${drag === j.id ? "opacity-50" : ""}`}>
        <p className="text-[11px] text-muted-foreground">{j.id}</p><h3 className="mt-1 font-bold">{j.customer}</h3><p className="mt-1 text-xs">{j.address}</p><p className="mt-3 text-xs">{j.type}</p>
        <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground"><Users className="h-3 w-3" />{j.crew}</p>
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2 text-xs"><span className="text-sm font-bold">{showMoney ? usd(j.value) : ""}</span>{perms("leads") !== "none" && measurementLink(j.address)}<Link to="/dashboard/supplements" search={{ job: j.id }} className="text-xs font-semibold text-ink-primary hover:underline">Supplement</Link><Button variant="ghost" size="icon" aria-label={`Advance ${j.customer}`} title="Advance job stage" disabled={i === jobStages.length - 1} onClick={() => advance(j.id)}><ChevronRight /></Button></div>
      </article>)}</div>
    </section>)}</div>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>New job</DialogTitle></DialogHeader><form className="space-y-3" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      setJobs((p) => [...p, { id: `J-${Date.now()}`, customer: String(f.get("customer")), address: String(f.get("address")), type: String(f.get("type")), crew: String(f.get("crew")) || "Unassigned", value: Number(f.get("value")), stage: 0, start: "TBD" }]);
      setOpen(false);
    }}>
      {["customer", "address", "type", "value"].map((k) => <div key={k}><Label htmlFor={`job-${k}`} className="capitalize">{k}</Label><Input id={`job-${k}`} name={k} required type={k === "value" ? "number" : "text"} min={k === "value" ? 0 : undefined} /></div>)}
      {ownerVendorManagement ? <ApprovedCrewField /> : <><input type="hidden" name="crew" value="Unassigned" /><p className="rounded-md bg-muted/50 p-3 text-xs text-muted-foreground">The job will remain unassigned. Only the company owner can select an approved external crew or vendor.</p></>}
      <Button type="submit" className="w-full">Save job</Button>
    </form></DialogContent></Dialog>
  </div>;
}

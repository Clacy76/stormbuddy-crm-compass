import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { onLeadForm } from "@/lib/lead-form-bus";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { usePerms } from "@/lib/dash-role";
import { useMembers } from "@/lib/members";
import { SalesWorkflow } from "@/components/app/SalesWorkflow";
import { MeasurePrompt } from "@/components/app/MeasurePrompt";
import { ArrowUpDown, Building2, ChevronDown, Home, Plus, ScanLine, Search, Users, Phone, Trophy, FileText, Download, FileUp, MapPinOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCrm } from "@/components/app/CrmContext";
import { MetricRow } from "@/components/app/CrmUi";
import { usd, type Lead, type LeadStatus } from "@/lib/demo-data";
import { PROPERTY_TYPES, US_STATES, composeAddress, normalizeState, type PropertyType } from "@/lib/lead-address";
import { ScreenshotLeadImporter } from "@/components/app/ScreenshotLeadImporter";
import { LeadCsvImport, LeadMapReviewList } from "@/components/app/LeadCsvImport";
import { onSharedScreenshot, type SharedScreenshot } from "@/lib/share-intake";
import { ProspectList } from "@/components/app/SalesProspects";
import { isInternalSales } from "@/lib/sales-prospects";

export const Route = createFileRoute("/_authenticated/dashboard/leads")({
  head: () => ({ meta: [
    { title: "CRM Leads — StormBuddy" },
    { name: "description", content: "Manage your company's saved leads and contractor sales pipeline." },
    { property: "og:title", content: "CRM Leads — StormBuddy" },
    { property: "og:description", content: "Manage your company's saved leads and contractor sales pipeline." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: LeadsEntry,
});

/** The internal sales workspace reuses this route and the same records with business-prospect wording. */
function LeadsEntry() {
  const { active } = useCompany();
  return isInternalSales(active.kind) ? <ProspectList /> : <Leads />;
}

const statuses: LeadStatus[] = ["New", "Contacted", "Inspection", "Proposal", "Won", "Lost"];
const tone: Record<LeadStatus, "info" | "secondary" | "warning" | "default" | "success" | "danger"> = { New: "info", Contacted: "secondary", Inspection: "warning", Proposal: "default", Won: "success", Lost: "danger" };
type Key = "name" | "value" | "created" | "status";

function Leads() {
  const { leads: rows, setLeads: setRows, meta, assign, adoptLead } = useCrm();
  const { active, displayName } = useCompany();
  const perms = usePerms();
  const { members } = useMembers();
  const canReassign = perms("leads", "edit") === "team" || perms("leads", "edit") === "company";
  const [selected] = useState<string | null>(null);
  const navigate = useNavigate();
  const [linked, setLinked] = useState<{ reports: string[]; estimates: string[]; proposals: string[]; measurements: string[]; measurementAddresses: string[]; signed: string[] }>({ reports: [], estimates: [], proposals: [], measurements: [], measurementAddresses: [], signed: [] });
  useEffect(() => {
    void Promise.all([
      supabase.from("crm_records").select("data").eq("company_id", active.companyId).eq("kind", "health_reports"),
      supabase.from("proposals").select("address").eq("company_id", active.companyId),
      supabase.from("estimates").select("lead_rec_id").eq("company_id", active.companyId),
      supabase.from("field_uploads").select("lead_rec_id,address,measurements").eq("company_id", active.companyId),
      supabase.from("documents").select("signer_name,status").eq("company_id", active.companyId).eq("status", "signed"),
    ]).then(([r, p, e, m, d]) => setLinked({
      reports: (r.data ?? []).map((x) => (x.data as { leadId?: string }).leadId ?? ""), estimates: (e.data ?? []).map((x) => x.lead_rec_id), proposals: (p.data ?? []).map((x) => x.address),
      measurements: (m.data ?? []).filter((x) => Object.keys(x.measurements ?? {}).length > 0).map((x) => x.lead_rec_id ?? ""),
      measurementAddresses: (m.data ?? []).filter((x) => Object.keys(x.measurements ?? {}).length > 0).map((x) => x.address),
      signed: (d.data ?? []).map((x) => x.signer_name),
    }));
  }, [active.companyId]);
  const sel = rows.find((r) => r.id === selected);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState<{ k: Key; asc: boolean }>({ k: "created", asc: false });
  const [open, setOpen] = useState(false);
  const [screenshotOpen, setScreenshotOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  useEffect(() => { if (new URLSearchParams(window.location.search).get("import") === "1") setCsvOpen(true); }, []);
  const needsReview = rows.filter((r) => r.geocode?.status === "needs_review");
  const [sharedScreenshot, setSharedScreenshot] = useState<SharedScreenshot | null>(null);
  useEffect(() => onSharedScreenshot((shared) => { setSharedScreenshot(shared); setScreenshotOpen(true); }), []);
  const [measure, setMeasure] = useState<string | null>(null);
  const [ptype, setPtype] = useState<PropertyType>("Residential");
  const [ptypeFilter, setPtypeFilter] = useState("all");
  const formRef = useRef<HTMLFormElement | null>(null);
  const [voiceFilled, setVoiceFilled] = useState(false);
  // Stormy's voice call drives this same form: open it, fill fields, then save once the person says yes.
  useEffect(() => onLeadForm((c) => {
    if (c.action === "cancel") { setOpen(false); setVoiceFilled(false); return; }
    setOpen(true);
    const apply = (tries = 0) => {
      const f = formRef.current;
      if (!f) { if (tries < 20) setTimeout(() => apply(tries + 1), 50); return; }
      const fields = c.fields ?? {};
      for (const k of ["name", "street", "city", "state", "zip", "source", "value"] as const) {
        const v = fields[k]; const el = f.elements.namedItem(k) as HTMLInputElement | HTMLSelectElement | null;
        if (el && v !== undefined && v !== null && String(v).trim()) el.value = k === "state" ? normalizeState(String(v)) || el.value : String(v);
      }
      if (fields.propertyType) setPtype(fields.propertyType);
      if (c.action === "fill") setVoiceFilled(true);
      if (c.action === "save") { if (f.reportValidity()) { f.requestSubmit(); setVoiceFilled(false); } }
    };
    apply();
  }), []);

  const view = useMemo(() => rows
    .filter((r) => (status === "all" || r.status === status) && (ptypeFilter === "all" || (r.propertyType ?? "Not set") === ptypeFilter) && `${r.name} ${r.address} ${r.rep} ${r.propertyType ?? ""}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => { const x = a[sort.k], y = b[sort.k]; const c = x < y ? -1 : x > y ? 1 : 0; return sort.asc ? c : -c; }), [rows, q, status, ptypeFilter, sort]);

  const H = ({ k, children }: { k: Key; children: React.ReactNode }) => (
    <TableHead><Button variant="ghost" size="sm" className="flex items-center gap-1 px-0" onClick={() => setSort({ k, asc: sort.k === k ? !sort.asc : true })}>{children}<ArrowUpDown className="h-3 w-3" /></Button></TableHead>
  );

  return (
    <div className="space-y-4">
      <MetricRow items={[{label:"Total leads",value:rows.length,icon:Users},{label:"New leads",value:rows.filter(r=>r.status==="New").length,icon:Plus},{label:"Contacted",value:rows.filter(r=>r.status==="Contacted").length,icon:Phone},{label:"Won",value:rows.filter(r=>r.status==="Won").length,icon:Trophy}]} />
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-56 flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" placeholder="Search name, address, rep…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Select value={status} onValueChange={setStatus}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{statuses.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>
        <Select value={ptypeFilter} onValueChange={setPtypeFilter}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All property types</SelectItem>{PROPERTY_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
        <Button variant="outline" onClick={() => { const csv = [["ID","Name","Address","Type","Status","Value"],...view.map(r=>[r.id,r.name,r.address,r.propertyType ?? "Not set",r.status,r.value])].map(row=>row.map(v=>`"${String(v).replaceAll('"','""')}"`).join(",")).join("\n"); const url=URL.createObjectURL(new Blob([csv],{type:"text/csv"})); const a=document.createElement("a"); a.href=url;a.download="stormbuddy-leads.csv";a.click();URL.revokeObjectURL(url); }}><Download />CSV</Button>
        {needsReview.length > 0 && <Button variant="outline" onClick={() => setReviewOpen(true)}><MapPinOff />Map review ({needsReview.length})</Button>}
        <Button variant="outline" onClick={() => setCsvOpen(true)}><FileUp />Import CSV</Button>
        <DropdownMenu><DropdownMenuTrigger asChild><Button><Plus /> Add lead<ChevronDown /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => setOpen(true)}><Plus />Enter manually</DropdownMenuItem><DropdownMenuItem onSelect={() => setScreenshotOpen(true)}><ScanLine />From Screenshot</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
      </div>
      <Card className="overflow-x-auto">
        <Table>
          <TableHeader><TableRow><TableHead>ID</TableHead><H k="name">Name</H><TableHead>Address</TableHead><TableHead>Type</TableHead><TableHead>Source</TableHead><H k="status">Status</H><H k="value">Est. value</H><TableHead>Rep</TableHead><H k="created">Created</H></TableRow></TableHeader>
          <TableBody>
            {view.map((r) => (
              <TableRow key={r.id} className={`cursor-pointer ${selected === r.id ? "bg-muted" : ""}`} onClick={() => navigate({ to: "/dashboard/leads/$leadId", params: { leadId: r.id } })}>
                <TableCell className="text-muted-foreground">{r.id}</TableCell>
                <TableCell className="font-medium"><Link to="/dashboard/leads/$leadId" params={{ leadId: r.id }} className="text-primary hover:underline" onClick={(e) => e.stopPropagation()}>{r.name}</Link></TableCell>
                <TableCell className="text-sm">{r.address}</TableCell>
                <TableCell className="text-sm">{r.propertyType ? <Badge variant={r.propertyType === "Commercial" ? "secondary" : "info"}>{r.propertyType}</Badge> : <span className="text-muted-foreground">—</span>}</TableCell>
                <TableCell className="text-sm">{r.source}</TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <Select value={r.status} onValueChange={(v) => setRows((p) => p.map((x) => x.id === r.id ? { ...x, status: v as LeadStatus } : x))}>
                    <SelectTrigger className="h-7 w-32 border-0 p-0 shadow-none"><Badge variant={tone[r.status]}>{r.status}</Badge></SelectTrigger>
                    <SelectContent>{statuses.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                  </Select>
                </TableCell>
                <TableCell>{usd(r.value)}</TableCell>
                <TableCell className="text-sm" onClick={(e) => e.stopPropagation()}>{canReassign ? (
                  <select aria-label={`Assign ${r.name}`} className="rounded border border-input bg-background px-1 py-0.5 text-xs" value={meta[`leads:${r.id}`]?.owner_id ?? ""} onChange={async (e) => {
                    const m = members.find((x) => x.user_id === e.target.value);
                    if (await assign("leads", r.id, { owner_id: e.target.value })) { setRows((p) => p.map((x) => (x.id === r.id ? { ...x, rep: m?.name ?? x.rep } : x))); toast.success(`Assigned to ${m?.name}`); }
                  }}>
                    <option value="" disabled>{r.rep}</option>
                    {members.filter((m) => ["owner", "sales", "sales_manager"].includes(m.role)).map((m) => <option key={m.user_id} value={m.user_id}>{m.name}</option>)}
                  </select>) : r.rep}</TableCell>
                <TableCell className="text-sm">{r.created}</TableCell>
              </TableRow>
            ))}
            {!view.length && <TableRow><TableCell colSpan={9} className="py-10 text-center text-muted-foreground">No leads match.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>
      {sel ? <SalesWorkflow lead={sel} hasReport={linked.reports.includes(sel.id)} hasMeasurements={linked.measurements.includes(sel.id) || linked.measurementAddresses.includes(sel.address)} hasEstimate={linked.estimates.includes(sel.id)} hasProposal={linked.proposals.some((a) => a === sel.address)} docSigned={linked.signed.includes(sel.name)} /> : <p className="text-sm text-muted-foreground">Click a lead to open its workspace.</p>}
      <p className="text-xs text-muted-foreground">Leads are saved to your company.{perms("leads") === "own" ? "You see only leads assigned to you." : perms("leads") === "team" ? "You see your team's leads." : ""}</p>

      <MeasurePrompt address={measure} onClose={() => setMeasure(null)} />
      <ScreenshotLeadImporter companyId={active.companyId} open={screenshotOpen} onOpenChange={setScreenshotOpen} shared={sharedScreenshot} onSharedHandled={() => setSharedScreenshot(null)} onSaved={adoptLead} />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Add lead</DialogTitle></DialogHeader>
          {voiceFilled && <p role="status" className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">Stormy is filling this in from your voice. Say "save it" when it looks right.</p>}
          <form id="lead" ref={formRef} className="grid gap-3" onSubmit={(e) => {
            e.preventDefault(); const f = new FormData(e.currentTarget);
            const street = String(f.get("street") ?? "").trim(); const city = String(f.get("city") ?? "").trim(); const stateRaw = String(f.get("state") ?? ""); const zip = String(f.get("zip") ?? "").trim();
            const state = normalizeState(stateRaw); const address = composeAddress({ street, city, state, zip });
            const l: Lead = { id: `L-${Date.now()}`, name: String(f.get("name")).trim(), address, city, state, zip, propertyType: ptype, source: String(f.get("source") || "Door knock"), status: "New", value: Number(f.get("value") || 0), rep: displayName || "You", created: new Date().toISOString().slice(0, 10) };
            setRows((p) => [l, ...p]); setOpen(false); toast.success(`Lead ${l.id} added (demo)`);
            e.currentTarget.reset(); setPtype("Residential");
            if (address) setMeasure(address);
          }}>
            <div><Label htmlFor="n">Name</Label><Input id="n" name="name" required placeholder="Homeowner or business" /></div>
            <div><Label htmlFor="a">Street address</Label><Input id="a" name="street" required placeholder="418 Cedar Ridge Dr" /></div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_8.5rem_7rem]">
              <div><Label htmlFor="city">City</Label><Input id="city" name="city" required placeholder="Plano" /></div>
              <div><Label htmlFor="state">State</Label>
                <select id="state" name="state" required defaultValue="TX" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm">
                  {US_STATES.map((s) => <option key={s.code} value={s.code}>{s.code} — {s.name}</option>)}
                </select>
              </div>
              <div><Label htmlFor="zip">ZIP</Label><Input id="zip" name="zip" inputMode="numeric" placeholder="75024" /></div>
            </div>
            <div>
              <Label id="ptype-label">Property type</Label>
              <div className="mt-1.5 grid grid-cols-2 gap-2" role="group" aria-labelledby="ptype-label">
                {PROPERTY_TYPES.map((t) => (
                  <button key={t} type="button" aria-pressed={ptype === t} onClick={() => setPtype(t)} className={`inline-flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm font-semibold transition-colors ${ptype === t ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background text-muted-foreground hover:border-primary/50 hover:text-ink"}`}>
                    {t === "Residential" ? <Home className="h-4 w-4" /> : <Building2 className="h-4 w-4" />}{t}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label htmlFor="s">Source</Label><Input id="s" name="source" placeholder="Door knock" /></div>
              <div><Label htmlFor="v">Est. value ($)</Label><Input id="v" name="value" type="number" min={0} /></div>
            </div>
          </form>
          <DialogFooter><Button type="submit" form="lead" variant="hero">Save lead</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <LeadCsvImport open={csvOpen} onOpenChange={setCsvOpen} />
      <Dialog open={reviewOpen} onOpenChange={setReviewOpen}><DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto"><DialogHeader><DialogTitle>Leads not yet on the map</DialogTitle></DialogHeader><LeadMapReviewList leads={needsReview} /></DialogContent></Dialog>
    </div>
  );
}

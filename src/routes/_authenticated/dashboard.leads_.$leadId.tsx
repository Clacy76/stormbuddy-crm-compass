import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, CalendarDays, Camera, Check, ChevronDown, ChevronRight, ClipboardCheck, DollarSign, FileSignature, FileText, FolderOpen, Hammer, LayoutDashboard, Mail, Package, MapPin, MessageSquare, Pencil, Phone, Printer, ScanLine, CloudLightning, ShieldCheck } from "lucide-react";
import { AppointmentEditor } from "@/components/app/AppointmentEditor";
import type { CalendarEvent } from "@/lib/crm-demo";
import { JobFiles } from "@/components/app/JobFiles";
import { defaultSection, milestones, nextAction, progress, type JobType, type Section, type WorkspaceFacts } from "@/lib/job-workspace";
import { useDashRole } from "@/lib/dash-role";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { usePerms } from "@/lib/dash-role";
import { useCrm } from "@/components/app/CrmContext";
import { LeadPhotos } from "@/components/app/LeadPhotos";
import { LeadIdentityActions } from "@/components/app/LeadIdentityActions";
import { CustomerPortal } from "@/components/app/CustomerPortal";
import { ProjectRooms } from "@/components/app/ProjectRooms";
import { SalesWorkflow } from "@/components/app/SalesWorkflow";
import { RoofMeasure } from "@/components/app/RoofMeasure";
import { ExteriorMeasure } from "@/components/app/ExteriorMeasure";
import { CollapseSection } from "@/components/app/CollapseSection";
import { GooglePropertyPictures } from "@/components/app/GooglePropertyPictures";
import { measurementDisplayCenter, type GooglePropertyPoint } from "@/lib/google-property-imagery";
import { LeadMaterials } from "@/components/app/LeadMaterials";
import { ProductionHandoffDialog } from "@/components/app/ProductionHandoffDialog";
import { JobWarrantyCenter } from "@/components/app/JobWarrantyCenter";
import { LeadEmail } from "@/components/app/PersonalMail";
import { WbBinder, WbChalk, WbClipboard, WbFileTabs, WbFolder, WbGraph, WbLedger, WbSlip, WbStages } from "@/components/app/WorkbenchKit";
import { totals } from "@/lib/proposal-builder";
import { ProposalBuilder, ProposalDocument, printProposal } from "@/components/app/ProposalBuilder";
import type { ProposalDetails } from "@/lib/proposal-builder";
import type { EstimateDetails } from "@/lib/estimate-builder";
import { ArrangeBar, ArrangeProvider, useWidgetOrder, WidgetFrame } from "@/components/app/WidgetArrange";
import { findLeadByAddress, normalizeAddress } from "@/lib/field-intake";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { jobStages, usd, type Lead, type LeadStatus } from "@/lib/demo-data";
import { PROPERTY_TYPES, propertyTypeLabel, type PropertyType } from "@/lib/lead-address";
import { canManageVendors } from "@/lib/permissions";
import { appointmentsForLead } from "@/lib/appointments";
import { PlanBuilderLink } from "@/components/app/PlanBuilderAccess";
import { inspectionsForLead, type HealthReport } from "@/lib/inspections";
import { inspectionPhotoCount } from "@/lib/inspection-photos";

/** Panels on the lead page the user can reorder. "map", "who" and "activity" share a row when adjacent. */
const LEAD_WIDGETS = ["roof", "roadmap", "map", "who", "activity", "rooms", "portal"] as const;
type LeadWidget = (typeof LEAD_WIDGETS)[number];
const LEAD_WIDGET_LABEL: Record<LeadWidget, string> = {
  roof: "Measure roof", roadmap: "Job road map", map: "Property location & notes", who: "Where it stands", activity: "Recent activity", rooms: "Project rooms", portal: "HarborShield 360",
};
const LEAD_PAIR: LeadWidget[] = ["map", "who", "activity"];

export const Route = createFileRoute("/_authenticated/dashboard/leads_/$leadId")({
  validateSearch: (s: Record<string, unknown>): { measurements?: boolean; measurementQuery?: string } => ({
    ...(s["measurements"] === true || s["measurements"] === "true" ? { measurements: true } : {}),
    ...(typeof s["measurementQuery"] === "string" ? { measurementQuery: s["measurementQuery"] } : {}),
  }),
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
const STAGES = statuses.filter((x) => x !== "Lost");
/** Roof pitch in rise-over-12 from degrees (display only). */
const pitchOf = (deg: number) => `${Math.round(Math.tan((deg * Math.PI) / 180) * 12)}/12`;
type RoofRow = { squares: number | null; squares_waste: number | null; waste_pct: number; pitch_degrees: number | null; facets: number | null; provider: string; created_at: string };
type NoteEntry = { at: string; text: string };
type Note = { notes?: string; noteLog?: NoteEntry[]; phone?: string; email?: string; jobType?: JobType; claimFiled?: boolean };

function LeadWorkspace() {
  const { leadId } = Route.useParams();
  const { measurements, measurementQuery } = Route.useSearch();
  const roofRef = useRef<HTMLDivElement>(null);
  const { leads, setLeads, jobs, setJobs, events, setEvents, loaded, saveRecord, deleteLead } = useCrm();
  const navigate = Route.useNavigate();
  const { active, displayName, userId, isSuperAdmin } = useCompany();
  const perms = usePerms();
  const canEdit = perms("leads", "edit") !== "none";
  const lead = leads.find((l) => l.id === leadId) as (Lead & Note) | undefined;
  const [reports, setReports] = useState<HealthReport[]>([]);
  const [proposals, setProposals] = useState<{ id: number; summary: string; created_at: string; customer: string; address: string; body: string; details: ProposalDetails | null }[]>([]);
  const [estimates, setEstimates] = useState<{ id: string; title: string; updated_at: string; details: EstimateDetails }[]>([]);
  const [docs, setDocs] = useState<{ id: string; title: string; status: string; created_at: string }[]>([]);
  const [uploads, setUploads] = useState<{ id: string; source: string; photos: string[]; measurements: Record<string, unknown>; created_at: string }[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [openProp, setOpenProp] = useState<number | null>(null);
  const [editContact, setEditContact] = useState(false);
  const [editEvent, setEditEvent] = useState<CalendarEvent | null>(null);
  const role = useDashRole();
  const [section, setSection] = useState<Section>(() => defaultSection(role));
  const [mapOpen, setMapOpen] = useState(true);
  const { order, arranging, setArranging, saved, save, ctx } = useWidgetOrder("sb-lead-widgets", LEAD_WIDGETS);

  useEffect(() => { setNotes(""); }, [lead?.id]);
  const [myPhotos, setMyPhotos] = useState(0);
  const [roofM, setRoofM] = useState<RoofRow | null>(null);
  useEffect(() => {
    if (!lead) return;
    void supabase.from("roof_measurements").select("squares,squares_waste,waste_pct,pitch_degrees,facets,provider,created_at").eq("company_id", active.companyId).eq("lead_rec_id", lead.id).not("squares", "is", null).order("created_at", { ascending: false }).limit(1)
      .then(({ data }) => setRoofM((data?.[0] as RoofRow | undefined) ?? null));
  }, [lead?.id, active.companyId]);
  const leadLat = typeof lead?.lat === "number" ? lead.lat : null;
  const leadLng = typeof lead?.lng === "number" ? lead.lng : null;
  const leadPropertyPoint = measurementDisplayCenter(
    leadLat !== null && leadLng !== null ? { lat: leadLat, lng: leadLng } : null,
    null,
    false,
  );
  const hasLeadPropertyPoint = leadPropertyPoint !== null;
  const [measurementPropertyPoint, setMeasurementPropertyPoint] = useState<GooglePropertyPoint | null>(null);
  const [propertyPointLoading, setPropertyPointLoading] = useState(false);
  const [propertyPointError, setPropertyPointError] = useState(false);
  const [propertyPointRetry, setPropertyPointRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    setMeasurementPropertyPoint(null);
    setPropertyPointError(false);
    if (!lead || hasLeadPropertyPoint) {
      setPropertyPointLoading(false);
      return () => { alive = false; };
    }
    setPropertyPointLoading(true);
    void supabase.from("roof_measurements").select("lat,lng,source_building_center")
      .eq("company_id", active.companyId).eq("lead_rec_id", lead.id)
      .order("created_at", { ascending: false }).limit(20)
      .then(({ data, error: locationError }) => {
        if (!alive) return;
        if (locationError) {
          setPropertyPointError(true);
        } else {
          for (const row of data ?? []) {
            const geocoder = typeof row.lat === "number" && typeof row.lng === "number" ? { lat: row.lat, lng: row.lng } : null;
            const building = row.source_building_center && !Array.isArray(row.source_building_center)
              ? row.source_building_center as { lat?: number; lng?: number }
              : null;
            const center = measurementDisplayCenter(geocoder, building);
            if (center) { setMeasurementPropertyPoint(center); break; }
          }
        }
        setPropertyPointLoading(false);
      });
    return () => { alive = false; };
  }, [lead?.id, active.companyId, hasLeadPropertyPoint, propertyPointRetry]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (measurements && lead) roofRef.current?.scrollIntoView({ block: "center" });
  }, [measurements, lead?.id]);
  useEffect(() => {
    if (!lead) return;
    const c = active.companyId;
    void (async () => {
      const [r, p, e, d, u] = await Promise.all([
        supabase.from("crm_records").select("data").eq("company_id", c).eq("kind", "health_reports"),
        supabase.from("proposals").select("id,summary,created_at,address,customer,body,details").eq("company_id", c),
        supabase.from("estimates").select("id,title,updated_at,details").eq("company_id", c).eq("lead_rec_id", lead.id).order("updated_at", { ascending: false }),
        supabase.from("documents").select("id,title,status,created_at,signer_name").eq("company_id", c).eq("signer_name", lead.name),
        supabase.from("field_uploads").select("id,source,photos,measurements,created_at,lead_rec_id,address").eq("company_id", c).order("created_at", { ascending: false }),
      ]);
      const linkedReports = inspectionsForLead((r.data ?? []).map((x) => x.data as unknown as HealthReport), lead.id);
      setReports(linkedReports);
      const same = (a: string) => !!findLeadByAddress([{ id: "x", address: lead.address }], a);
      setProposals((p.data ?? []).filter((x) => same(x.address)).map((x) => ({ ...x, details: (x.details ?? null) as ProposalDetails | null })));
      setEstimates((e.data ?? []).map((x) => ({ ...x, details: x.details as unknown as EstimateDetails })));
      setDocs(d.data ?? []);
      const ups = (u.data ?? []).filter((x) => x.lead_rec_id === lead.id || same(x.address)) as typeof uploads;
      setUploads(ups);
      const paths = [...ups.flatMap((x) => x.photos), ...linkedReports.flatMap((report) => (report.attachments ?? []).map((attachment) => attachment.path))].slice(0, 48);
      if (paths.length) {
        const { data: s } = await supabase.storage.from("field-photos").createSignedUrls(paths, 3600);
        setUrls(Object.fromEntries((s ?? []).flatMap((x) => (x.signedUrl && x.path ? [[x.path, x.signedUrl] as const] : []))));
      }
    })();
  }, [lead?.id, lead?.address, lead?.name, active.companyId, tick]);

  if (!lead) return (
    <div className="space-y-3">
      <Link to={measurements ? "/dashboard/measurements" : "/dashboard/leads"} search={measurements ? { q: measurementQuery ?? "" } : {}} className="inline-flex items-center gap-1 text-sm text-primary underline"><ArrowLeft className="h-4 w-4" />{measurements ? "Back to measurements" : "Back to leads"}</Link>
      <p className="text-sm text-muted-foreground">{loaded ? "This lead wasn't found, or you don't have access to it." : "Loading…"}</p>
    </div>
  );

  const update = (patch: Partial<Lead & Note>) => setLeads((p) => p.map((x) => (x.id === lead.id ? { ...x, ...patch } : x)));
  const street = (a: string) => normalizeAddress(a.split(",")[0] ?? a);
  const job = jobs.find((j) => street(j.address) === street(lead.address));
  const appts = appointmentsForLead(events, lead, leads);
  const scheduleSearch = { new: true, lead: lead.id, category: "Inspection" } as const;
  const photoCount = uploads.reduce((n, u) => n + u.photos.length, 0) + reports.reduce((n, r) => n + inspectionPhotoCount(r), 0);
  const jobType: JobType = lead.jobType ?? "retail";
  const facts: WorkspaceFacts = {
    hasAppointment: appts.length > 0, hasHealthReport: reports.length > 0,
    hasMeasurements: !!roofM || uploads.some((u) => Object.keys(u.measurements).length > 0), hasEstimate: estimates.length > 0, hasProposal: proposals.length > 0,
    docSent: docs.some((d) => d.status !== "draft"), docSigned: docs.some((d) => d.status === "signed"),
    docProblem: docs.some((d) => d.status === "expired" || d.status === "voided"), claimFiled: !!lead.claimFiled,
    job: job ? { stage: job.stage, crew: job.crew } : null,
  };
  const ms = milestones(facts, jobType);
  const next = nextAction(ms);
  const pct = progress(ms);
  const showMoney = perms("job_costs") !== "none" || perms("accounting") !== "none";
  const sections: { id: Section; label: string; icon: typeof FileText; show: boolean }[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard, show: true },
    { id: "inspection", label: "Inspection", icon: ClipboardCheck, show: true },
    { id: "sales", label: "Sales & Contracts", icon: FileSignature, show: perms("proposals") !== "none" },
    { id: "production", label: "Production", icon: Hammer, show: perms("jobs") !== "none" },
    { id: "warranty", label: "Warranty", icon: ShieldCheck, show: !!job && perms("jobs") !== "none" },
    { id: "financials", label: "Financials", icon: DollarSign, show: showMoney },
    { id: "documents", label: "Documents", icon: FolderOpen, show: true },
  ];
  const visible = sections.filter((x) => x.show);
  const tab = visible.some((x) => x.id === section) ? section : "overview";
  const outstanding = [!facts.hasHealthReport && "Property Inspection", !facts.hasEstimate && "Draft estimate", !facts.hasProposal && "Proposal", !facts.docSigned && "Signed contract", jobType === "insurance" && !facts.claimFiled && "Insurance claim"].filter(Boolean) as string[];
  const blockers = ms.filter((m) => m.status === "blocked");
  const activity = [
    ...reports.map((r) => ({ d: r.date, t: `Property Inspection · ${r.condition}` })),
    ...estimates.map((estimate) => ({ d: estimate.updated_at, t: `Draft estimate · ${estimate.title}` })),
    ...proposals.map((p) => ({ d: p.created_at, t: `Proposal · ${p.summary || "created"}` })),
    ...docs.map((d) => ({ d: d.created_at, t: `${d.title} · ${d.status}` })),
    ...uploads.map((u) => ({ d: u.created_at, t: `${u.photos.length} photos from Buddy Scope` })),
    { d: lead.created, t: `Lead created · ${lead.source}` },
  ].sort((x, y) => y.d.localeCompare(x.d)).slice(0, 6);
  const todayISO = new Date().toISOString().slice(0, 10);
  const upcoming = [...appts].filter((a) => a.date >= todayISO).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0];
  const photoUrls = [...uploads.flatMap((u) => u.photos.map((p) => urls[p]).filter((x): x is string => !!x)), ...reports.flatMap((r) => [...(r.photos ?? []), ...(r.attachments ?? []).map((attachment) => urls[attachment.path]).filter((x): x is string => !!x)])];
  const roofPhoto = photoUrls[0];
  const withItems = [...proposals].filter((p) => p.details?.items?.length).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const estimate = withItems?.details ? { p: withItems, t: totals(withItems.details) } : null;
  const canCreateJob = perms("jobs", "create") !== "none";
  const handoffContext = {
    documents: [
      ...docs.slice(0, 15).map((doc) => ({ title: doc.title, status: doc.status })),
      ...proposals.slice(0, 10).map((proposal) => ({ title: proposal.summary || "Proposal", status: "saved" })),
    ].slice(0, 30),
    checklist: ms.map((item) => ({ label: item.label, status: item.status })),
  };
  const handOff = async () => {
    if (job || !canCreateJob) return;
    if (!window.confirm(`Create a production job for ${lead.name} at ${lead.address} (value ${usd(lead.value)}) and mark the lead Won? Material orders are saved on that job.`)) return;
    const created = { id: `J-${Date.now().toString().slice(-5)}`, customer: lead.name, address: lead.address, type: "Roof replacement", stage: 0, crew: "Unassigned", value: lead.value, start: "TBD" };
    if (!await saveRecord("jobs", created.id, created)) return;
    setJobs((current) => [created, ...current]);
    const won = { ...lead, status: "Won" as const };
    if (await saveRecord("leads", lead.id, won)) setLeads((current) => current.map((item) => item.id === lead.id ? won : item));
    else toast.warning("The job was created, but the lead status was not updated. Refresh and update it separately.");
    toast.success("Job created. Use Ready for Production to save the customer-agreed install date for owner review.");
  };
  const orderSquares = roofM?.squares_waste ?? roofM?.squares ?? null;
  const goMaterials = () => { setSection("overview"); window.setTimeout(() => document.getElementById("lead-materials")?.scrollIntoView({ behavior: "smooth", block: "center" }), 120); };
  const actionLink = (id: string) => {
    const cls = "inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground";
    const label = <>{next?.label} <ChevronRight className="h-4 w-4" /></>;
    if (id === "inspection") return <Link className={cls} to="/dashboard/calendar" search={scheduleSearch}>{label}</Link>;
    if (id === "report") return <Link className={cls} to="/dashboard/health-reports" search={{ lead: lead.id, new: true }}>{label}</Link>;
    if (id === "estimate") return <Link className={cls} to="/dashboard/estimates" search={{ new: true, lead: lead.id }}>{label}</Link>;
    if (id === "proposal") return <button type="button" className={cls} onClick={() => setSection("sales")}>{label}</button>;
    if (id === "measure") return <Button onClick={() => roofRef.current?.scrollIntoView({ block: "center" })}>{label}</Button>;
    if (id === "signature") return <Link className={cls} to="/dashboard/agreements">{label}</Link>;
    if (id === "materials") return <Link className={cls} to="/dashboard/purchasing">{label}</Link>;
    if (id === "crew" || id === "build") return <Link className={cls} to="/dashboard/production">{label}</Link>;
    if (id === "invoice") return <Link className={cls} to="/dashboard/accounting">{label}</Link>;
    return <button className={cls} onClick={() => setSection(next?.section ?? "overview")}>{label}</button>;
  };

  const roofCard = <div ref={roofRef} className="scroll-mt-20"><RoofMeasure companyId={active.companyId} leadId={lead.id} address={lead.address} canEdit={canEdit} focusReport={!!measurements} /><div id="exterior-measure" className="mt-3 scroll-mt-20"><ExteriorMeasure companyId={active.companyId} leadId={lead.id} address={lead.address} canEdit={canEdit} /></div></div>;

  const roadmapCard = (
    <Card className="p-4">
      <button className="flex w-full items-center justify-between gap-2" onClick={() => setMapOpen((o) => !o)} aria-expanded={mapOpen}>
        <span className="font-display text-sm font-bold text-ink">Job road map · {pct}% complete</span>
        <ChevronDown className={`h-4 w-4 transition-transform ${mapOpen ? "rotate-180" : ""}`} />
      </button>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${pct}%` }} /></div>
      {mapOpen && <ol className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {ms.map((m) => (
          <li key={m.id}><button onClick={() => setSection(m.section)} className={`w-full rounded-md border p-2 text-left text-xs ${m.status === "done" ? "border-primary/40 bg-primary/5" : m.status === "current" ? "border-primary ring-1 ring-primary" : m.status === "blocked" ? "border-destructive bg-destructive/5" : "border-border"}`}>
            <p className="flex items-center gap-1 font-semibold">{m.status === "done" ? <Check className="h-3 w-3 text-primary" /> : m.status === "blocked" ? <AlertTriangle className="h-3 w-3 text-destructive" /> : null}{m.label}</p>
            <p className="mt-0.5 capitalize text-muted-foreground">{m.status === "current" ? "Up next" : m.status}</p>
          </button></li>
        ))}
      </ol>}
    </Card>
  );

  const propertyPoint = leadPropertyPoint ?? measurementPropertyPoint;

  const mapCard = (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2"><h2 className="font-display text-sm font-bold text-ink">Property location</h2>
        <Link to="/dashboard/storm" search={{ address: lead.address }} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"><CloudLightning className="h-3.5 w-3.5" />Storm report</Link></div>
      <div className="mt-3">
        {propertyPoint
          ? <GooglePropertyPictures key={`${lead.id}-${propertyPoint.lat}-${propertyPoint.lng}`} lat={propertyPoint.lat} lng={propertyPoint.lng} address={lead.address} variant="lead" />
          : propertyPointLoading
            ? <div className="rounded-md border bg-muted/30 p-4 text-sm" role="status">Loading the saved property location…</div>
            : propertyPointError
              ? <div className="rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm" role="alert">
                  <p className="font-medium">The saved property location could not be loaded.</p>
                  <Button size="sm" variant="outline" className="mt-3" onClick={() => setPropertyPointRetry((value) => value + 1)}>Retry saved location</Button>
                </div>
              : <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-4 text-sm" role="status">
                  <p className="font-medium">Property imagery needs a verified map location.</p>
                  <p className="mt-1 text-xs text-muted-foreground">This lead has no valid saved coordinates or measurement center, so Storm Buddy will not guess where to center Google imagery. Correct the property pin from the Storm Center or lead-import address review, then reopen this page.</p>
                </div>}
      </div>
      <Link to="/dashboard/storm" search={{ address: lead.address }} className="mt-2 flex items-center justify-center gap-1.5 rounded-md border border-primary/40 bg-primary/5 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/10"><CloudLightning className="h-4 w-4" />Open storm history for this address</Link>
      <div className="mt-4 grid gap-2">
        <div><Label htmlFor="nt">Notes</Label>
          {(() => { const log: NoteEntry[] = [...(lead.noteLog ?? [])]; if (lead.notes && !log.length) log.push({ at: "", text: lead.notes }); return log.length ? (
            <ul className="mb-2 max-h-64 space-y-2 overflow-y-auto">{[...log].reverse().map((n, i) => (
              <li key={i} className="rounded-md border bg-muted/40 p-2 text-sm"><p className="text-xs text-muted-foreground">{n.at ? new Date(n.at).toLocaleString() : "Earlier note"}</p><p className="whitespace-pre-wrap text-ink">{n.text}</p></li>))}</ul>) : null; })()}
          <Textarea id="nt" rows={3} disabled={!canEdit} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Add a new note — gate code, insurance company, roof age…" /></div>
        {canEdit && <Button size="sm" disabled={!notes.trim()} onClick={() => { const prior = lead.noteLog ?? (lead.notes ? [{ at: "", text: lead.notes }] : []); update({ noteLog: [...prior, { at: new Date().toISOString(), text: notes.trim() }] }); setNotes(""); toast.success("Note saved"); }}>Save note</Button>}
      </div>
    </Card>
  );

  // What's left before this job can run: who's on it, when, what's missing, what's stuck.
  const whoCard = (
    <Card className="h-fit overflow-hidden p-0 text-sm">
      <div className="flex items-center gap-2 border-b border-border bg-kpi-orange/8 px-4 py-3"><span className="grid h-7 w-7 place-items-center rounded-lg bg-kpi-orange/15 text-kpi-orange"><CalendarDays className="h-4 w-4" /></span><h2 className="font-display text-sm font-bold text-ink">Where it stands</h2></div>
      <div className="space-y-2 p-3">
        <div className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Production</p>
          {job ? <p className="font-semibold text-ink">{job.crew}</p> : (
            <div className="mt-0.5 flex items-center justify-between gap-2"><p className="font-semibold text-ink">Not handed off yet</p>
              {perms("jobs") !== "none" && <Link to="/dashboard/production" className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary hover:underline">Hand off<ChevronRight className="h-3.5 w-3.5" /></Link>}
            </div>
          )}
        </div>
        <div className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Next appointment</p>
          {upcoming ? (
            <button onClick={() => setEditEvent(upcoming)} className="group mt-0.5 flex w-full items-center justify-between gap-2 text-left">
              <span className="min-w-0"><span className="font-semibold text-ink group-hover:text-primary">{upcoming.date} {upcoming.time}</span><span className="ml-1 text-muted-foreground">{upcoming.title}</span></span>
              <Pencil className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
            </button>
          ) : <Link to="/dashboard/calendar" search={scheduleSearch} className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"><CalendarDays className="h-3.5 w-3.5" />Schedule one</Link>}
        </div>
        <div className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Still needed</p>{outstanding.length ? <div className="mt-1 flex flex-wrap gap-1">{outstanding.map((o) => {
          const cls = "inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/5 px-2 py-0.5 text-xs font-semibold text-primary hover:bg-primary/10";
          if (o === "Property Inspection") return <Link key={o} to="/dashboard/health-reports" search={{ lead: lead.id, new: true }} className={cls}>{o}<ArrowRight className="h-3 w-3" /></Link>;
          if (o === "Proposal") return <button type="button" key={o} onClick={() => setSection("sales")} className={cls}>{o}<ArrowRight className="h-3 w-3" /></button>;
          if (o === "Signed contract") return <Link key={o} to="/dashboard/agreements" className={cls}>{o}<ArrowRight className="h-3 w-3" /></Link>;
          return <Badge key={o} variant="secondary">{o}</Badge>;
        })}</div> : <p className="flex items-center gap-1 font-semibold text-kpi-green"><Check className="h-3.5 w-3.5" />Nothing outstanding</p>}</div>
        <div className={`rounded-lg border px-3 py-2 ${blockers.length ? "border-destructive/40 bg-destructive/5" : "border-border/60 bg-muted/30"}`}><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Blockers</p>{blockers.length ? <ul className="mt-1 space-y-1 text-destructive">{blockers.map((b) => <li key={b.id} className="flex gap-1"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{b.label}: {b.note}</li>)}</ul> : <p className="font-semibold text-ink">None</p>}</div>
      </div>
    </Card>
  );

  const activityCard = (
    <Card className="h-fit overflow-hidden p-0">
      <div className="flex items-center gap-2 border-b border-border bg-kpi-green/8 px-4 py-3"><span className="grid h-7 w-7 place-items-center rounded-lg bg-kpi-green/15 text-kpi-green"><ClipboardCheck className="h-4 w-4" /></span><h2 className="font-display text-sm font-bold text-ink">Recent activity</h2><Badge variant="secondary" className="ml-auto">{activity.length}</Badge></div>
      {activity.length ? <ol className="relative space-y-3 p-4 before:absolute before:bottom-5 before:left-[1.4rem] before:top-5 before:w-px before:bg-border">{activity.map((a, i) => (
        <li key={i} className="relative flex gap-3 pl-5 text-sm"><span className={`absolute left-0 top-1 h-3 w-3 rounded-full ring-4 ring-card ${i === 0 ? "bg-kpi-green" : "bg-muted-foreground/40"}`} /><div className="min-w-0"><p className="font-medium text-ink">{a.t}</p><p className="text-xs text-muted-foreground">{new Date(a.d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</p></div></li>
      ))}</ol> : <p className="p-4 text-sm text-muted-foreground">No activity yet.</p>}
    </Card>
  );

  const roomsCard = <ProjectRooms companyId={active.companyId} leadId={lead.id} myName={displayName || "Contractor"} canEdit={canEdit} />;
  const portalCard = <CustomerPortal companyId={active.companyId} leadId={lead.id} label={lead.name} address={lead.address} {...(lead.email ? { email: lead.email } : {})} canEdit={canEdit} />;

  const widgetBlocks: Record<LeadWidget, ReactNode> = { roof: roofCard, roadmap: roadmapCard, map: <CollapseSection title="Property location & notes">{mapCard}</CollapseSection>, who: <CollapseSection title="Where it stands">{whoCard}</CollapseSection>, activity: <CollapseSection title="Recent activity">{activityCard}</CollapseSection>, rooms: <><CollapseSection title="Email"><LeadEmail companyId={active.companyId} leadId={lead.id} leadEmail={lead.email} userId={userId} /></CollapseSection><CollapseSection title="Project rooms">{roomsCard}</CollapseSection></>, portal: <CollapseSection title="HarborShield 360">{portalCard}</CollapseSection> };

  // Panels render in the saved order; the three short ones share a row when they sit next to each other.
  const rendered: ReactNode[] = [];
  for (let i = 0; i < order.length; i++) {
    const u = order[i]!;
    if (LEAD_PAIR.includes(u)) {
      const g: ReactNode[] = [];
      let j = i;
      while (j < order.length && LEAD_PAIR.includes(order[j]!)) {
        const id = order[j]!;
        g.push(<WidgetFrame key={id} id={id} label={LEAD_WIDGET_LABEL[id]}>{widgetBlocks[id]}</WidgetFrame>);
        j++;
      }
      rendered.push(<div key={`g-${u}`} className={`grid gap-4 ${g.length === 3 ? "lg:grid-cols-3" : g.length === 2 ? "md:grid-cols-2" : ""}`}>{g}</div>);
      i = j - 1;
      continue;
    }
    rendered.push(<WidgetFrame key={u} id={u} label={LEAD_WIDGET_LABEL[u]}>{widgetBlocks[u]}</WidgetFrame>);
  }

  return (
    <div className="space-y-4">
      <Link to={measurements ? "/dashboard/measurements" : "/dashboard/leads"} search={measurements ? { q: measurementQuery ?? "" } : {}} className="inline-flex items-center gap-1 text-sm text-primary underline"><ArrowLeft className="h-4 w-4" />{measurements ? "Back to measurements" : "Back to leads"}</Link>

      <WbFolder>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs wbk-muted">{lead.id}{job ? ` · Job ${job.id}` : ""} · {lead.source} · created {lead.created}</p>
            <h1>{lead.name}</h1>
            <p className="mt-1 flex items-center gap-1 text-sm wbk-muted"><MapPin className="h-4 w-4 shrink-0" />{lead.address}</p>
            {canEdit ? (
              <select aria-label="Property type" className="mt-1.5 h-7 rounded-md border border-input bg-background px-1.5 text-xs font-medium" value={lead.propertyType ?? ""} onChange={(e) => { if (!e.target.value) return; update({ propertyType: e.target.value as PropertyType }); toast.success(`Property type: ${e.target.value}`); }}>
                {!lead.propertyType && <option value="">Property type</option>}
                {PROPERTY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            ) : lead.propertyType ? (
              <Badge className="mt-1.5" variant={lead.propertyType === "Commercial" ? "secondary" : "info"}>{lead.propertyType}</Badge>
            ) : (
              <p className="mt-1.5 text-xs wbk-muted">{propertyTypeLabel(lead.propertyType)}</p>
            )}
            {editContact ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Input aria-label="Phone" className="h-8 w-44" placeholder="Phone" defaultValue={lead.phone ?? ""} onBlur={(e) => e.target.value !== (lead.phone ?? "") && update({ phone: e.target.value.trim() })} />
                <Input aria-label="Email" type="email" className="h-8 w-60" placeholder="Email" defaultValue={lead.email ?? ""} onBlur={(e) => e.target.value !== (lead.email ?? "") && update({ email: e.target.value.trim() })} />
                <Button size="sm" variant="outline" onClick={() => setEditContact(false)}>Done</Button>
              </div>
            ) : (
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                {lead.phone ? <a href={`tel:${lead.phone}`} className="inline-flex items-center gap-1 font-medium wbk-link hover:underline"><Phone className="h-4 w-4" />{lead.phone}</a> : null}
                {lead.email ? <a href={`mailto:${lead.email}`} className="inline-flex items-center gap-1 font-medium wbk-link hover:underline"><Mail className="h-4 w-4" />{lead.email}</a> : null}
                {canEdit && <button onClick={() => setEditContact(true)} className="inline-flex items-center gap-1 text-xs wbk-muted hover:text-ink"><Pencil className="h-3 w-3" />{lead.phone || lead.email ? "Edit contact" : "Add phone or email"}</button>}
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <LeadIdentityActions key={`${active.companyId}:${lead.id}`} name={lead.name} address={lead.address} canEdit={canEdit} canDelete={perms("leads", "delete") !== "none"}
              onSaveName={async (name) => {
                const renamed = { ...lead, name };
                if (!await saveRecord("leads", lead.id, renamed)) return false;
                setLeads((current) => current.map((item) => item.id === lead.id ? { ...item, name } : item));
                toast.success("Customer name saved");
                return true;
              }}
              onDelete={async () => {
                if (!await deleteLead(lead.id)) return false;
                toast.success("Lead deleted");
                void navigate({ to: "/dashboard/leads" });
                return true;
              }} />
            {canEdit ? (
              <select aria-label="Lead status" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={lead.status} onChange={(e) => { update({ status: e.target.value as LeadStatus }); toast.success(`Status: ${e.target.value}`); }}>
                {statuses.map((x) => <option key={x}>{x}</option>)}
              </select>
            ) : <Badge>{lead.status}</Badge>}
            {canEdit && <select aria-label="Job type" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={jobType} onChange={(e) => update({ jobType: e.target.value as JobType })}><option value="retail">Retail job</option><option value="insurance">Insurance job</option></select>}
            <span className="rounded-md bg-muted px-3 py-1.5 text-sm">Rep: {lead.rep}</span>
            {job && perms("jobs") !== "none" && <ProductionHandoffDialog jobId={job.id} leadId={lead.id} customer={lead.name} context={handoffContext} />}
            {perms("jobs") !== "none" && (job ? <Button asChild size="sm" variant="outline"><Link to="/dashboard/materials" search={{ job: job.id, squares: orderSquares ?? undefined }}><Package className="h-4 w-4" />Order Materials</Link></Button> : <Button size="sm" variant="outline" onClick={goMaterials}><Package className="h-4 w-4" />Order Materials</Button>)}
            {perms("proposals") !== "none" && <PlanBuilderLink leadId={lead.id} isSuperAdmin={isSuperAdmin} />}
            <Button size="sm" variant="outline" onClick={() => { setSection("sales"); window.setTimeout(() => document.getElementById("proposal-builder")?.scrollIntoView({ behavior: "smooth", block: "start" }), 120); }}><FileText className="h-4 w-4" />Proposals</Button>
          </div>
        </div>
        <div className="sm-only mt-4 flex flex-wrap items-center gap-3 rounded-md border border-primary/40 bg-primary/5 p-3">
          <div className="min-w-0 flex-1"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Next action</p><p className="font-semibold text-ink">{next ? next.label : "All steps complete"}{blockers[0]?.note ? <span className="ml-2 text-sm font-normal text-destructive">· {blockers[0].note}</span> : null}</p></div>
          {next && actionLink(next.id)}
        </div>
        <div className="wb-only mt-3 flex flex-wrap gap-2">
          {lead.phone ? <><a className="wbk-btn" href={`tel:${lead.phone}`}><Phone className="h-4 w-4" />Call</a><a className="wbk-btn" href={`sms:${lead.phone}`}><MessageSquare className="h-4 w-4" />Text</a></> : null}
          {lead.email ? <a className="wbk-btn" href={`mailto:${lead.email}`}><Mail className="h-4 w-4" />Email</a> : null}
          {!lead.phone && !lead.email && <span className="wbk-muted">No phone or email on file yet.</span>}
        </div>
        <div className="wb-only">{lead.status === "Lost" ? <p className="mt-3"><span className="wbk-stamp">Lost</span></p> : <WbStages stages={STAGES} current={lead.status} />}</div>
      </WbFolder>

      <nav aria-label="Job sections" className="sm-only sticky top-0 z-10 -mx-1 grid grid-cols-3 gap-1 bg-background/95 px-1 py-1 backdrop-blur sm:flex sm:flex-wrap">
        {visible.map((x) => <button key={x.id} onClick={() => setSection(x.id)} className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-2 text-xs sm:px-3 sm:text-sm font-medium ${tab === x.id ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}><x.icon className="h-4 w-4" />{x.label}</button>)}
      </nav>
      <div className="wb-only pt-2"><WbFileTabs label="Job sections" tabs={visible} value={tab} onChange={setSection} /></div>

      {tab === "overview" && (
        <div className="lead-ov grid gap-4 xl:grid-cols-[1fr_1fr_minmax(260px,0.9fr)]">
          <div className="wb-only"><WbGraph ruler title="Roof measurements" actions={<button type="button" className="wbk-btn wbk-btn-solid" onClick={() => roofRef.current?.scrollIntoView({ block: "center", behavior: "smooth" })}>Open measurements »</button>}>
            {roofM ? <div className="flex flex-wrap items-center gap-4">
              {roofPhoto && <img src={roofPhoto} alt={`Roof at ${lead.address}`} loading="lazy" width={150} height={150} className="wbk-photo h-36 w-36 object-cover" />}
              <dl className="space-y-1">
                {roofM.squares != null && <div><dd className="wbk-big inline">{roofM.squares.toFixed(1)}</dd> <dt className="inline">squares{roofM.squares_waste != null ? ` (${roofM.squares_waste.toFixed(1)} with ${roofM.waste_pct}% waste)` : ""}</dt></div>}
                {roofM.pitch_degrees != null && <div><dd className="wbk-big inline">{pitchOf(roofM.pitch_degrees)}</dd> <dt className="inline">pitch</dt></div>}
                {roofM.facets != null && <div><dd className="wbk-big inline">{roofM.facets}</dd> <dt className="inline">facets</dt></div>}
                <p className="wbk-muted">{roofM.provider} · {new Date(roofM.created_at).toLocaleDateString()}</p>
              </dl>
            </div> : <p className="wbk-muted">No roof measurement saved for this lead yet.</p>}
          </WbGraph></div>
          <div className="wb-only"><WbClipboard title="Estimate summary">
            {estimate ? <div>
              <div className="wbk-money"><span>Subtotal</span><span>{usd(estimate.t.subtotal)}</span></div>
              {estimate.t.discount > 0 && <div className="wbk-money"><span>Discount</span><span>−{usd(estimate.t.discount)}</span></div>}
              <div className="wbk-money"><span>Tax</span><span>{usd(estimate.t.tax)}</span></div>
              <div className="wbk-total"><span>Total</span><b>{usd(estimate.t.total)}</b></div>
              <p className="wbk-muted mt-1">From “{estimate.p.summary || "Proposal"}” · {new Date(estimate.p.created_at).toLocaleDateString()}</p>
            </div> : <p className="wbk-muted">No saved estimate with line items yet.</p>}
            {perms("proposals") !== "none" && <div className="mt-3 text-center"><button type="button" className="wbk-btn wbk-btn-green" onClick={() => setSection("sales")}>{estimate ? "Open proposals »" : "Build proposal »"}</button></div>}
          </WbClipboard></div>
          <div className="wb-only space-y-4 xl:row-span-2">
            <WbChalk title="Next action">
              <p className="wbk-chalk-big">{next ? next.label : "All steps complete"}</p>
              {blockers[0]?.note ? <p className="wbk-chalk-sub">{blockers[0].note}</p> : upcoming ? <p className="wbk-chalk-sub">{upcoming.date} · {upcoming.time}</p> : null}
              {next && <div className="wbk-chalk-act">{actionLink(next.id)}</div>}
            </WbChalk>
            <WbBinder title="Customer details">
              <dl className="wbk-dl text-sm">
                <dt>Phone:</dt><dd>{lead.phone || <span className="wbk-muted">Not on file</span>}</dd>
                <dt>Email:</dt><dd>{lead.email ? <a className="wbk-link" href={`mailto:${lead.email}`}>{lead.email}</a> : <span className="wbk-muted">Not on file</span>}</dd>
                <dt>Assigned rep:</dt><dd>{lead.rep}</dd>
                <dt>Lead source:</dt><dd>{lead.source}</dd>
              </dl>
            </WbBinder>
            <WbSlip title="Next appointment">
              {upcoming ? <button type="button" onClick={() => setEditEvent(upcoming)} className="wbk-row w-full text-left"><CalendarDays className="h-5 w-5 shrink-0" /><span><b className="block">{upcoming.title}</b>{upcoming.date} · {upcoming.time}</span></button>
                : <p className="wbk-muted">Nothing scheduled. <Link to="/dashboard/calendar" search={scheduleSearch} className="wbk-link">Schedule one</Link></p>}
            </WbSlip>
          </div>
          {perms("jobs") !== "none" && <div id="lead-materials" className="xl:col-span-2 scroll-mt-24"><LeadMaterials jobId={job?.id ?? null} squares={orderSquares} canCreateJob={canCreateJob} onHandOff={handOff} /></div>}
          <WbLedger title="Job activity" className="wb-only xl:col-span-2">
            <div className="grid gap-4 md:grid-cols-[1fr_1.2fr]">
              {activity.length ? <ol>{activity.map((a, i) => <li key={i} className="wbk-row"><span className="wbk-dot" style={i ? { opacity: .45 } : undefined} /><span className="min-w-0 flex-1">{a.t}</span><span className="wbk-muted shrink-0">{new Date(a.d).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span></li>)}</ol> : <p className="wbk-muted">No activity yet.</p>}
              <div><h3 className="wbk-title mb-2 text-base">Property photos</h3>
                {photoUrls.length ? <div className="grid grid-cols-3 gap-2">{photoUrls.slice(0, 3).map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt={`Property photo at ${lead.address}`} loading="lazy" className="wbk-photo aspect-square w-full object-cover" /></a>)}</div>
                  : <p className="wbk-muted">No property photos yet. Add them on the Inspection tab.</p>}
              </div>
            </div>
          </WbLedger>
        </div>
      )}

      {tab !== "overview" && <>{roofCard}{roadmapCard}</>}

      {tab === "overview" && (
        <div className="space-y-4">
          <ArrangeBar arranging={arranging} onToggle={() => setArranging((v) => !v)} onReset={() => save(null)} showReset={!!saved} />
          <ArrangeProvider value={ctx}>{rendered}</ArrangeProvider>
        </div>
      )}

      {tab === "inspection" && (
        <div className="space-y-4">
          <Card className="p-4">
            <CollapseSection title={`Photos (${photoCount + myPhotos})`}>
            <div className="mt-3"><LeadPhotos companyId={active.companyId} leadId={lead.id} canEdit={canEdit} onCount={setMyPhotos} /></div>
            {(uploads.length > 0 || reports.length > 0) && (
              <div className="mt-4 space-y-3 border-t border-border pt-3">
                {uploads.map((u) => (
                  <div key={u.id}>
                    <p className="text-xs text-muted-foreground">Buddy Scope · {new Date(u.created_at).toLocaleString()}{Object.entries(u.measurements).slice(0, 4).map(([k, v]) => ` · ${k}: ${String(v)}`).join("")}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">{u.photos.map((p) => urls[p] && <a key={p} href={urls[p]} target="_blank" rel="noreferrer"><img src={urls[p]} alt={`Roof photo at ${lead.address}`} className="h-20 w-20 rounded object-cover" /></a>)}</div>
                  </div>
                ))}
                {reports.map((r) => (
                  <div key={r.id}>
                    <Link to="/dashboard/health-reports" search={{ lead: lead.id, inspection: r.id }} className="text-xs font-semibold text-primary hover:underline">Property Inspection · {r.date} · {r.condition} · {inspectionPhotoCount(r)} photo(s)</Link>
                    <div className="mt-1 flex flex-wrap gap-1.5">{(r.photos ?? []).slice(0, 8).map((p, i) => <img key={`legacy-${i}`} src={p} alt={`Inspection photo ${i + 1}`} className="h-20 w-20 rounded object-cover" />)}{(r.attachments ?? []).slice(0, 8).map((attachment) => urls[attachment.path] ? <a key={attachment.id} href={urls[attachment.path]} target="_blank" rel="noreferrer"><img src={urls[attachment.path]} alt={attachment.name} className="h-20 w-20 rounded object-cover" /></a> : null)}</div>
                  </div>
                ))}
              </div>
            )}
            </CollapseSection>
          </Card>
          <div className="grid gap-4 md:grid-cols-3">
            <Panel icon={CalendarDays} title="Appointments" empty="None scheduled" items={appts.map((a) => `${a.date} ${a.time} · ${a.title}`)} action={<Link className="text-xs text-primary underline" to="/dashboard/calendar" search={scheduleSearch}>Schedule</Link>} />
            <Panel icon={ClipboardCheck} title="Property Inspections" empty="None yet" items={reports.map((r) => <Link key={r.id} to="/dashboard/health-reports" search={{ lead: lead.id, inspection: r.id }} className="text-left text-primary hover:underline">{`${r.date} · ${r.condition} · ${inspectionPhotoCount(r)} photo(s)`}</Link>)} action={<Link className="text-xs text-primary underline" to="/dashboard/health-reports" search={{ lead: lead.id, new: true }}>Create</Link>} />
            <Panel icon={ScanLine} title="Measurements" empty="None yet" items={uploads.filter((u) => Object.keys(u.measurements).length).map((u) => Object.entries(u.measurements).slice(0, 3).map(([k, v]) => `${k}: ${String(v)}`).join(" · "))} action={<Button variant="link" size="sm" onClick={() => roofRef.current?.scrollIntoView({ block: "center" })}>Roof measurement</Button>} />
          </div>
        </div>
      )}

      {tab === "sales" && (
        <div className="space-y-4">
          <SalesWorkflow lead={lead} hasReport={reports.length > 0} hasMeasurements={facts.hasMeasurements} hasEstimate={estimates.length > 0} hasProposal={proposals.length > 0} docSigned={facts.docSigned} />
          <div id="proposal-builder">{canEdit && <ProposalBuilder leadId={lead.id} who={{ customer: lead.name, address: lead.address, ...(lead.phone ? { phone: lead.phone } : {}), ...(lead.email ? { email: lead.email } : {}) }} onSaved={() => setTick((t) => t + 1)} />}</div>
          <div className="grid gap-4 md:grid-cols-3">
            <Panel icon={FileText} title="Estimates" empty="None yet" items={estimates.map((estimate) => <Link key={estimate.id} className="text-left text-primary hover:underline" to="/dashboard/estimates" search={{ open: estimate.id }}>{`${new Date(estimate.updated_at).toLocaleDateString()} · ${estimate.title}`}</Link>)} action={<span className="flex flex-wrap items-center gap-2"><PlanBuilderLink leadId={lead.id} isSuperAdmin={isSuperAdmin} /><Link className="text-xs text-primary underline" to="/dashboard/estimates" search={{ new: true, lead: lead.id }}>Create estimate</Link></span>} />
            <Panel icon={FileText} title="Proposals" empty="None yet" items={proposals.map((p) => <button key={p.id} type="button" onClick={() => setOpenProp(p.id)} className="text-left text-primary hover:underline">{`${new Date(p.created_at).toLocaleDateString()} · ${p.summary || "Proposal"}`}</button>)} action={<Link className="text-xs text-primary underline" to="/dashboard/proposals" search={{ lead: lead.id }}>All proposals</Link>} />
            <Panel icon={FileSignature} title="Contracts & signatures" empty="None sent" items={docs.map((d) => `${d.title} · ${d.status}`)} action={<Link className="text-xs text-primary underline" to="/dashboard/agreements">Documents & contracts</Link>} />
          </div>
          {jobType === "insurance" && canEdit && (
            <Card className="flex items-center justify-between gap-2 p-4 text-sm"><span>Insurance claim filed?</span><label className="inline-flex items-center gap-2"><input type="checkbox" checked={!!lead.claimFiled} onChange={(e) => update({ claimFiled: e.target.checked })} /> Filed</label></Card>
          )}
        </div>
      )}

      {tab === "production" && (
        <Card className="space-y-3 p-4 text-sm">
          <CollapseSection title="Production">
          {job ? <>
            <p>Job <b>{job.id}</b> · {job.type}</p>
            <p><span className="text-muted-foreground">Stage:</span> {jobStages[job.stage]} · <span className="text-muted-foreground">Crew:</span> {job.crew} · <span className="text-muted-foreground">Start:</span> {job.start}</p>
            <div className="flex flex-wrap gap-2">
              <Link className="text-primary underline" to="/dashboard/jobs">Jobs board</Link>
              <Link className="text-primary underline" to="/dashboard/production">Production schedule</Link>
              <Link className="text-primary underline" to="/dashboard/materials" search={{ job: job.id, squares: orderSquares ?? undefined }}>Order materials</Link>
              <Link className="text-primary underline" to="/dashboard/purchasing">Purchasing</Link>
              {canManageVendors(perms) && <><Link className="text-primary underline" to="/dashboard/crews">Assign vendor / crew</Link>
              <Link className="text-primary underline" to="/dashboard/trade-connect">Find a vendor in Trade Connect</Link></>}
            </div>
          </> : <p className="text-muted-foreground">No job yet. Once the contract is signed, hand off to production from the Sales & Contracts steps.</p>}</CollapseSection>
        </Card>
      )}

      {tab === "warranty" && job && (
        <CollapseSection title="Warranty center"><JobWarrantyCenter jobId={job.id} /></CollapseSection>
      )}

      {tab === "financials" && showMoney && (
        <Card className="p-4">
          <CollapseSection title="Financials">
          <dl className="mt-3 grid gap-2 sm:grid-cols-5">
            {[["Estimated", usd(lead.value), "From the lead"], ["Committed", facts.docSigned && job ? usd(job.value) : "—", "Signed contract value"], ["Invoiced", "—", "Not connected yet"], ["Collected", "—", "Not connected yet"], ["Paid out", "—", "See My Pay / Accounting"]].map(([k, v, n]) => (
              <div key={k} className="rounded-md border border-border p-3"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="font-display text-lg font-bold">{v}</dd><p className="text-[11px] text-muted-foreground">{n}</p></div>
            ))}
          </dl>
          <div className="mt-3 flex gap-3 text-sm"><Link className="text-primary underline" to="/dashboard/job-profit">Job profit</Link><Link className="text-primary underline" to="/dashboard/accounting">Accounting</Link></div></CollapseSection>
        </Card>
      )}


      {tab === "documents" && (
        <Card className="p-4">
          <CollapseSection title="Job documents">
          <div className="mt-3"><JobFiles companyId={active.companyId} leadId={lead.id} canEdit={canEdit} linked={[
            ...docs.map((d) => ({ key: `d${d.id}`, title: d.title, category: "Contracts", source: "Documents & Contracts", date: d.created_at, status: d.status, href: "/dashboard/agreements" })),
            ...estimates.map((estimate) => ({ key: `e${estimate.id}`, title: estimate.title, category: "Estimates", source: "Draft estimate", date: estimate.updated_at, to: "/dashboard/estimates", search: { open: estimate.id } })),
            ...proposals.map((p) => ({ key: `p${p.id}`, title: p.summary || "Proposal", category: "Proposals", source: "Stormy proposal", date: p.created_at, to: "/dashboard/proposals", search: { open: p.id, lead: lead.id } })),
            ...reports.map((r) => ({ key: `r${r.id}`, title: `Property Inspection · ${r.condition}`, category: "Inspection", source: "Property Inspections", date: r.date, to: "/dashboard/health-reports", search: { lead: lead.id, inspection: r.id } })),
          ]} /></div></CollapseSection>
        </Card>
      )}

      <AppointmentEditor event={editEvent} leads={leads} open={!!editEvent} onOpenChange={(o) => { if (!o) setEditEvent(null); }} onSave={async (ev) => { if (!await saveRecord("appointments", ev.id, ev)) return; setEvents((p) => p.map((x) => (x.id === ev.id ? ev : x))); setEditEvent(null); toast.success("Appointment changes saved"); }} onDelete={(id) => { setEvents((p) => p.filter((x) => x.id !== id)); setEditEvent(null); }} />

      {/* Saved proposals open in a modal on this page, so the user never leaves the lead. */}
      <Dialog open={openProp != null} onOpenChange={(o) => { if (!o) setOpenProp(null); }}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          {(() => {
            const sel = proposals.find((x) => x.id === openProp);
            if (!sel) return null;
            const docId = `lead-proposal-${sel.id}`;
            return (
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <DialogTitle className="font-display text-sm font-bold text-ink">{sel.summary || "Proposal"}</DialogTitle>
                  {sel.details && <Button size="sm" variant="outline" onClick={() => printProposal(docId)}><Printer className="h-3.5 w-3.5" />Print / PDF</Button>}
                </div>
                {sel.details ? (
                  <div id={docId}><ProposalDocument d={sel.details} who={{ customer: sel.customer, address: sel.address }} company={active.name} date={sel.created_at.slice(0, 10)} /></div>
                ) : sel.body ? (
                  <p className="whitespace-pre-wrap text-sm">{sel.body}</p>
                ) : (
                  <p className="text-sm text-muted-foreground">No content saved on this proposal.</p>
                )}
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}


function Panel({ icon: Icon, title, items, empty, action }: { icon: typeof FileText; title: string; items: React.ReactNode[]; empty: string; action?: React.ReactNode }) {
  return (
    <Card className="p-4">
      <CollapseSection title={<span className="inline-flex items-center gap-2"><Icon className="h-4 w-4" />{title}</span>} actions={action}>
      {items.length ? <ul className="mt-2 space-y-1 text-sm">{items.map((t, i) => <li key={i} className="truncate">{t}</li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">{empty}</p>}
      </CollapseSection>
    </Card>
  );
}

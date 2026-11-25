import { DailyBriefing } from "@/components/app/DailyBriefing";
import { DailyPlanAction } from "@/components/app/DailyPlan";
import { SalesMeetingAction } from "@/components/app/SalesMeetings";
import { DailyReportAction } from "@/components/app/PlanScorecards";
import { AppointmentEditor } from "@/components/app/AppointmentEditor";
import type { CalendarEvent } from "@/lib/crm-demo";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { UserPlus, UserCheck, Ban, Briefcase, DraftingCompass, FileText, DollarSign, Plus, Hammer, CalendarDays, ShieldCheck, ArrowRight, Sun, CloudRain, Cloud, CloudLightning, X, MapPin, Package, Send, Megaphone } from "lucide-react";
import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import { FileUp, MapPinned } from "lucide-react";
import { ClientOnly } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { getForecast, getStormReports } from "@/lib/noaa.functions";
import { formatLocalDateTime, formatMagnitude, formatReportDateTime, nearestHail } from "@/lib/noaa";
const StormMap = lazy(() => import("@/components/app/StormMap").then((m) => ({ default: m.StormMap })));
const skyIcon = (t: string) => /thunder/i.test(t) ? CloudLightning : /rain|shower/i.test(t) ? CloudRain : /cloud/i.test(t) ? Cloud : Sun;
import { useCrm } from "@/components/app/CrmContext";
import { useStormWatch } from "@/components/app/StormWatch";
import type { MapPin as LeadPin, StormMapFocus } from "@/components/app/StormMap";
import { markerFor, markerClass, repColorMap, repInitials, repRoster } from "@/lib/storm-watch";
import { jobStages, usd } from "@/lib/demo-data";
import { layoutFor, nextActions, MAP_HEIGHT, ROLES, expandBlocks, applyOrder, moveUnit, SMALL_UNITS, UNIT_LABEL, type DashUnit, type DashBlock, type DashMode, type DashRole, type NextAction } from "@/lib/dashboard-layout";
import { useEffect, useRef, type ReactNode } from "react";
import { setDashRole, useDashRole, useActualRole, usePerms } from "@/lib/dash-role";
import { useCompany } from "@/lib/company";
import { totals as bookTotals, money } from "@/lib/finance-data";
import { payMood, daysLeftInMonth, goalKey } from "@/lib/pay-bar";
import { useCommissions } from "@/components/app/EarningsCenter";
import { earningsSummary } from "@/lib/phase2";
import { useCompanyRecord } from "@/lib/company-records";
import { EMPTY_LEDGER, assignedOpenTasks, normalizeLedger, normalizeTasks, type Ledger, type TaskList } from "@/lib/stormy-finance";
import { Target, ChevronDown, ChevronUp } from "lucide-react";
import { Zap, CheckSquare, ScanLine, ChevronRight, GripVertical, ArrowUp, ArrowDown, LayoutGrid, RotateCcw, Ruler } from "lucide-react";
import { ToolFace, toolClass, PlateFace } from "@/components/app/Workbench";
import { QuickMeasure } from "@/components/app/QuickMeasure";
import { hailDataState, reportsWithinCompanyArea, stormActivity, stormAffectedAreas, stormAreasOverviewSearch } from "@/lib/storm-activity";
import { stormFocusSearch } from '@/lib/storm-focus';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TeamInvites } from "@/components/app/TeamInvites";
import { canShowTeamInviteAction } from "@/lib/team-invites";
import { useLang } from "@/components/app/Language";
import { useLocalGreeting } from "@/lib/use-local-greeting";

export const Route = createFileRoute("/_authenticated/dashboard/")({
  head: () => ({ meta: [
    { title: "Command Center — StormBuddy" },
    { name: "description", content: "Your StormBuddy CRM command center: saved leads, jobs, hail map, appointments, tasks and pipeline." },
    { property: "og:title", content: "Command Center — StormBuddy" },
    { property: "og:description", content: "Manage your company's saved CRM records, NOAA weather, appointments, tasks and pipeline." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Overview,
});

// KPI order: leads (blue), active jobs (orange), revenue (green), tasks/scheduling (purple), storm opportunities (orange priority).
const plateTones = ["blue", "orange", "green", "yellow", "slate"] as const;
const tones = ["bg-kpi-blue", "bg-kpi-orange", "bg-kpi-green", "bg-warning", "bg-muted-foreground"];
// Original (Modern) look, restored from pre-Workbench baseline.
const mTones = ["bg-kpi-blue", "bg-kpi-orange", "bg-kpi-green", "bg-kpi-purple", "bg-kpi-orange"];
const soft = ["bg-kpi-blue/12 text-kpi-blue", "bg-kpi-orange/15 text-kpi-orange", "bg-kpi-green/15 text-kpi-green", "bg-kpi-purple/12 text-kpi-purple", "bg-kpi-orange/15 text-kpi-orange"];
const stageTone = ["bg-primary/10", "bg-success/10", "bg-warning/15", "bg-cyan/15", "bg-muted"];

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function dateBits(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return { mon: "", day: iso, label: iso };
  const mon = MON[Number(m[2]) - 1] ?? ""; const day = String(Number(m[3]));
  return { mon: mon.toUpperCase(), day, label: `${mon} ${day}` };
}

function Bars({ tone }: { tone: string }) {
  return <div className="flex h-8 items-end gap-0.5">{[40, 70, 55, 90, 65, 100].map((h, i) => <span key={i} className={`w-1.5 rounded-sm ${tone}`} style={{ height: `${h}%` }} />)}</div>;
}

/** Next-action links open the lead's own page when the action is about one lead. */
function ActionLink({ a, className, children }: { a: NextAction; className: string; children: ReactNode }) {
  if (a.leadId) return <Link to="/dashboard/leads/$leadId" params={{ leadId: a.leadId }} className={className}>{children}</Link>;
  return <Link to={a.to} className={className}>{children}</Link>;
}

/**
 * True for ~16s after hail returns (or first appears) so the map box can flash
 * for attention. Remembers the last flashed hail so clicking it isn't nagged.
 */
function useHailReturn(loaded: boolean, sig: string) {
  const [flash, setFlash] = useState(false);
  const prev = useRef<string | null>(null);
  useEffect(() => {
    if (!loaded) return;
    const before = prev.current;
    prev.current = sig;
    if (!sig || sig === before) return;
    if (before !== null && before !== "") return;
    let seen = "";
    try { seen = localStorage.getItem("sb-hail-seen") ?? ""; } catch { /* ignore */ }
    if (seen === sig) return;
    setFlash(true);
    const t = window.setTimeout(() => setFlash(false), 16000);
    return () => window.clearTimeout(t);
  }, [loaded, sig]);
  const dismiss = () => {
    setFlash(false);
    try { localStorage.setItem("sb-hail-seen", sig); } catch { /* ignore */ }
  };
  return { flash, dismiss };
}

function Overview() {
  const perms = usePerms();
  const { clients, leads, jobs, events, setEvents, saveRecord } = useCrm();
  const { hits: leadHits, home, liveHail, liveHailAt, liveHailError, liveHailLoading, liveHailStale, simulated } = useStormWatch();
  const [alert, setAlert] = useState(true);
  const [editEvent, setEditEvent] = useState<CalendarEvent | null>(null);
  const [hailOpen, setHailOpen] = useState(false);
  const navigate = useNavigate();
  const effectiveRole = useDashRole();
  const actualRole = useActualRole();
  const { active, displayName, email, isSuperAdmin } = useCompany();
  const companyName = active.name;
  const companyId = active.companyId;
  const { lang } = useLang();
  const greeting = useLocalGreeting(lang);
  const [measureOpen, setMeasureOpen] = useState(false);
  const [role, setRole] = useState<DashRole>(effectiveRole);
  const [mode, setMode] = useState<DashMode>("simple");
  useEffect(() => { const m = localStorage.getItem("sb-dash-mode"); if (m === "simple" || m === "advanced") setMode(m); }, []);
  useEffect(() => { setRole(effectiveRole); }, [effectiveRole]);
  const pickRole = (r: DashRole) => { setRole(r); setDashRole(r); };
  const pickMode = (m: DashMode) => { setMode(m); localStorage.setItem("sb-dash-mode", m); };
  const layout = layoutFor(role, mode);
  const [saved, setSaved] = useState<string[] | null>(null);
  const [arranging, setArranging] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  useEffect(() => { try { const v = JSON.parse(localStorage.getItem("sb-dash-order") ?? "null"); if (Array.isArray(v)) setSaved(v); } catch { /* ignore */ } }, []);
  const order = applyOrder(expandBlocks(layout.blocks), saved);
  const saveOrder = (o: DashUnit[] | null) => { setSaved(o); if (o) localStorage.setItem("sb-dash-order", JSON.stringify(o)); else localStorage.removeItem("sb-dash-order"); };
  const [taskRecord, setTaskRecord] = useCompanyRecord<TaskList>("tasks", { tasks: [] });
  const today = new Date().toISOString().slice(0, 10);
  const taskRows = normalizeTasks(taskRecord).tasks.filter((task) => !task.due || task.due <= today || task.status === "Open");
  const openTasks = taskRows.filter((task) => task.status === "Open").length;
  const pendingAssignedTasks = assignedOpenTasks(taskRecord, today, [displayName, email]).length;
  const canEditTasks = ["owner", "office", "pm", "sales_manager", "admin"].includes(actualRole);
  const toggleTask = (id: string, done: boolean) => setTaskRecord((current) => ({ tasks: normalizeTasks(current).tasks.map((task) => task.id === id ? { ...task, status: done ? "Done" : "Open", ...(done ? { doneAt: new Date().toISOString() } : {}) } : task) }));
  const forecastQ = useQuery({ queryKey: ["nws-forecast", home.lat, home.lng], queryFn: () => getForecast({ data: { lat: home.lat, lng: home.lng } }), staleTime: 15 * 60_000 });
  const hailQ = useQuery({ queryKey: ["spc", "yesterday"], queryFn: () => getStormReports({ data: { day: "yesterday" } }), staleTime: 5 * 60_000 });
  const todayQ = useQuery({ queryKey: ["spc", "today"], queryFn: () => getStormReports({ data: { day: "today" } }), staleTime: 5 * 60_000 });
  const reports = useMemo(() => [...(todayQ.data?.reports ?? []), ...(hailQ.data?.reports ?? []), ...simulated], [todayQ.data, hailQ.data, simulated]);
  // Tag each hail report with its source day so deep links can open the map on the right day.
  const activity = useMemo(() => stormActivity(reportsWithinCompanyArea([
    ...(todayQ.data?.reports ?? []).map((r) => ({ ...r, day: "today" })),
    ...(hailQ.data?.reports ?? []).map((r) => ({ ...r, day: "yesterday" })),
    ...simulated.map((r) => ({ ...r, day: "today" })),
  ], home), liveHail, liveHailAt), [todayQ.data, hailQ.data, simulated, liveHail, liveHailAt, home]);
  const hail = activity.items;
  const hailTop = hail[0];
  const hailAreas = useMemo(() => stormAffectedAreas(activity, home), [activity, home]);
  const nearestHailMiles = useMemo(() => { const m = hailAreas.map((a) => a.miles).filter((v): v is number => v != null); return m.length ? Math.min(...m) : null; }, [hailAreas]);
  const hailOverview = useMemo(() => stormAreasOverviewSearch(hailAreas), [hailAreas]);
  const hailLoading = hailQ.isLoading || todayQ.isLoading || liveHailLoading;
  const hailError = [todayQ.data?.error, hailQ.data?.error, liveHailError].filter(Boolean).join(" ");
  const hailStatus = hailDataState({ loading: hailLoading, error: !!hailError, stale: liveHailStale, areaCount: hailAreas.length });
  const hailSig = hailTop ? `${liveHailAt ?? ""}|${hailAreas.length}|${hailTop.location}|${hailTop.state}|${hailTop.magnitude}` : "";
  const { flash: hailFlash, dismiss: clearHailFlash } = useHailReturn(!hailLoading, hailSig);
  const repColors = useMemo(() => repColorMap(repRoster(leads)), [leads]);
  const [importFocus, setImportFocus] = useState<StormMapFocus | null>(null);
  const lastImport = useMemo(() => leads.map((l) => l.importBatch).filter((b): b is string => !!b).sort().at(-1) ?? null, [leads]);
  const zoomToBatch = useCallback((batch: string) => {
    const pts = leads.filter((l) => l.importBatch === batch && l.lat != null && l.lng != null).map((l) => [l.lat!, l.lng!] as [number, number]);
    if (!pts.length) return;
    setImportFocus({ lat: pts[0]![0], lng: pts[0]![1], zoom: 14, key: Date.now(), ...(pts.length > 1 ? { bounds: pts } : {}), title: "Imported leads" });
  }, [leads]);
  const urlBatchDone = useRef(false);
  useEffect(() => {
    if (urlBatchDone.current || !leads.length) return;
    const b = new URLSearchParams(window.location.search).get("importBatch");
    if (b) { urlBatchDone.current = true; zoomToBatch(b); }
  }, [leads, zoomToBatch]);
  const pins = useMemo<LeadPin[]>(() => leads.filter((l) => l.lat != null && l.lng != null).map((l) => {
    const h = leadHits.find((x) => x.lead.id === l.id);
    return { id: l.id, name: l.name, address: l.address, lat: l.lat!, lng: l.lng!, marker: markerFor(l), markerClass: markerClass(markerFor(l)), hit: h ? { report: h.report, miles: h.miles } : undefined, rep: l.rep, repColor: repColors[l.rep], repInitials: repInitials(l.rep) };
  }), [leads, leadHits, repColors]);
  const days = (forecastQ.data?.periods ?? []).filter((p) => p.isDaytime).slice(0, 5);
  const now = forecastQ.data?.periods[0];
  const NowIcon = skyIcon(now?.short ?? "");
  const invoicedJobs = jobs.filter((job) => job.stage === 5);
  const statusRows = (["New", "Contacted", "Proposal", "Inspection"] as const).map((st) => ({ st, n: leads.filter((l) => l.status === st).length }));
  const maxStatus = Math.max(1, ...statusRows.map((r) => r.n));
  const revenue = jobs.filter((j) => j.stage === 5).reduce((n, j) => n + j.value, 0);
  const pipelineValue = jobs.filter((j) => j.stage < 5).reduce((n, j) => n + j.value, 0);
  const kpis = [
    { label: "New leads", value: leads.filter((l) => l.status === "New").length, icon: UserPlus, to: "/dashboard/leads" as const },
    { label: "Active jobs", value: jobs.filter((j) => j.stage < 5).length, icon: Briefcase, to: "/dashboard/jobs" as const },
    { label: "Revenue", value: usd(revenue), sub: `${usd(pipelineValue)} in pipeline`, icon: DollarSign, to: "/dashboard/jobs" as const },
    { label: "Open tasks", value: openTasks, icon: CheckSquare, to: "/dashboard/calendar" as const },
    { label: "Storm opportunities", value: leadHits.length, sub: `${activity.spotterReports} reports · ${activity.radarCells} radar cells`, icon: CloudLightning, to: "/dashboard/storm" as const },
  ];
  const actions = nextActions({ leads, hitLeadNames: leadHits.map((h) => h.lead.name), eventsToday: events.slice(0, 1), role });
  const top = actions[0];
  const urgencyTone = { high: "bg-destructive/10 text-destructive", medium: "bg-warning/20 text-warning-ink", low: "bg-primary/10 text-ink-primary" };

  const blocks: Record<DashUnit, ReactNode> = {
    kpis: <><div className="sm-only grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {kpis.map((k, i) => <Link key={k.label} to={k.to} onClick={clearHailFlash} className={`group relative flex items-center gap-3 overflow-hidden rounded-xl border border-border bg-card p-4 pt-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring${k.label === "Storm opportunities" && hailFlash ? " sb-hail-flash" : ""}`}><span className={`absolute inset-x-0 top-0 h-1 ${mTones[i]}`} /><span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl shadow-sm transition-transform group-hover:scale-105 ${soft[i]}`}><k.icon className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{k.label}</p><p className="text-xl font-extrabold">{k.value}</p>{k.sub && <p className="truncate text-[10px] text-muted-foreground">{k.sub}</p>}</div>{mode === "advanced" && (i === 0 || i === 1 || i === 3) && <Bars tone={mTones[i]!} />}<ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" /></Link>)}
    </div><div className="wb-only grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5 [&>*:last-child]:col-span-2 lg:[&>*:last-child]:col-span-1">
      {kpis.map((k, i) => <Link key={k.label} to={k.to} onClick={clearHailFlash} className={`group wb-plate${k.label === "Storm opportunities" && hailFlash ? " sb-hail-flash" : ""}`}><PlateFace tone={plateTones[i]!} label={k.label} value={k.value} sub={k.sub} icon={k.icon} extra={mode === "advanced" && (i === 0 || i === 1 || i === 3) ? <span className="hidden sm:block"><Bars tone={tones[i]!} /></span> : undefined} /></Link>)}
    </div></>,
    map: <div>
      <div className="mb-2 flex flex-wrap items-center justify-end gap-2 text-xs">
        {lastImport && <Button size="sm" variant="outline" onClick={() => zoomToBatch(lastImport)}><MapPinned />Zoom to last import ({leads.filter((l) => l.importBatch === lastImport && l.lat != null).length})</Button>}
        <Button size="sm" variant="outline" asChild><Link to="/dashboard/leads" search={{ import: "1" } as never}><FileUp />Import CSV</Link></Button>
      </div>
      <section className="relative isolate min-w-0 overflow-hidden rounded-xl">
        <ClientOnly fallback={<div className="h-[300px] rounded-lg border border-border bg-muted" />}><Suspense fallback={<div className="h-[300px] rounded-lg border border-border bg-muted" />}>
          <StormMap reports={reports} alerts={[]} pins={pins} focus={importFocus} home={home} liveHail={liveHail} height={MAP_HEIGHT[layout.mapSize]} onSelectPin={(p) => void navigate({ to: "/dashboard/leads/$leadId", params: { leadId: p.id } })} />
        </Suspense></ClientOnly>
        {hailStatus !== "ready" ? (
          <div className="absolute left-14 top-14 z-[500] max-w-[calc(100%-5rem)] rounded-full border border-border/60 bg-card/90 px-3 py-1 text-[11px] text-muted-foreground shadow-sm backdrop-blur-sm">
            <span>{hailStatus === "loading" ? "Loading hail reports and company-area radar…" : hailStatus === "unavailable" ? `Hail data unavailable · ${hailError}` : hailStatus === "stale" ? "Radar hail is stale; outdated cells are paused. No current company-area hail is shown." : "No recent hail in the company area · NOAA sources checked"}</span>{" "}
            <Link to="/dashboard/storm" className="font-semibold text-foreground hover:underline">Storm tracker →</Link>
          </div>
        ) : !hailOpen ? (
          <div className="absolute left-14 top-14 z-[500] flex max-w-[calc(100%-5rem)] items-start gap-1">
            <Button size="sm" variant="outline" aria-label={hailAreas.length > 1 ? `View overview of ${hailAreas.length} hail affected areas` : "View selected hail detection"} onClick={() => { if (hailOverview) void navigate({ to: "/dashboard/storm", search: hailOverview }); }} className="flex h-auto max-w-full flex-wrap items-center gap-2 rounded-lg bg-card/90 px-3 py-1 text-[11px] font-bold text-ink-primary backdrop-blur-sm sb-hail-flash">
              Hail detected{hailTop && <span className="font-semibold text-foreground">· {hailAreas.length} {hailAreas.length === 1 ? "detection" : "separate detections"} · up to {formatMagnitude(hailTop).replace(" hail", "")}{hailTop.source === "radar" ? " estimated" : " reported"}{nearestHailMiles != null ? ` · nearest ${Math.round(nearestHailMiles)} mi` : ""}</span>}
              {hailFlash && <span className="sb-hail-dot rounded-full bg-kpi-orange/25 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-kpi-orange">New</span>}
            </Button>
            <Button size="icon" variant="outline" aria-label="Show hail affected areas" aria-expanded={hailOpen} onClick={() => setHailOpen(true)} className="h-8 w-8 shrink-0 bg-card/90"><ChevronDown className="h-4 w-4" /></Button>
          </div>
        ) : (
        <section aria-label="Hail Affected Areas" className="absolute left-14 top-14 z-[700] flex max-h-[calc(100%-4.5rem)] w-[min(22rem,calc(100%-5rem))] flex-col overflow-hidden rounded-lg border border-border bg-card/95 p-3 text-xs shadow-lift backdrop-blur-sm sb-hail-flash">
          <Button size="sm" variant="ghost" aria-expanded={hailOpen} onClick={() => setHailOpen(false)} className="flex h-auto w-full justify-between gap-2 p-0 text-left text-xs font-bold text-ink-primary">Hail Affected Areas<ChevronUp className="h-3.5 w-3.5 shrink-0" /></Button>
          <p className="mt-1 text-muted-foreground">{activity.spotterReports} company-area spotter {activity.spotterReports === 1 ? "report" : "reports"} · today/yesterday; {activity.radarCells} radar cells · 24-hour window{liveHailAt ? ` ending ${formatLocalDateTime(liveHailAt)} (NOAA MRMS product end time; hail may have fallen any time in the prior 24 h)` : ""}. Area is 250 mi around the company. Radar sizes are estimates.</p>
          {hailError && <p role="status" className="mt-2 rounded-md bg-warning/15 p-2 text-warning-ink">{hailError} Available non-stale data remains listed.</p>}
          <div className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain">
            {hailAreas.slice(0, 30).map((area) => <Link key={area.report.eventId} to="/dashboard/storm" search={stormFocusSearch(area.report)} onClick={clearHailFlash} aria-label={`View ${area.label}, ${formatMagnitude(area.report)}`} className="flex items-start justify-between gap-2 rounded-md bg-muted px-2 py-2 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="min-w-0"><span className="block font-semibold text-foreground">{area.label}</span><span className="mt-0.5 block text-[10px] text-muted-foreground">{area.report.source === "radar" ? `NOAA MRMS 24 h window ending ${formatLocalDateTime(area.report.observedAt)}` : `${area.report.source === "simulated" ? "SIMULATED TEST · " : "SPC report · "}${formatReportDateTime(area.report)}`}</span></span>
              <span className="shrink-0 font-semibold text-ink-primary">{formatMagnitude(area.report).replace(" hail", "")}</span>
            </Link>)}
          </div>
          {hailAreas.length > 30 && <p className="mt-1 text-[10px] text-muted-foreground">Showing 30 of {hailAreas.length} areas, largest first. Overview fits every valid area.</p>}
          {hailOverview && <Button asChild size="sm" variant="hero" className="mt-2 w-full shrink-0" onClick={clearHailFlash}><Link to="/dashboard/storm" search={hailOverview}>{hailAreas.length > 1 ? `View all ${hailAreas.length} affected areas` : "View affected area"}</Link></Button>}
        </section>
        )}
      </section>
    </div>,
    appointments: <><section className="sm-only overflow-hidden rounded-xl border border-border bg-card shadow-sm"><div className="flex items-center justify-between border-b border-border bg-kpi-purple/8 px-4 py-3"><h3 className="flex items-center gap-2 text-sm font-bold"><span className="grid h-7 w-7 place-items-center rounded-lg bg-kpi-purple/15 text-kpi-purple"><CalendarDays className="h-4 w-4" /></span>Upcoming appointments</h3><Link to="/dashboard/calendar" className="text-xs font-semibold text-ink-primary">See all</Link></div><div className="space-y-2 p-3">{events.slice(0, 3).map((e) => <button key={e.id} onClick={() => setEditEvent(e)} className="group flex w-full items-start gap-3 rounded-lg border border-border/60 bg-muted/30 px-3 py-2.5 text-left text-sm transition hover:border-kpi-purple/40 hover:bg-card hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-kpi-purple/12 text-kpi-purple"><CalendarDays className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate font-semibold group-hover:text-ink-primary">{e.title}</p><p className="truncate text-xs text-muted-foreground">{e.client} · {e.date} · {e.time}</p></div><ChevronRight className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" /></button>)}</div></section><section className="wb-only wbp wbp-planner"><span aria-hidden="true" className="wbp-rings"><i /><i /><i /></span><span aria-hidden="true" className="wbp-ribbon" /><div className="wbp-page"><div className="wbp-head"><h3 className="wbp-title">Upcoming appointments</h3><Link to="/dashboard/calendar" className="wbp-link">See all<ChevronRight className="h-3.5 w-3.5" /></Link></div>{events.length === 0 && <p className="wbp-sub py-3">No appointments scheduled.</p>}{events.slice(0, 3).map((e) => { const d = dateBits(e.date); return <button type="button" key={e.id} onClick={() => setEditEvent(e)} className="wbp-row"><span className="wbp-cal" aria-hidden="true"><small>{d.mon}</small><b>{d.day}</b></span><span className="min-w-0 flex-1"><span className="wbp-row-title">{e.title}</span><span className="wbp-sub">{e.client} · {d.label} · {e.time}</span></span></button>; })}</div></section></>,
    tasks: <><section className="sm-only overflow-hidden rounded-xl border border-border bg-card shadow-sm"><div className="flex items-center justify-between border-b border-border bg-kpi-blue/8 px-4 py-3"><h3 className="flex items-center gap-2 text-sm font-bold"><span className="grid h-7 w-7 place-items-center rounded-lg bg-kpi-blue/15 text-kpi-blue"><CheckSquare className="h-4 w-4" /></span>Today's tasks</h3><span className="rounded-full bg-kpi-blue/12 px-2 py-0.5 text-[10px] font-bold text-kpi-blue">{openTasks} open</span></div><div className="space-y-2 p-3">{taskRows.length === 0 && <p className="text-xs text-muted-foreground">No saved tasks need attention.</p>}{taskRows.map((task) => <label key={task.id} className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-xs font-medium transition ${task.status === "Done" ? "border-border/40 bg-muted/20 text-muted-foreground line-through" : "border-border/60 bg-muted/30 hover:border-kpi-blue/40 hover:bg-card hover:shadow-sm"} ${canEditTasks ? "cursor-pointer" : "opacity-70"}`}><input type="checkbox" className="h-4 w-4 accent-[var(--kpi-blue)]" disabled={!canEditTasks} checked={task.status === "Done"} onChange={(event) => toggleTask(task.id, event.target.checked)} /><span>{task.title}<span className="block text-[10px] font-normal text-muted-foreground">{task.assignee}{task.due ? ` · due ${task.due}` : ""}</span></span></label>)}</div></section><section className="wb-only wbp wbp-clipboard"><span aria-hidden="true" className="wbp-clip"><i /><i /></span><div className="wbp-page"><div className="wbp-head"><h3 className="wbp-title">Today's tasks</h3><span className="wbp-pill">{openTasks} open</span></div>{taskRows.length === 0 && <p className="wbp-sub py-3">No saved tasks need attention.</p>}{taskRows.map((task) => <label key={task.id} className={`wbp-check ${task.status === "Done" ? "is-done" : ""}`}><input type="checkbox" disabled={!canEditTasks} checked={task.status === "Done"} onChange={(event) => toggleTask(task.id, event.target.checked)} /><span>{task.title}<small className="block">{task.assignee}{task.due ? ` · due ${task.due}` : ""}</small></span></label>)}<Link to="/dashboard/calendar" className="wbp-link wbp-foot">View tasks<ChevronRight className="h-3.5 w-3.5" /></Link></div></section></>,
    activity: <><section className="sm-only overflow-hidden rounded-xl border border-border bg-card shadow-sm"><div className="flex items-center justify-between border-b border-border bg-kpi-green/8 px-4 py-3"><h3 className="flex items-center gap-2 text-sm font-bold"><span className="grid h-7 w-7 place-items-center rounded-lg bg-kpi-green/15 text-kpi-green"><UserPlus className="h-4 w-4" /></span>Recent activity</h3><Link to="/dashboard/leads" className="text-xs font-semibold text-ink-primary">See all</Link></div><div className="space-y-2 p-3">{leads.slice(0, 4).map((l, i) => <Link key={l.id} to="/dashboard/leads/$leadId" params={{ leadId: l.id }} className="group flex items-center gap-3 rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs transition hover:border-kpi-green/40 hover:bg-card hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[10px] font-extrabold ${i % 2 ? "bg-kpi-orange/15 text-kpi-orange" : "bg-kpi-green/15 text-kpi-green"}`}>{l.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}</span><div className="min-w-0 flex-1"><p className="truncate font-semibold group-hover:text-ink-primary">{l.name}</p><p className="truncate text-[10px] text-muted-foreground">New lead</p></div><ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" /></Link>)}</div></section><section className="wb-only wbp wbp-logbook"><div className="wbp-page"><div className="wbp-head"><h3 className="wbp-title">Recent activity</h3><Link to="/dashboard/leads" className="wbp-link">See all<ChevronRight className="h-3.5 w-3.5" /></Link></div>{leads.length === 0 && <p className="wbp-sub py-3">No activity yet.</p>}{leads.slice(0, 4).map((l, i) => <Link key={l.id} to="/dashboard/leads/$leadId" params={{ leadId: l.id }} className="wbp-row"><span className={`wbp-avatar wbp-av${i % 4}`}>{l.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}</span><span className="min-w-0 flex-1"><span className="wbp-row-title">{l.name}</span><span className="wbp-sub">New lead</span></span></Link>)}</div></section></>,
    pipeline: <div className="grid gap-4 xl:grid-cols-[1.9fr_1fr]">
      <section className="min-w-0 rounded-xl border border-border bg-card p-4"><div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-bold">Projects pipeline</h3><Link to="/dashboard/jobs" className="flex items-center gap-1 text-xs font-semibold text-ink-primary">View all <ArrowRight className="h-3 w-3" /></Link></div><div className="flex gap-3 overflow-x-auto pb-2">{jobStages.slice(0, 5).map((stage, i) => <div key={stage} className="min-w-44 flex-1"><div className={`mb-2 flex items-center justify-between rounded-md p-2 text-xs font-bold ${stageTone[i]}`}><span className="whitespace-nowrap">{stage}</span><span className="rounded-full bg-card px-2">{jobs.filter((j) => j.stage === i).length}</span></div>{jobs.filter((j) => j.stage === i).slice(0, 2).map((j) => <article key={j.id} className="mb-2 rounded-lg border border-border p-3"><p className="truncate text-xs font-semibold">{j.customer}</p><p className="mt-1 text-[11px] text-muted-foreground">{j.type}</p></article>)}{jobs.filter((j) => j.stage === i).length === 0 && <p className="text-xs text-muted-foreground">None yet</p>}</div>)}</div></section>
      <section className="rounded-xl border border-border bg-card p-4"><h3 className="mb-3 text-sm font-bold">More shortcuts</h3><div className="grid grid-cols-3 gap-3">{([{ to: "/dashboard/leads", label: "New lead", icon: Plus, c: "bg-primary/10 text-ink-primary" }, { to: "/dashboard/jobs", label: "New job", icon: Hammer, c: "bg-success/15 text-success" }, { to: "/dashboard/calendar", label: "Schedule inspection", icon: CalendarDays, c: "bg-warning/20 text-warning-ink", search: { new: true, category: "Inspection" } }, { to: "/dashboard/materials", label: "Order materials", icon: Package, c: "bg-ink-primary/10 text-ink-primary" }, { to: "/dashboard/estimates", label: "Send estimate", icon: Send, c: "bg-cyan/15 text-ink-primary" }, { to: "/dashboard/marketplace", label: "Launch marketing", icon: Megaphone, c: "bg-destructive/10 text-destructive" }] as const).map((a) => <Link key={a.label} to={a.to} search={"search" in a ? a.search : {}} className={`flex h-24 flex-col items-center justify-center gap-2 rounded-xl text-center text-xs font-semibold ${a.c}`}><a.icon className="h-5 w-5" />{a.label}</Link>)}</div><Link to="/dashboard/harborshield" className="mt-3 flex items-center gap-2 text-xs font-semibold text-ink-primary"><ShieldCheck className="h-3 w-3" />Connect a client to HarborShield 360</Link></section>
    </div>,
    revenue: <section className="rounded-xl border border-border bg-card p-4"><div className="flex justify-between"><div><h3 className="text-sm font-bold">Invoiced</h3><p className="text-[11px] text-muted-foreground">{invoicedJobs.length} saved jobs marked Invoiced</p></div></div>
        {invoicedJobs.length === 0 ? <p className="mt-8 text-sm text-muted-foreground">No jobs are marked Invoiced yet.</p> : <><div className="mt-4 flex h-48 items-end gap-2 border-b border-border">{invoicedJobs.map((job) => <div key={job.id} className="flex h-full flex-1 flex-col items-center justify-end" title={`${job.customer}: ${usd(job.value)}`}><div className="w-4 rounded-t bg-primary" style={{ height: `${Math.max(2, Math.round((job.value / Math.max(...invoicedJobs.map((item) => item.value), 1)) * 192))}px` }} /></div>)}</div>
        <div className="mt-1 flex gap-2 text-[10px] text-muted-foreground">{invoicedJobs.map((job) => <span key={job.id} className="flex-1 truncate text-center">{job.id}</span>)}</div></>}
      </section>,
    leadStatus: <section className="rounded-xl border border-border bg-card p-4"><div className="flex justify-between"><h3 className="text-sm font-bold">Lead status</h3><span className="text-[11px] text-muted-foreground">Saved leads</span></div>
        <div className="mt-4 space-y-4">{statusRows.map((r) => <div key={r.st} className="flex items-center gap-3 text-xs"><span className="w-20">{r.st}</span><div className="h-2 flex-1 rounded-full bg-muted"><div className="h-2 rounded-full bg-primary" style={{ width: `${(r.n / maxStatus) * 100}%` }} /></div><span className="w-6 text-right font-semibold">{r.n}</span></div>)}</div>
      </section>,
    harbor: <section className="theme-harbor rounded-xl border border-border bg-background p-5 text-foreground">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-cyan/15 text-ink-primary"><ShieldCheck className="h-5 w-5" /></span>
          <div>
            <h3 className="text-base font-bold">HarborShield 360</h3>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Your clients' dashboard for life — home, auto, family, documents, vendors and claims in one place. Included with the First on the Door package: give it to every client under your brand, and stay the first call when a storm hits.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm"><Link to="/dashboard/harborshield">Connect a client</Link></Button>
          <Button asChild size="sm" variant="outline"><a href="https://www.harborshield360.com/" target="_blank" rel="noreferrer">Visit HarborShield 360</a></Button>
        </div>
      </div>
      <div className="mt-4 grid gap-2 text-xs sm:grid-cols-5">{["Home", "Auto", "Family", "Documents", "Vendors & claims"].map((t) => <div key={t} className="rounded-md bg-primary/10 p-3 font-semibold text-ink-primary">{t}</div>)}</div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-sm">
        <p className="text-muted-foreground"><strong>{clients.filter((c) => c.harbor.toLowerCase().includes("connected")).length} of {clients.length}</strong> clients marked HarborShield connected in saved CRM records.</p>
        <p className="text-xs text-muted-foreground">External account creation and sync require the verified HarborShield connection.</p>
      </div>
    </section>,
  };

  const wrap = (u: DashUnit, i: number) => !arranging ? <div key={u} className="min-w-0">{blocks[u]}</div> : <div key={u} draggable onDragStart={() => setDragIdx(i)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (dragIdx !== null) saveOrder(moveUnit(order, dragIdx, i)); setDragIdx(null); }} onDragEnd={() => setDragIdx(null)} className={`relative min-w-0 cursor-grab rounded-xl ring-2 ring-dashed ring-primary/50 ring-offset-2 ring-offset-background ${dragIdx === i ? "opacity-40" : ""}`}>
    <div className="absolute -top-3 left-3 z-[600] flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-bold shadow"><GripVertical className="h-3.5 w-3.5 text-muted-foreground" />{UNIT_LABEL[u]}
      <button type="button" aria-label={`Move ${UNIT_LABEL[u]} up`} disabled={i === 0} onClick={() => saveOrder(moveUnit(order, i, i - 1))} className="rounded p-0.5 hover:bg-muted disabled:opacity-30"><ArrowUp className="h-3 w-3" /></button>
      <button type="button" aria-label={`Move ${UNIT_LABEL[u]} down`} disabled={i === order.length - 1} onClick={() => saveOrder(moveUnit(order, i, i + 1))} className="rounded p-0.5 hover:bg-muted disabled:opacity-30"><ArrowDown className="h-3 w-3" /></button>
    </div>
    <div className="pointer-events-none">{blocks[u]}</div>
  </div>;
  // Neighbouring small panels share a row; revenue + lead status sit side by side when adjacent.
  const rendered: ReactNode[] = [];
  for (let i = 0; i < order.length; i++) {
    const u = order[i]!;
    if (SMALL_UNITS.includes(u)) { const g: ReactNode[] = []; let j = i; while (j < order.length && SMALL_UNITS.includes(order[j]!)) { g.push(wrap(order[j]!, j)); j++; } rendered.push(<div key={`g-${u}`} className={`grid gap-4 ${g.length === 3 ? "md:grid-cols-3" : g.length === 2 ? "md:grid-cols-2" : ""}`}>{g}</div>); i = j - 1; continue; }
    const nx = order[i + 1];
    if ((u === "revenue" && nx === "leadStatus") || (u === "leadStatus" && nx === "revenue")) { rendered.push(<div key={u} className="grid gap-4 xl:grid-cols-[1.9fr_1fr]">{wrap(u, i)}{wrap(nx, i + 1)}</div>); i++; continue; }
    rendered.push(wrap(u, i));
  }

  return <div className="space-y-4 pb-24">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><p className="text-[11px] font-bold uppercase tracking-widest text-ink-primary">Command center · {ROLES.find((r) => r.id === role)?.label}</p><h2 className="mt-1 text-2xl font-extrabold"><span translate="no">{greeting}, </span>{companyName}!</h2></div>
      <div className="flex flex-wrap items-center gap-2">
        <DailyPlanAction displayedRole={role} />
        <DailyReportAction displayedRole={role} />
        <SalesMeetingAction displayedRole={role} />
        <AddTeammateAction displayedRole={role} />
        {actualRole === "owner" && <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground" title="Preview only — access is set in Team & access">Preview as
          <select aria-label="Dashboard role" className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground" value={role} onChange={(e) => pickRole(e.target.value as DashRole)}>{ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select>
        </label>}
        <Button size="sm" variant={arranging ? "default" : "outline"} onClick={() => setArranging((v) => !v)}><LayoutGrid className="mr-1 h-4 w-4" />{arranging ? "Done arranging" : "Rearrange"}</Button>
        {arranging && saved && <Button size="sm" variant="ghost" onClick={() => saveOrder(null)}><RotateCcw className="mr-1 h-4 w-4" />Reset</Button>}
        <div role="group" aria-label="Display" className="flex rounded-md border border-input p-0.5">{(["simple", "advanced"] as const).map((m) => <button key={m} onClick={() => pickMode(m)} className={`rounded px-3 py-1.5 text-xs font-semibold capitalize ${mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{m}</button>)}</div>
      </div>
    </div>

    <RoleStrip role={role} />
    <DailyBriefing role={role} newLeads={leads.filter((l) => l.status === "New").length} activeJobs={jobs.filter((j) => j.stage < 5).length} stormHits={leadHits.length} pendingTasks={pendingAssignedTasks} />

    <section className="sm-only grid gap-3 lg:grid-cols-[1.4fr_1fr] lg:items-center">
      <div className="rounded-xl border-2 border-primary bg-card p-4 shadow-sm">
        <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-widest text-ink-primary"><Zap className="h-3.5 w-3.5" />Your next action</p>
        {top ? <ActionLink a={top} className="mt-2 flex items-center justify-between gap-3"><div><p className="text-xl font-extrabold">{top.title}</p><p className="text-sm text-muted-foreground">{top.detail}</p></div><ChevronRight className="h-6 w-6 shrink-0 text-ink-primary" /></ActionLink> : <p className="mt-2 text-lg font-bold">You're all caught up.</p>}
        {actions.length > 1 && <ul className="mt-3 space-y-1 border-t border-border pt-3">{actions.slice(1, mode === "simple" ? 3 : 5).map((a) => <li key={a.id}><ActionLink a={a} className="flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-muted"><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${urgencyTone[a.urgency]}`}>{a.urgency}</span><span className="flex-1 truncate font-medium">{a.title}</span><span className="hidden truncate text-xs text-muted-foreground sm:inline">{a.detail}</span></ActionLink></li>)}</ul>}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {([{ to: "/dashboard/leads", label: "Add Lead", hint: "New prospect", icon: UserPlus, tile: "bg-kpi-blue/12 text-kpi-blue", edge: "hover:border-kpi-blue/50" }, { to: "/dashboard/jobs", label: "Create Job", hint: "Book the work", icon: Hammer, tile: "bg-kpi-orange/15 text-kpi-orange", edge: "hover:border-kpi-orange/50" }, { to: "/dashboard/estimates", label: "Create Estimate", hint: "Measure & quote", icon: ScanLine, tile: "bg-kpi-green/15 text-kpi-green", edge: "hover:border-kpi-green/50" }, { to: "/dashboard/plan-builder", label: "Plan Builder", hint: "Additions & garages", icon: DraftingCompass, tile: "bg-kpi-purple/12 text-kpi-purple", edge: "hover:border-kpi-purple/50" }] as const).map((a) => a.label === "Plan Builder" && !isSuperAdmin ? <button key={a.label} type="button" disabled aria-disabled="true" aria-label="Plan Builder — Coming Soon" className="relative flex min-h-24 cursor-not-allowed flex-col gap-2 overflow-hidden rounded-xl border border-border bg-card p-3 text-left opacity-80"><span className={`grid h-9 w-9 place-items-center rounded-lg ${a.tile}`}><a.icon className="h-4 w-4" /></span><span className="mt-auto"><span className="block text-sm font-bold">{a.label}</span><span className="block text-[11px] text-muted-foreground">{a.hint}</span></span><span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-card/90 font-bold text-ink"><Ban className="h-7 w-7" /><span>Coming Soon</span></span></button> : <Link key={a.label} to={a.to} search={a.label === "Create Estimate" ? { new: true } : {}} className={`group flex min-h-24 flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${a.edge}`}><span className="flex items-start justify-between gap-2"><span className={`grid h-9 w-9 place-items-center rounded-lg transition-transform group-hover:scale-105 ${a.tile}`}><a.icon className="h-4 w-4" /></span><ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" /></span><span className="mt-auto"><p className="text-sm font-bold">{a.label}</p><p className="text-[11px] text-muted-foreground">{a.hint}</p></span></Link>)}
        <button type="button" onClick={() => setMeasureOpen(true)} className="group flex min-h-24 flex-col gap-2 rounded-xl border border-border bg-card p-3 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-kpi-purple/50 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className="flex items-start justify-between gap-2"><span className="grid h-9 w-9 place-items-center rounded-lg bg-kpi-purple/12 text-kpi-purple transition-transform group-hover:scale-105"><Ruler className="h-4 w-4" /></span><ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" /></span><span className="mt-auto"><p className="text-sm font-bold">Measure a Roof</p><p className="text-[11px] text-muted-foreground">Address only, no lead</p></span></button>
      </div>
      {perms("jobs") !== "none" && <Link to="/dashboard/materials" search={{}} className="w-fit max-w-full inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold shadow-sm hover:border-primary"><Package className="h-4 w-4 text-ink-primary" />Order Materials<span className="text-xs font-normal text-muted-foreground">pick a job, review, save draft</span><ChevronRight className="h-4 w-4" /></Link>}
    </section>
    <section className="wb-only grid gap-6 2xl:grid-cols-[0.85fr_1.6fr] 2xl:items-center">
      <div className="cb-frame">
        <div className="cb-board">
          <p className="cb-kicker"><Zap className="cb-bolt" aria-hidden="true" />Your next action</p>
          {top ? <ActionLink a={top} className="cb-main"><span className="min-w-0"><span className="cb-title">{top.title}</span><span className="cb-sub">{top.detail}</span></span><svg viewBox="0 0 48 24" className="cb-arrow" aria-hidden="true"><path d="M2 12.5 44 11.5M33 3l11 8.5L34 21" /></svg></ActionLink> : <p className="cb-title">You're all caught up.</p>}
          {actions.length > 1 && <ul className="cb-list">{actions.slice(1, mode === "simple" ? 3 : 5).map((a) => <li key={a.id}><ActionLink a={a} className="cb-row"><span className={`cb-badge cb-${a.urgency}`}>{a.urgency}</span><span className="cb-row-title">{a.title}</span><span className="cb-row-detail">{a.detail}</span></ActionLink></li>)}</ul>}
        </div>
        <div className="cb-tray" aria-hidden="true"><i className="cb-chalk" /><i className="cb-chalk" /><i className="cb-chalk cb-chalk-y" /><i className="cb-eraser" /></div>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-6 xl:grid-cols-5">
        {([{ to: "/dashboard/leads", label: "Add Lead", hint: "New prospect", kind: "lead" }, { to: "/dashboard/jobs", label: "Create Job", hint: "Book the work", kind: "job" }, { to: "/dashboard/estimates", label: "Create Estimate", hint: "Measure & quote", kind: "estimate" }, { to: "/dashboard/plan-builder", label: "Plan Builder", hint: "Additions & garages", kind: "plan" }] as const).map((a) => a.label === "Plan Builder" && !isSuperAdmin ? <button key={a.label} type="button" disabled aria-disabled="true" aria-label="Plan Builder — Coming Soon" className={`${toolClass(a.kind)} relative cursor-not-allowed overflow-hidden opacity-80`}><ToolFace kind={a.kind} label={a.label} hint={a.hint} /><span className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 bg-card/90 font-bold text-ink"><Ban className="h-8 w-8" /><span>Coming Soon</span></span></button> : <Link key={a.label} to={a.to} search={a.label === "Create Estimate" ? { new: true } : {}} className={toolClass(a.kind)}><ToolFace kind={a.kind} label={a.label} hint={a.hint} /></Link>)}
        <button type="button" onClick={() => setMeasureOpen(true)} className={toolClass("measure")}><ToolFace kind="measure" label="Measure a Roof" hint="Address only, no lead" /></button>
      </div>
      {perms("jobs") !== "none" && <Link to="/dashboard/materials" search={{}} className="wb-order-chip w-fit max-w-full inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold shadow-sm hover:border-primary"><Package className="h-4 w-4 text-ink-primary" />Order Materials<span className="text-xs font-normal text-muted-foreground">pick a job, review, save draft</span><ChevronRight className="h-4 w-4" /></Link>}
    </section>

    {mode === "advanced" && <>      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-card px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2"><NowIcon className="h-8 w-8 text-warning" /><div><p className="text-lg font-bold">{now ? `${now.temp}°${now.unit}` : "—"} <span className="text-xs font-normal text-muted-foreground">{now?.short}</span></p><p className="flex items-center gap-1 text-[11px] text-muted-foreground"><MapPin className="h-3 w-3" />{home.address}</p></div></div>
        {now && <p className="text-[11px] text-muted-foreground">💧 {now.precip ?? 0}% · 💨 {now.wind}</p>}
        <div className="flex gap-1">{days.map((d, i) => { const I = skyIcon(d.short); return <div key={d.name} title={d.short} className={`w-12 rounded-md p-1 text-center text-[10px] ${i === 0 ? "border border-primary" : ""}`}><p className="font-bold uppercase">{i === 0 ? "Today" : d.name.slice(0, 3)}</p><I className="mx-auto my-0.5 h-4 w-4 text-warning" /><p>{d.temp}°</p></div>; })}</div>
        {forecastQ.isLoading && <p className="text-xs text-muted-foreground">Loading NWS forecast…</p>}
        {forecastQ.data?.error && <p className="text-xs text-muted-foreground">{forecastQ.data.error}</p>}
      </div>
    <p className="text-xs text-muted-foreground">CRM panels use your saved company records. Weather, hail reports and the forecast come from NOAA; any simulated storm alert is identified separately.</p></>}
    {arranging && <p className="rounded-lg border border-dashed border-primary/50 bg-primary/5 px-3 py-2 text-xs font-medium">Drag any box to a new spot, or use the arrows. Your layout is saved on this device.</p>}
    {rendered}
    <AppointmentEditor event={editEvent} leads={leads} open={!!editEvent} onOpenChange={(o) => { if (!o) setEditEvent(null); }} onSave={async (ev) => { if (!await saveRecord("appointments", ev.id, ev)) return; setEvents((p) => p.map((x) => (x.id === ev.id ? ev : x))); setEditEvent(null); }} onDelete={(id) => { setEvents((p) => p.filter((x) => x.id !== id)); setEditEvent(null); }} />
    <QuickMeasure companyId={companyId} open={measureOpen} onOpenChange={setMeasureOpen} />
    {mode === "simple" && <p className="text-center text-xs text-muted-foreground">Want revenue charts, the full pipeline and more? Switch to <button className="font-semibold text-ink-primary underline" onClick={() => pickMode("advanced")}>Advanced</button>.</p>}
  </div>;
}

function AddTeammateAction({ displayedRole }: { displayedRole: DashRole }) {
  const { active } = useCompany();
  const [open, setOpen] = useState(false);
  // The real role controls access; the displayed role also hides this in sales/crew previews.
  if (!canShowTeamInviteAction(active.role, displayedRole)) return null;
  return <>
    <Button size="sm" className="sm-only min-h-9" onClick={() => setOpen(true)} title="Invite a teammate by email"><UserPlus className="mr-1 h-4 w-4" />Add teammate</Button>
    <button type="button" onClick={() => setOpen(true)} aria-label="Add teammate — invite by email" title="Invite a teammate by email" className="wb-only wb-hardhat group">
      <svg viewBox="0 0 64 44" className="wb-hardhat-svg" aria-hidden="true">
        <defs><linearGradient id="hh-shell" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="oklch(0.9 0.16 90)" /><stop offset="1" stopColor="oklch(0.72 0.17 70)" /></linearGradient></defs>
        <path d="M10 32c0-13 9.5-22 22-22s22 9 22 22z" fill="url(#hh-shell)" stroke="oklch(0.35 0.06 60)" strokeWidth="1.6" />
        <path d="M28 10.5h8V31h-8z" fill="oklch(0.82 0.15 85)" stroke="oklch(0.35 0.06 60)" strokeWidth="1.2" />
        <path d="M18 18c2-3 5-5 8-6" stroke="oklch(1 0 0 / .55)" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        <rect x="3" y="31" width="58" height="6" rx="3" fill="oklch(0.78 0.16 75)" stroke="oklch(0.35 0.06 60)" strokeWidth="1.6" />
        <circle cx="52" cy="11" r="9" fill="oklch(0.55 0.15 150)" stroke="oklch(0.98 0 0)" strokeWidth="2" />
        <path d="M52 6.5v9M47.5 11h9" stroke="oklch(0.99 0 0)" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
      <span className="wb-hardhat-label">Add teammate</span>
    </button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>Add teammates</DialogTitle><DialogDescription>Each invite is tied to one email address, expires, and can be resent or cancelled.</DialogDescription></DialogHeader>
        <TeamInvites showMembers={false} />
      </DialogContent>
    </Dialog>
  </>;
}

function RoleStrip({ role }: { role: DashRole }) {
  if (role === "sales") return <SalesRoleStrip />;
  if (role === "pm") return <Link to="/dashboard/team" className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-sm hover:border-primary"><div><p className="text-[11px] font-bold uppercase tracking-widest text-ink-primary">My team</p><p className="text-sm text-muted-foreground">Assign company members to your team and watch their jobs move.</p></div><ChevronRight className="h-5 w-5 text-ink-primary" /></Link>;
  if (role === "office") return <OfficeRoleStrip />;
  return null;
}

function SalesRoleStrip() {
  const { leads } = useCrm();
  const { list: rows } = useCommissions();
  const list = rows.map((commission) => ({ ...commission, rep: "me" }));
  const pay = earningsSummary(list, "me", { leadsAssigned: leads.length, goal: 0 });
  const latestSale = list.filter((commission) => commission.signedOn).map((commission) => commission.signedOn!).sort().at(-1) ?? null;
  const { mood, days } = payMood(latestSale);
  const note = days === null ? "No sale on record yet" : days === 0 ? "Sold today" : `Last sale ${days} day${days === 1 ? "" : "s"} ago`;
  const waiting = pay.approved + pay.earned + pay.projected;
  return <><div className="sbw-modern flex flex-wrap items-stretch gap-3"><Link to="/dashboard/accounting" className={`sb-pay-bar sb-pay-${mood} inline-flex max-w-full items-center gap-3 self-start rounded-xl border-2 px-4 py-2.5 shadow-sm`}>
    <span className="sb-pay-chip grid h-9 w-9 shrink-0 place-items-center rounded-lg"><DollarSign className="h-5 w-5" /></span>
    <span className="min-w-0"><p className="sb-pay-tag text-[11px] font-bold uppercase tracking-widest">My pay</p><p className="truncate text-sm text-muted-foreground">{money(pay.paid)} paid · {money(waiting)} waiting</p></span>
    <span className="sb-pay-tag whitespace-nowrap text-xs font-bold">{mood === "red" ? "Sell something — " : ""}{note}</span><ChevronRight className="h-5 w-5 shrink-0 text-ink-primary" />
  </Link><GoalBox view="modern" /></div>
  <div className="sbw-wb grid gap-5 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]"><section aria-label="My pay" className={`sbw-ledger sbw-mood-${mood}`}><div className="sbw-ledger-paper"><h2 className="sbw-h">My Pay</h2><div className="sbw-pay-grid">
    <div><span className="sbw-stamp sbw-stamp-paid">Paid</span><p className="sbw-amt">{money(pay.paid)} <small>paid</small></p></div>
    <div><span className="sbw-stamp sbw-stamp-pending">Pending</span><p className="sbw-amt">{money(waiting)} <small>waiting</small></p></div>
  </div><div className="sbw-foot"><p className="sbw-note" role={mood === "red" ? "status" : undefined}>{mood === "red" ? "Sell something — " : ""}{note}</p><Link to="/dashboard/accounting" className="sbw-link">View earnings <ChevronRight className="h-4 w-4" /></Link></div></div></section><GoalBox view="workbench" /></div></>;
}

function OfficeRoleStrip() {
  const [rawLedger] = useCompanyRecord<Ledger>("books", EMPTY_LEDGER);
  const ledger = normalizeLedger(rawLedger);
  const t = bookTotals(ledger.expenses, ledger.invoices);
  return <Link to="/dashboard/accounting" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-sm hover:border-primary"><div><p className="text-[11px] font-bold uppercase tracking-widest text-ink-primary">The books</p><p className="text-sm text-muted-foreground">Accounting, payroll and projections</p></div><div className="flex gap-6 text-sm"><span>Revenue <b>{money(t.revenue)}</b></span><span>Profit <b>{money(t.profit)}</b></span><span>Outstanding <b>{money(t.outstanding)}</b></span></div><ChevronRight className="h-5 w-5 text-ink-primary" /></Link>;
}

function GoalBox({ view }: { view: "modern" | "workbench" }) {
  const [goal, setGoal] = useState<string>("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => { setGoal(localStorage.getItem(goalKey()) ?? ""); setLeft(daysLeftInMonth()); }, []);
  const save = () => { const v = draft.trim(); if (v) localStorage.setItem(goalKey(), v); else localStorage.removeItem(goalKey()); setGoal(v); setEditing(false); };
  const countdown = left === null ? null : left === 0 ? "Last day of the month" : `${left} day${left === 1 ? "" : "s"} left this month`;
  if (view === "workbench") return <section aria-label="Goal for this month" className="sbw-goal">
    <div className="sbw-goal-inset">
      <h2 className="sbw-h sbw-h-goal">Goal for this month</h2>
      <div className="sbw-goal-body">
        <div className="sbw-gauge" role="img" aria-label={goal ? `Goal set: ${goal}. Progress is not tracked yet.` : "No goal set"}>
          <svg viewBox="0 0 300 314" aria-hidden="true"><g transform="rotate(-76 150 168)"><path d="M147 168 L150 62 L153 168 Z" fill="oklch(0.22 0.02 260)" /><path d="M150 62 L150 76" stroke="oklch(0.5 0.18 28)" strokeWidth="4" /></g><circle cx="150" cy="168" r="13" fill="oklch(0.25 0.01 260)" /><circle cx="146" cy="164" r="4" fill="oklch(0.6 0.01 260)" /></svg>
        </div>
        <div className="sbw-goal-text">
          {editing ? <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <input autoFocus aria-label="Goal for this month" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="e.g. 25" className="w-24 rounded-md border border-input bg-background px-2 py-1 text-sm" />
      <Button type="submit" size="sm">Save</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
    </form> : <>
            <p className="sbw-goal-val">{goal || "Set your goal"}</p>
            <p className="sbw-goal-sub">{goal ? "Progress isn't tracked yet" : "No goal set"}</p>
            {countdown && <p className="sbw-goal-sub">{countdown}</p>}
            <button type="button" className="sbw-goal-btn" onClick={() => { setDraft(goal); setEditing(true); }}>{goal ? "Edit goal" : "Set goal"} <ChevronRight className="h-4 w-4" /></button>
          </>}
        </div>
      </div>
    </div>
  </section>;
  return <div className="inline-flex items-center gap-3 rounded-xl border-2 border-primary/40 bg-card px-4 py-2.5 shadow-sm">
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/15 text-ink-primary"><Target className="h-5 w-5" /></span>
    {editing ? <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <input autoFocus aria-label="Goal for this month" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="e.g. 25" className="w-24 rounded-md border border-input bg-background px-2 py-1 text-sm" />
      <Button type="submit" size="sm">Save</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
    </form> : <button type="button" className="text-left" onClick={() => { setDraft(goal); setEditing(true); }}>
      <p className="text-[11px] font-bold uppercase tracking-widest text-ink-primary">Goal for this month</p>
      <p className="text-sm font-bold">{goal || <span className="font-normal text-muted-foreground">Tap to set your goal</span>}</p>
      {left !== null && <p className="text-xs text-muted-foreground">{left === 0 ? "Last day of the month" : `${left} day${left === 1 ? "" : "s"} left this month`}</p>}
    </button>}
  </div>;
}

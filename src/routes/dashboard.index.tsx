import { createFileRoute, Link } from "@tanstack/react-router";
import { UserPlus, UserCheck, Briefcase, FileText, DollarSign, Plus, Hammer, CalendarDays, ShieldCheck, ArrowRight, Sun, CloudRain, Cloud, CloudLightning, X, MapPin, Package, Send, Megaphone } from "lucide-react";
import { lazy, Suspense, useMemo, useState } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { getForecast, getStormReports } from "@/lib/noaa.functions";
import { formatMagnitude, nearestHail } from "@/lib/noaa";
const StormMap = lazy(() => import("@/components/app/StormMap").then((m) => ({ default: m.StormMap })));
const OFFICE = { lat: 33.1626, lng: -96.9375, label: "Sample office · Little Elm, TX" };
const skyIcon = (t: string) => /thunder/i.test(t) ? CloudLightning : /rain|shower/i.test(t) ? CloudRain : /cloud/i.test(t) ? Cloud : Sun;
import { useCrm } from "@/components/app/CrmContext";
import { useStormWatch } from "@/components/app/StormWatch";
import type { MapPin as LeadPin } from "@/components/app/StormMap";
import { markerFor, markerClass } from "@/lib/storm-watch";
import { DemoNotice } from "@/components/app/CrmUi";
import { jobStages, usd } from "@/lib/demo-data";

export const Route = createFileRoute("/dashboard/")({
  head: () => ({ meta: [
    { title: "Command Center — StormBuddy Demo" },
    { name: "description", content: "Preview the StormBuddy CRM command center: leads, jobs, hail map, appointments, tasks and pipeline." },
    { property: "og:title", content: "Command Center — StormBuddy Demo" },
    { property: "og:description", content: "Preview the StormBuddy CRM command center with fictional demo data." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Overview,
});

const tones = ["bg-success", "bg-primary", "bg-warning", "bg-ink-primary", "bg-cyan"];
const soft = ["bg-success/15 text-success", "bg-primary/15 text-ink-primary", "bg-warning/20 text-warning-ink", "bg-primary/10 text-ink-primary", "bg-cyan/15 text-ink-primary"];
const stageTone = ["bg-primary/10", "bg-success/10", "bg-warning/15", "bg-cyan/15", "bg-muted"];

function Bars({ tone }: { tone: string }) {
  return <div className="flex h-8 items-end gap-0.5">{[40, 70, 55, 90, 65, 100].map((h, i) => <span key={i} className={`w-1.5 rounded-sm ${tone}`} style={{ height: `${h}%` }} />)}</div>;
}

function Overview() {
  const { clients, leads, jobs, events } = useCrm();
  const { hits: leadHits, home } = useStormWatch();
  const [alert, setAlert] = useState(true);
  const forecastQ = useQuery({ queryKey: ["nws-forecast", OFFICE.lat, OFFICE.lng], queryFn: () => getForecast({ data: { lat: OFFICE.lat, lng: OFFICE.lng } }), staleTime: 15 * 60_000 });
  const hailQ = useQuery({ queryKey: ["spc", "yesterday"], queryFn: () => getStormReports({ data: { day: "yesterday" } }), staleTime: 5 * 60_000 });
  const todayQ = useQuery({ queryKey: ["spc", "today"], queryFn: () => getStormReports({ data: { day: "today" } }), staleTime: 5 * 60_000 });
  const reports = useMemo(() => [...(todayQ.data?.reports ?? []), ...(hailQ.data?.reports ?? [])], [todayQ.data, hailQ.data]);
  const hail = reports.filter((r) => r.kind === "hail").sort((a, b) => Number(b.magnitude) - Number(a.magnitude));
  const pins = useMemo<LeadPin[]>(() => leads.filter((l) => l.lat != null && l.lng != null).map((l) => {
    const h = leadHits.find((x) => x.lead.id === l.id);
    return { id: l.id, name: l.name, address: l.address, lat: l.lat!, lng: l.lng!, marker: markerFor(l), markerClass: markerClass(markerFor(l)), hit: h ? { report: h.report, miles: h.miles } : undefined };
  }), [leads, leadHits]);
  const days = (forecastQ.data?.periods ?? []).filter((p) => p.isDaytime).slice(0, 5);
  const now = forecastQ.data?.periods[0];
  const NowIcon = skyIcon(now?.short ?? "");
  const months = ["Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
  const invoiced = [0, 400, 0, 0, 0, 0, 10200, 0, 2400, 2500, 0, 0];
  const statusRows = (["New", "Contacted", "Proposal", "Inspection"] as const).map((st) => ({ st, n: leads.filter((l) => l.status === st).length }));
  const maxStatus = Math.max(1, ...statusRows.map((r) => r.n));
  const kpis = [
    { label: "New leads", value: leads.filter((l) => l.status === "New").length, icon: UserPlus },
    { label: "Actioned leads", value: leads.filter((l) => l.status !== "New").length, icon: UserCheck },
    { label: "Active jobs", value: jobs.filter((j) => j.stage < 5).length, icon: Briefcase },
    { label: "Proposals in play", value: leads.filter((l) => l.status === "Proposal").length, icon: FileText },
    { label: "Invoiced", value: usd(jobs.filter((j) => j.stage === 5).reduce((n, j) => n + j.value, 0)), icon: DollarSign },
  ];
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><p className="text-[11px] font-bold uppercase tracking-widest text-ink-primary">Command center</p><h2 className="mt-1 text-2xl font-extrabold">Good morning, Demo Roofing Co.! 👋</h2><p className="text-sm text-muted-foreground">Here's what's happening with your business today.</p></div>
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-card px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2"><NowIcon className="h-8 w-8 text-warning" /><div><p className="text-lg font-bold">{now ? `${now.temp}°${now.unit}` : "—"} <span className="text-xs font-normal text-muted-foreground">{now?.short}</span></p><p className="flex items-center gap-1 text-[11px] text-muted-foreground"><MapPin className="h-3 w-3" />{OFFICE.label}</p></div></div>
        {now && <p className="text-[11px] text-muted-foreground">💧 {now.precip ?? 0}% · 💨 {now.wind}</p>}
        <div className="flex gap-1">{days.map((d, i) => { const I = skyIcon(d.short); return <div key={d.name} title={d.short} className={`w-12 rounded-md p-1 text-center text-[10px] ${i === 0 ? "border border-primary" : ""}`}><p className="font-bold uppercase">{i === 0 ? "Today" : d.name.slice(0, 3)}</p><I className="mx-auto my-0.5 h-4 w-4 text-warning" /><p>{d.temp}°</p></div>; })}</div>
        {forecastQ.isLoading && <p className="text-xs text-muted-foreground">Loading NWS forecast…</p>}
        {forecastQ.data?.error && <p className="text-xs text-muted-foreground">{forecastQ.data.error}</p>}
      </div>
    </div>
    <DemoNotice>Clients, leads, jobs and dollar amounts are fictional sample data. Weather, hail reports and the forecast are real NOAA data.</DemoNotice>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {kpis.map((k, i) => <div key={k.label} className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-sm"><span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${soft[i]}`}><k.icon className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{k.label}</p><p className="text-xl font-extrabold">{k.value}</p></div>{i < 4 && <Bars tone={tones[i]!} />}</div>)}
    </div>
    <div className="grid gap-4 xl:grid-cols-[1.9fr_1fr]">
      <section className="relative min-w-0 overflow-hidden rounded-xl">
        <ClientOnly fallback={<div className="h-[520px] rounded-lg border border-border bg-muted" />}><Suspense fallback={<div className="h-[520px] rounded-lg border border-border bg-muted" />}>
          <StormMap reports={reports} alerts={[]} pins={pins} focus={null} home={home} />
        </Suspense></ClientOnly>
        <div className="absolute left-14 top-3 z-[500] w-56 rounded-lg border border-border bg-card p-3 text-xs shadow-md">
          <p className="font-bold">Hail data · last 48 hrs</p>
          <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">
            {hailQ.isLoading ? <p className="text-muted-foreground">Loading NOAA…</p> : hail.length === 0 ? <p className="text-muted-foreground">No hail reported.</p> : hail.slice(0, 12).map((r, i) => <div key={i} className="flex justify-between gap-2 rounded bg-muted px-2 py-1"><span className="truncate">{r.location}, {r.state}</span><span className="shrink-0 font-semibold text-ink-primary">{formatMagnitude(r).replace(" hail", "")}</span></div>)}
          </div>
          <Button asChild size="sm" variant="outline" className="mt-2 w-full"><Link to="/dashboard/storm">Open storm tracker</Link></Button>
        </div>
        {alert && hail[0] && <div className="absolute bottom-10 left-3 z-[500] w-56 rounded-lg border border-border bg-card p-3 text-xs shadow-md">
          <div className="flex justify-between"><p className="font-bold text-ink-primary">HAIL DETECTED</p><button aria-label="Close" onClick={() => setAlert(false)}><X className="h-3 w-3" /></button></div>
          <p className="mt-1">Largest hail detected in {hail[0].location}, {hail[0].state} ({formatMagnitude(hail[0]).replace(" hail", "")})</p>
          <Button asChild size="sm" variant="hero" className="mt-2 w-full"><Link to="/dashboard/canvassing">View affected neighborhood</Link></Button>
        </div>}
        <span className="absolute right-3 top-3 z-[500] rounded-full bg-card px-2 py-1 text-[10px] font-bold text-destructive shadow">● Live NOAA storm reports</span>
      </section>
      <div className="grid gap-4">
        <section className="rounded-xl border border-border bg-card p-4"><div className="flex items-center justify-between"><h3 className="text-sm font-bold">Upcoming appointments</h3><Link to="/dashboard/calendar" className="text-xs font-semibold text-ink-primary">See all</Link></div>{events.slice(0, 3).map((e) => <div key={e.id} className="mt-3 flex gap-2 text-sm"><CalendarDays className="mt-0.5 h-4 w-4 text-ink-primary" /><div><p className="font-semibold">{e.title}</p><p className="text-xs text-muted-foreground">{e.client} · {e.date} · {e.time}</p></div></div>)}</section>
        <div className="grid gap-4 sm:grid-cols-2">
          <section className="rounded-xl border border-border bg-card p-4"><div className="flex items-center justify-between"><h3 className="text-sm font-bold">Recent activity</h3><Link to="/dashboard/leads" className="text-xs font-semibold text-ink-primary">See all</Link></div>{leads.slice(0, 4).map((l, i) => <div key={l.id} className="mt-3 flex gap-2 text-xs">{i % 2 ? <Hammer className="h-4 w-4 shrink-0 text-warning-ink" /> : <UserPlus className="h-4 w-4 shrink-0 text-success" />}<p className="truncate">{l.name}</p></div>)}</section>
          <section className="rounded-xl border border-border bg-card p-4"><div className="flex items-center justify-between"><h3 className="text-sm font-bold">Today's tasks</h3><span className="text-xs font-semibold text-ink-primary">See all</span></div>{["Get signature: proposal", "Get signature: repair", "Confirm material delivery"].map((t) => <label key={t} className="mt-3 flex items-center gap-2 text-xs"><input type="checkbox" />{t}</label>)}</section>
        </div>
      </div>
    </div>
    <div className="grid gap-4 xl:grid-cols-[1.9fr_1fr]">
      <section className="min-w-0 rounded-xl border border-border bg-card p-4"><div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-bold">Projects pipeline</h3><Link to="/dashboard/jobs" className="flex items-center gap-1 text-xs font-semibold text-ink-primary">View all <ArrowRight className="h-3 w-3" /></Link></div><div className="flex gap-3 overflow-x-auto pb-2">{jobStages.slice(0, 5).map((stage, i) => <div key={stage} className="min-w-44 flex-1"><div className={`mb-2 flex items-center justify-between rounded-md p-2 text-xs font-bold ${stageTone[i]}`}><span className="whitespace-nowrap">{stage}</span><span className="rounded-full bg-card px-2">{jobs.filter((j) => j.stage === i).length}</span></div>{jobs.filter((j) => j.stage === i).slice(0, 2).map((j) => <article key={j.id} className="mb-2 rounded-lg border border-border p-3"><p className="truncate text-xs font-semibold">{j.customer}</p><p className="mt-1 text-[11px] text-muted-foreground">{j.type}</p></article>)}{jobs.filter((j) => j.stage === i).length === 0 && <p className="text-xs text-muted-foreground">None yet</p>}</div>)}</div></section>
      <section className="rounded-xl border border-border bg-card p-4"><h3 className="mb-3 text-sm font-bold">Quick actions</h3><div className="grid grid-cols-3 gap-3">{([{ to: "/dashboard/leads", label: "New lead", icon: Plus, c: "bg-primary/10 text-ink-primary" }, { to: "/dashboard/jobs", label: "New job", icon: Hammer, c: "bg-success/15 text-success" }, { to: "/dashboard/calendar", label: "Schedule inspection", icon: CalendarDays, c: "bg-warning/20 text-warning-ink" }, { to: "/dashboard/materials", label: "Order materials", icon: Package, c: "bg-ink-primary/10 text-ink-primary" }, { to: "/dashboard/jobs", label: "Send estimate", icon: Send, c: "bg-cyan/15 text-ink-primary" }, { to: "/dashboard/marketplace", label: "Launch marketing", icon: Megaphone, c: "bg-destructive/10 text-destructive" }] as const).map((a) => <Link key={a.label} to={a.to} className={`flex h-24 flex-col items-center justify-center gap-2 rounded-xl text-center text-xs font-semibold ${a.c}`}><a.icon className="h-5 w-5" />{a.label}</Link>)}</div><Link to="/dashboard/harborshield" className="mt-3 flex items-center gap-2 text-xs font-semibold text-ink-primary"><ShieldCheck className="h-3 w-3" />Connect a client to HarborShield 360</Link></section>
    </div>
    <div className="grid gap-4 xl:grid-cols-[1.9fr_1fr]">
      <section className="rounded-xl border border-border bg-card p-4"><div className="flex justify-between"><div><h3 className="text-sm font-bold">Invoiced</h3><p className="text-[11px] text-muted-foreground">Last 12 months · sample amounts</p></div></div>
        <div className="mt-4 flex h-48 items-end gap-2 border-b border-border">{invoiced.map((v, i) => <div key={i} className="flex h-full flex-1 flex-col items-center justify-end" title={usd(v)}><div className="w-4 rounded-t bg-primary" style={{ height: `${Math.round((v / 12000) * 192)}px` }} /></div>)}</div>
        <div className="mt-1 flex gap-2 text-[10px] text-muted-foreground">{months.map((m) => <span key={m} className="flex-1 text-center">{m}</span>)}</div>
      </section>
      <section className="rounded-xl border border-border bg-card p-4"><div className="flex justify-between"><h3 className="text-sm font-bold">Lead status</h3><span className="text-[11px] text-muted-foreground">Sample leads</span></div>
        <div className="mt-4 space-y-4">{statusRows.map((r) => <div key={r.st} className="flex items-center gap-3 text-xs"><span className="w-20">{r.st}</span><div className="h-2 flex-1 rounded-full bg-muted"><div className="h-2 rounded-full bg-primary" style={{ width: `${(r.n / maxStatus) * 100}%` }} /></div><span className="w-6 text-right font-semibold">{r.n}</span></div>)}</div>
      </section>
    </div>
    <section className="theme-harbor rounded-xl border border-border bg-background p-5 text-foreground">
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
        <p className="text-muted-foreground"><strong>{clients.filter((c) => c.harbor === "Connected (demo)").length} of {clients.length}</strong> demo clients connected to HarborShield 360.</p>
        <p className="text-xs text-muted-foreground">Demo only — no real HarborShield 360 accounts are created.</p>
      </div>
    </section>
  </div>;
}

import { createFileRoute, ClientOnly } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useMemo, useState } from "react";
import { CloudHail, Wind, Tornado, AlertTriangle, RefreshCw, Home, LogIn } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCrm } from "@/components/app/CrmContext";
import { getActiveAlerts, getStormReports } from "@/lib/noaa.functions";
import { CLIENT_HAIL_RADIUS_MILES, formatMagnitude, formatReportTime, nearestHail, type ReportKind } from "@/lib/noaa";
import type { StormMapFocus } from "@/components/app/StormMap";

const StormMap = lazy(() => import("@/components/app/StormMap").then((m) => ({ default: m.StormMap })));

export const Route = createFileRoute("/dashboard/storm")({
  head: () => ({ meta: [
    { title: "Hail & Storm Tracker — StormBuddy" },
    { name: "description", content: "Track real NOAA hail, wind and tornado reports and active National Weather Service warnings across the U.S." },
    { property: "og:title", content: "Hail & Storm Tracker — StormBuddy" },
    { property: "og:description", content: "Real NOAA hail reports and NWS warnings on one map, with sample clients flagged near hail." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Storm,
});

const KINDS: { kind: ReportKind; label: string; icon: typeof CloudHail }[] = [
  { kind: "hail", label: "Hail", icon: CloudHail }, { kind: "wind", label: "Wind", icon: Wind }, { kind: "tornado", label: "Tornado", icon: Tornado },
];

function Storm() {
  const { clients } = useCrm();
  const [day, setDay] = useState("today");
  const [show, setShow] = useState<Record<ReportKind, boolean>>({ hail: true, wind: true, tornado: true });
  const [showAlerts, setShowAlerts] = useState(true);
  const [minHail, setMinHail] = useState(0);
  const [focus, setFocus] = useState<StormMapFocus | null>(null);

  const reportsQ = useQuery({ queryKey: ["spc", day], queryFn: () => getStormReports({ data: { day } }), staleTime: 5 * 60_000 });
  const alertsQ = useQuery({ queryKey: ["nws-alerts"], queryFn: () => getActiveAlerts(), staleTime: 2 * 60_000 });

  const all = reportsQ.data?.reports ?? [];
  const reports = useMemo(() => all.filter((r) => show[r.kind] && (r.kind !== "hail" || (Number(r.magnitude) || 0) / 100 >= minHail)), [all, show, minHail]);
  const alerts = showAlerts ? alertsQ.data?.alerts ?? [] : [];
  const hits = useMemo(() => clients.map((c) => ({ client: c, hit: nearestHail(c.lat, c.lng, all) })).filter((x) => x.hit), [clients, all]);
  const hitIds = useMemo(() => new Set(hits.map((h) => h.client.id)), [hits]);
  const counts = { hail: all.filter((r) => r.kind === "hail").length, wind: all.filter((r) => r.kind === "wind").length, tornado: all.filter((r) => r.kind === "tornado").length };
  const largest = all.filter((r) => r.kind === "hail").sort((a, b) => Number(b.magnitude) - Number(a.magnitude)).slice(0, 8);
  const go = (lat: number, lng: number, zoom = 9) => setFocus({ lat, lng, zoom, key: Date.now() });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-3xl font-extrabold">Hail & Storm Tracker</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">Real, free NOAA data: preliminary Storm Prediction Center reports and live National Weather Service warnings across the U.S. Client homes on the map are sample data.</p>
        </div>
        <Button variant="outline" onClick={() => { void reportsQ.refetch(); void alertsQ.refetch(); }}><RefreshCw className={reportsQ.isFetching ? "animate-spin" : ""} />Refresh</Button>
      </div>

      <Card><CardContent className="flex flex-wrap items-center gap-3 p-4">
        {["today", "yesterday"].map((d) => <Button key={d} size="sm" variant={day === d ? "default" : "outline"} onClick={() => setDay(d)}>{d === "today" ? "Today" : "Yesterday"}</Button>)}
        <label className="flex items-center gap-2 text-sm">Past date<Input type="date" className="h-9 w-40" max={new Date().toISOString().slice(0, 10)} min="2004-01-01" value={/^\d/.test(day) ? day : ""} onChange={(e) => e.target.value && setDay(e.target.value)} /></label>
        <span className="mx-1 h-6 w-px bg-border" />
        {KINDS.map(({ kind, label, icon: I }) => <Button key={kind} size="sm" variant={show[kind] ? "secondary" : "ghost"} onClick={() => setShow((s) => ({ ...s, [kind]: !s[kind] }))}><I />{label} ({counts[kind]})</Button>)}
        <Button size="sm" variant={showAlerts ? "secondary" : "ghost"} onClick={() => setShowAlerts((v) => !v)}><AlertTriangle />Warnings ({alertsQ.data?.alerts.length ?? 0})</Button>
        <label className="flex items-center gap-2 text-sm">Min hail
          <select className="h-9 rounded-md border border-input bg-background px-2" value={minHail} onChange={(e) => setMinHail(Number(e.target.value))}>
            {[0, 1, 1.75, 2.5].map((v) => <option key={v} value={v}>{v ? `${v}"+` : "Any"}</option>)}
          </select>
        </label>
      </CardContent></Card>

      {(reportsQ.data?.error || alertsQ.data?.error) && <p className="rounded-md border border-border bg-muted p-3 text-sm">{reportsQ.data?.error} {alertsQ.data?.error}</p>}

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <ClientOnly fallback={<div className="h-[520px] rounded-lg border border-border bg-muted" />}>
          <Suspense fallback={<div className="h-[520px] rounded-lg border border-border bg-muted" />}>
            <StormMap reports={reports} alerts={alerts} clients={clients} hitIds={hitIds} focus={focus} />
          </Suspense>
        </ClientOnly>
        <div className="space-y-4">
          <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Home className="h-5 w-5 text-ink-primary" />Sample clients near hail</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="text-xs text-muted-foreground">Real hail reports within {CLIENT_HAIL_RADIUS_MILES} miles of the sample DFW client homes.</p>
              {hits.length === 0 ? <p className="text-muted-foreground">No sample clients near hail for this day.</p> : hits.map(({ client, hit }) => (
                <button key={client.id} className="block w-full rounded-md border border-border p-2 text-left hover:bg-muted" onClick={() => go(client.lat, client.lng, 11)}>
                  <strong>{client.name}</strong> <span className="text-xs text-muted-foreground">(sample)</span>
                  <div className="text-xs text-muted-foreground">{formatMagnitude(hit!.report)} · {hit!.miles.toFixed(1)} mi away</div>
                </button>
              ))}
              <Button size="sm" variant="outline" className="w-full" onClick={() => go(33.05, -96.75, 10)}>Zoom to sample clients</Button>
            </CardContent></Card>
          <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><CloudHail className="h-5 w-5 text-ink-primary" />Largest hail</CardTitle></CardHeader>
            <CardContent className="space-y-1 text-sm">
              {reportsQ.isLoading ? <p className="text-muted-foreground">Loading NOAA reports…</p> : largest.length === 0 ? <p className="text-muted-foreground">No hail reported for this day.</p> : largest.map((r, i) => (
                <button key={i} className="flex w-full justify-between gap-2 rounded px-1 py-1 text-left hover:bg-muted" onClick={() => go(r.lat, r.lng)}>
                  <span>{r.location}, {r.state}</span><span className="shrink-0 font-semibold">{formatMagnitude(r).replace(" hail", "")} · {formatReportTime(r.time)}</span>
                </button>
              ))}
            </CardContent></Card>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">Source: NOAA Storm Prediction Center preliminary local storm reports (convective day runs 7 a.m.–7 a.m. Central) and National Weather Service active alerts. Preliminary reports can be incomplete or revised; verify damage on site. Not for life-safety decisions — follow official NWS warnings.</p>
      <Button asChild variant="hero" size="lg"><a href="https://app.stormbuddy.co/login"><LogIn />Open StormBuddy's full hail map with your real clients</a></Button>
    </div>
  );
}

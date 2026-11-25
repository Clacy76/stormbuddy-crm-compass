import { createFileRoute, ClientOnly } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getStormHistory } from "@/lib/noaa.functions";
import { getMrmsHistory } from "@/lib/hail.functions";
import { historyTable, splitImpactRows } from "@/lib/storm-history";
import { useServerFn } from "@tanstack/react-start";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { CloudHail, Wind, Tornado, AlertTriangle, RefreshCw, Home, Zap, Search, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCrm } from "@/components/app/CrmContext";
import { getActiveAlerts, getStormReports } from "@/lib/noaa.functions";
import { CLIENT_HAIL_RADIUS_MILES, formatLocalDateTime, formatMagnitude, formatReportDateTime, formatReportTime, type ReportKind, type StormReport } from "@/lib/noaa";
import { AddressAutocomplete } from "@/components/app/AddressAutocomplete";
import { geocodeAddress, reverseGeocode } from "@/lib/geocode.functions";
import type { StormMapFocus, MapPin } from "@/components/app/StormMap";
import { ClientMonitoring } from "@/components/app/ClientMonitoring";
import { MeasurePrompt } from "@/components/app/MeasurePrompt";
import { useStormWatch } from "@/components/app/StormWatch";
import { checkAddress, findLeadHits, markerFor, markerClass, MARKER_TYPES, repColorMap, repInitials, repRoster, type AddressCheck } from "@/lib/storm-watch";
import type { MarkerType } from "@/lib/demo-data";
import { KnockFinder } from "@/components/app/KnockFinder";
import { useCompany } from "@/lib/company";
import type { KnockZone } from "@/lib/knock-zones";
import { PinSpotlight } from "@/components/app/PinSpotlight";
import { LiveStormChasers } from "@/components/app/LiveStormChasers";
import { OfficialStormFeed } from "@/components/app/OfficialStormFeed";
import { convectiveDay, filterOfficialReports, filterOfficialAlerts, US_STATES } from "@/lib/storm-sources";
import { parseStormFocusSearch, stormAlertMapFocus, stormFocusSearch, stormQueryMapFocus, stormReportMapFocus, stormReportEventId, withoutStormEventFocus } from "@/lib/storm-focus";
import { focusedReportKinds, parseWeatherFocusMode, weatherModeForKind, type WeatherFocusMode } from "@/lib/storm-weather";

const StormMap = lazy(() => import("@/components/app/StormMap").then((m) => ({ default: m.StormMap })));

export const Route = createFileRoute("/_authenticated/dashboard/storm")({
  head: () => ({ meta: [
    { title: "Storm Intelligence & Canvassing Center — StormBuddy" },
    { name: "description", content: "Track official NOAA storm reports, NWS warnings and chaser provider destinations in StormBuddy CRM's Storm Center." },
    { property: "og:title", content: "Storm Intelligence & Canvassing Center — StormBuddy" },
    { property: "og:description", content: "Official weather alerts, observed storm reports and Live Storm Chasers provider access in the StormBuddy CRM." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  validateSearch: (s: Record<string, unknown>) => {
    const out: ReturnType<typeof parseStormFocusSearch> & { address?: string } = parseStormFocusSearch(s);
    const weather = parseWeatherFocusMode(s["weather"]);
    if (weather) out.weather = weather;
    if (typeof s["address"] === "string" && s["address"]) out.address = s["address"];
    return out;
  },
  component: Storm,
});

const KINDS: { kind: ReportKind; label: string; icon: typeof CloudHail }[] = [
  { kind: "hail", label: "Hail", icon: CloudHail }, { kind: "wind", label: "Wind", icon: Wind }, { kind: "tornado", label: "Tornado", icon: Tornado },
];

function Storm() {
  const queryClient = useQueryClient();
  const navigate = Route.useNavigate();
  const search = Route.useSearch();
  const { leads, setLeads } = useCrm();
  const [shownMarkers, setShownMarkers] = useState<Record<string, boolean>>(Object.fromEntries(MARKER_TYPES.map((m) => [m, true])));
  const [hiddenReps, setHiddenReps] = useState<Record<string, boolean>>({});
  const { simulated, simulate, clearSimulated, home, setHomeAddress, watchedReports, liveHail, liveHailAt, liveHailError } = useStormWatch();
  const [homeInput, setHomeInput] = useState("");
  const [savingHome, setSavingHome] = useState(false);
  const [day, setDay] = useState("today");
  const [show, setShow] = useState<Record<ReportKind, boolean>>({ hail: true, wind: true, tornado: true });
  const [showAlerts, setShowAlerts] = useState(true);
  const [minHail, setMinHail] = useState(0);
  const [focus, setFocus] = useState<StormMapFocus | null>(null);
  const [localWeatherMode, setLocalWeatherMode] = useState<WeatherFocusMode>("all");
  const weatherMode = parseWeatherFocusMode(search.weather) ?? weatherModeForKind(search.kind) ?? localWeatherMode;
  const [mapReady, setMapReady] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [stateFilter, setStateFilter] = useState("");

  // Check-any-address lookup.
  const geocode = useServerFn(geocodeAddress);
  const reverse = useServerFn(reverseGeocode);
  const [checkInput, setCheckInput] = useState("");
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState<AddressCheck | null>(null);
  const historyQ = useQuery({ queryKey: ["storm-history", check?.lat, check?.lng], enabled: !!check, staleTime: 60 * 60_000, queryFn: async () => {
    const [h, m] = await Promise.all([
      getStormHistory({ data: { lat: check!.lat, lng: check!.lng } }),
      getMrmsHistory({ data: { lat: check!.lat, lng: check!.lng } }).catch(() => ({ events: [], loadedDays: [] as string[], warning: "Stored NOAA MRMS history is unavailable; NCEI radar signatures and local reports remain shown." })),
    ]);
    const loaded = new Set(m.loadedDays);
    // Only confirmed readable full-map days replace the rougher storm-cell radar points.
    const events = [...h.events.filter((e) => !(e.source === "radar" && loaded.has(e.date.slice(0, 10)))), ...m.events].sort((a, b) => b.date.localeCompare(a.date));
    const warning = [h.warning, m.warning].filter(Boolean).join(" ") || null;
    return { ...h, events, mapDays: loaded.size, radarDays: loaded, warning };
  } });
  const [measure, setMeasure] = useState<string | null>(null);
  const [showNearby, setShowNearby] = useState(false);
  const [knock, setKnock] = useState<KnockZone[]>([]);

  const reportsQ = useQuery({ queryKey: ["spc", day], queryFn: () => getStormReports({ data: { day } }), staleTime: 5 * 60_000, refetchInterval: 5 * 60_000 });
  const alertsQ = useQuery({ queryKey: ["nws-alerts"], queryFn: () => getActiveAlerts(), staleTime: 2 * 60_000, refetchInterval: 2 * 60_000 });
  const [alertClock, setAlertClock] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setAlertClock(Date.now()), 60_000); return () => window.clearInterval(timer); }, []);

  const all = useMemo(() => [...(reportsQ.data?.reports ?? []), ...simulated], [reportsQ.data, simulated]);
  const reports = useMemo(() => filterOfficialReports(all, weatherMode === "all" ? stateFilter : "", weatherMode === "all" ? show : focusedReportKinds(weatherMode), weatherMode === "all" ? minHail : 0), [all, stateFilter, show, minHail, weatherMode]);
  const officialReports = useMemo(() => filterOfficialReports(reportsQ.data?.reports ?? [], weatherMode === "all" ? stateFilter : "", weatherMode === "all" ? show : focusedReportKinds(weatherMode), weatherMode === "all" ? minHail : 0), [reportsQ.data, stateFilter, show, minHail, weatherMode]);
  const alerts = useMemo(() => weatherMode === "all" && showAlerts ? filterOfficialAlerts(alertsQ.data?.alerts ?? [], stateFilter, show, alertClock) : [], [alertsQ.data, stateFilter, show, showAlerts, alertClock, weatherMode]);
  const hits = useMemo(() => findLeadHits(leads, all), [leads, all]);

  // The lookup checks the day on screen plus the today/yesterday window the alerts watch.
  const checkPool = useMemo<StormReport[]>(() => {
    const seen = new Set<string>();
    return [...all, ...watchedReports].filter((r) => {
      const k = `${r.kind}:${r.lat}:${r.lng}:${r.observedAt ?? r.time}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [all, watchedReports]);

  const roster = useMemo(() => repRoster(leads), [leads]);
  const repColors = useMemo(() => repColorMap(roster), [roster]);
  const leadPins = useMemo<MapPin[]>(() => leads.filter((l) => l.lat != null && l.lng != null && shownMarkers[markerFor(l)] && !hiddenReps[l.rep]).map((l) => {
    const h = hits.find((x) => x.lead.id === l.id);
    return { id: l.id, name: l.name, address: l.address, lat: l.lat!, lng: l.lng!, marker: markerFor(l), markerClass: markerClass(markerFor(l)), hit: h ? { report: h.report, miles: h.miles } : undefined, rep: l.rep, repColor: repColors[l.rep], repInitials: repInitials(l.rep) };
  }), [leads, hits, shownMarkers, hiddenReps]);
  const knockPins = useMemo<MapPin[]>(() => knock.map((z) => ({
    id: `knock-${z.id}`, name: `Knock here: ${z.daysLeft} days left`, address: (z as { place?: string }).place ?? "", lat: z.lat, lng: z.lng,
    marker: "Knock", markerClass: "map-pin-checked", icon: "🚪", statusText: `${z.inches.toFixed(2)}" hail on ${z.day} · claim deadline ${z.deadline}`,
  })), [knock]);
  const pins = useMemo<MapPin[]>(() => [...(check ? [...leadPins, {
    id: "checked-address", name: "Address you checked", address: check.address, lat: check.lat, lng: check.lng,
    marker: "Checked", markerClass: "map-pin-checked", icon: "🔍", hit: check.hit ?? undefined,
    statusText: `Checked · no hail within ${CLIENT_HAIL_RADIUS_MILES} miles`,
  }] : leadPins), ...knockPins], [leadPins, check, knockPins]);
  // The panel follows the live record, so a corrected address shows its new details without a reload.
  const selected = useMemo(() => pins.find((p) => p.id === selectedId) ?? null, [pins, selectedId]);

  const unmapped = leads.filter((l) => l.lat == null || l.lng == null).length;
  const counts = { hail: all.filter((r) => r.kind === "hail").length, wind: all.filter((r) => r.kind === "wind").length, tornado: all.filter((r) => r.kind === "tornado").length };
  const largest = reports.filter((r) => r.kind === "hail").sort((a, b) => Number(b.magnitude) - Number(a.magnitude)).slice(0, 8);
  const go = (lat: number, lng: number, zoom = 9) => setFocus({ lat, lng, zoom, key: Date.now() });
  const windowLabel = day === "today" ? "today and yesterday" : day === "yesterday" ? "yesterday and today" : `${day}, plus today and yesterday`;

  const { address: linkedAddress, lat: linkedLat, lng: linkedLng, zoom: linkedZoom, day: linkedDay, source: linkedSource, event: linkedEvent, kind: linkedKind, weather: linkedWeather, at: linkedAt, title: linkedTitle, bounds: linkedBoundsValue } = search;
  const linkedRan = useRef<string | null>(null);
  useEffect(() => {
    if (!linkedAddress || linkedRan.current === linkedAddress) return;
    linkedRan.current = linkedAddress;
    setCheckInput(linkedAddress);
    void lookup(linkedAddress);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedAddress]);

  // Preserve the selected source event through validation, filters, lazy map readiness and reload.
  const scrolledFocus = useRef<number | null>(null);
  const mapSection=useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (linkedLat == null || linkedLng == null) return;
    if (linkedDay) setDay(linkedDay);
    setFocus(stormQueryMapFocus({
      lat: linkedLat,
      lng: linkedLng,
      ...(linkedZoom != null ? { zoom: linkedZoom } : {}),
      ...(linkedDay ? { day: linkedDay } : {}),
      ...(linkedSource ? { source: linkedSource } : {}),
      ...(linkedEvent ? { event: linkedEvent } : {}),
      ...(linkedKind ? { kind: linkedKind } : {}),
      ...(linkedWeather ? { weather: linkedWeather } : {}),
      ...(linkedAt ? { at: linkedAt } : {}),
      ...(linkedTitle ? { title: linkedTitle } : {}),
      ...(linkedBoundsValue ? { bounds: linkedBoundsValue } : {}),
    }, Date.now()));
  }, [linkedLat, linkedLng, linkedZoom, linkedDay, linkedSource, linkedEvent, linkedKind, linkedWeather, linkedAt, linkedTitle, linkedBoundsValue]);

  const selectReport = (report: StormReport) => {
    const query = { ...stormFocusSearch(report), day: report.day ?? day };
    setLocalWeatherMode(parseWeatherFocusMode(query.weather) ?? "all");
    setFocus(stormReportMapFocus(report, Date.now()));
    void navigate({ search: (previous) => ({ ...withoutStormEventFocus(previous), ...query }), replace: false, resetScroll: false });
  };

  const selectWeatherMode = (mode: WeatherFocusMode) => {
    const clearEvent = mode !== "all" && !!focus && focus.weatherMode !== mode;
    if (clearEvent) setFocus(null);
    setLocalWeatherMode(mode);
    void navigate({ search: (previous) => {
      const next = { ...previous, weather: mode };
      if (clearEvent) for (const key of ["lat", "lng", "zoom", "day", "source", "event", "kind", "at", "title", "bounds"] as const) delete next[key];
      return next;
    }, replace: false, resetScroll: false });
  };

  useEffect(() => {
    if (!mapReady || !focus?.eventId || scrolledFocus.current === focus.key) return;
    scrolledFocus.current = focus.key;
    mapSection.current?.scrollIntoView({ block: "start", behavior: "auto" });
  }, [mapReady, focus?.key, focus?.eventId]);

  const runCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    await lookup(checkInput.trim());
  };
  const lookup = async (address: string) => {
    if (address.length < 3) return;
    setChecking(true);
    const geo = await geocode({ data: { address } });
    setChecking(false);
    if (!geo) { toast.error(`Couldn't find ${address} on the map.`); return; }
    const result = checkAddress(address, geo, checkPool);
    setCheck(result);
    go(result.lat, result.lng, 12);
  };

  const pickPoint = async (lat: number, lng: number) => {
    const t = toast.loading("Looking up this property…");
    const address = (await reverse({ data: { lat, lng } }).catch(() => null)) ?? `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    toast.dismiss(t);
    const result = checkAddress(address, { lat, lng, precision: "address" }, checkPool);
    setCheck(result);
    setCheckInput(address);
  };

  const [drop, setDrop] = useState<{ name: string; phone: string; email: string; marker: MarkerType }>({ name: "", phone: "", email: "", marker: "Cold" });
  const { displayName, active } = useCompany();
  const addCheckedAsLead = () => {
    if (!check) return;
    const id = `L-${Date.now()}`;
    const name = drop.name.trim() || check.address;
    const lead = { id, name, address: check.address, source: "Map marker", status: "New" as const, value: 0, rep: displayName || "Unassigned", created: new Date().toISOString().slice(0, 10), lat: check.lat, lng: check.lng, marker: drop.marker, ...(drop.phone.trim() ? { phone: drop.phone.trim() } : {}), ...(drop.email.trim() ? { email: drop.email.trim() } : {}) };
    setLeads((p) => [lead, ...p]);
    toast.success(`${name} saved with a ${drop.marker} marker`, { description: "It's on the map and watched for hail like every other lead." });
    setDrop({ name: "", phone: "", email: "", marker: "Cold" });
    setCheck(null);
    setMeasure(check.address);
  };

  return (
    <div className="space-y-5">
      <MeasurePrompt address={measure} onClose={() => setMeasure(null)} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-3xl font-extrabold">Storm Intelligence & Canvassing Center</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">Live NOAA data: preliminary Storm Prediction Center reports and National Weather Service warnings across the U.S., checked against every lead address. When hail lands within {CLIENT_HAIL_RADIUS_MILES} miles, its pin turns red and shows the hail size. Hover a pin for details. Check any address, see where your reps are knocking, and manage monitored client homes below.</p>
        </div>
        <Button variant="outline" onClick={() => { void reportsQ.refetch(); void alertsQ.refetch(); void queryClient.invalidateQueries({ queryKey: ["map-hail"] }); void queryClient.invalidateQueries({ queryKey: ["live-hail"] }); }}><RefreshCw className={reportsQ.isFetching ? "animate-spin" : ""} />Refresh</Button>
      </div>

      <KnockFinder home={home} onZones={setKnock} onGo={(lat, lng) => go(lat, lng, 12)} />
      <LiveStormChasers />


      <Card><CardContent className="flex flex-wrap items-center gap-3 p-4">
        <label className="flex items-center gap-2 text-sm">Geography<select aria-label="Storm geography" className="h-9 rounded-md border border-input bg-background px-2" value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}><option value="">Nationwide</option>{US_STATES.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
        {["today", "yesterday"].map((d) => <Button key={d} size="sm" variant={day === d ? "default" : "outline"} onClick={() => setDay(d)}>{d === "today" ? "Today" : "Yesterday"}</Button>)}
        <label className="flex items-center gap-2 text-sm">Past date<Input type="date" className="h-9 w-40" max={new Date().toISOString().slice(0, 10)} min="2004-01-01" value={/^\d/.test(day) ? day : ""} onChange={(e) => e.target.value && setDay(e.target.value)} /></label>
        <span className="mx-1 h-6 w-px bg-border" />
        {KINDS.filter(({ kind }) => kind !== "tornado" || weatherMode === "all").map(({ kind, label, icon: I }) => <Button key={kind} size="sm" aria-pressed={kind === "tornado" ? show.tornado : weatherMode === kind} variant={kind === "tornado" ? show.tornado ? "secondary" : "ghost" : weatherMode === kind ? "secondary" : "ghost"} onClick={() => kind === "tornado" ? setShow((current) => ({ ...current, tornado: !current.tornado })) : selectWeatherMode(kind)}><I />{label} ({counts[kind]})</Button>)}
        {weatherMode === "all" && <Button size="sm" variant={showAlerts ? "secondary" : "ghost"} onClick={() => setShowAlerts((v) => !v)}><AlertTriangle />Warnings ({alertsQ.data?.alerts.length ?? 0})</Button>}
        {weatherMode !== "wind" && <label className="flex items-center gap-2 text-sm">Min hail
          <select className="h-9 rounded-md border border-input bg-background px-2" value={minHail} onChange={(e) => setMinHail(Number(e.target.value))}>
            {[0, 1, 1.75, 2.5].map((v) => <option key={v} value={v}>{v ? `${v}"+` : "Any"}</option>)}
          </select>
        </label>}
        <span className="text-xs text-muted-foreground">{weatherMode === "wind" ? "Wind-only SPC ground reports · precipitation, hail estimates and warnings are hidden." : <>{day !== "today" ? `Map hail shows the stored MRMS archive for the selected day, not the latest radar.` : <>{liveHailError ?? (liveHailAt ? `Company-area MRMS: ${liveHail.length} cells · 24-hour window ending ${formatLocalDateTime(liveHailAt)}` : "Loading company-area MRMS hail estimates…")} Map hail follows the viewed area · rolling 24-hour maximum.</>}</>}</span>
      </CardContent></Card>

      {active.isSandbox && simulated.length > 0 && <div className="flex flex-wrap items-center gap-3 rounded-md border-2 border-dashed border-primary bg-primary/10 p-3 text-sm">
        <p><strong>Simulated test hits are on this map.</strong> They are not real storms or NOAA reports, and their time is only when the test was created.</p>
        <Button size="sm" variant="outline" onClick={clearSimulated}>Clear simulated test hits</Button>
      </div>}

      {(reportsQ.data?.error || alertsQ.data?.error) && <p className="rounded-md border border-border bg-muted p-3 text-sm">{reportsQ.data?.error} {alertsQ.data?.error}</p>}
      <OfficialStormFeed reports={officialReports} alerts={alerts} reportError={reportsQ.data?.error ?? null} alertError={alertsQ.data?.error ?? null} loading={reportsQ.isLoading || alertsQ.isLoading} checkedAt={Math.min(reportsQ.dataUpdatedAt, alertsQ.dataUpdatedAt)} day={convectiveDay(day)} onGo={selectReport} onLocateAlert={a=>{const next=stormAlertMapFocus(a,Date.now());if(!next)return;setFocus(next);mapSection.current?.scrollIntoView({block:'start'});}} />

      <div ref={mapSection} className="scroll-mt-16 grid gap-4 lg:h-[calc(100vh-6rem)] lg:min-h-[560px] lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 h-[520px] lg:sticky lg:top-2 lg:h-full lg:self-start"><ClientOnly fallback={<div className="h-[520px] rounded-lg border border-border bg-muted" />}>
          <Suspense fallback={<div className="h-[520px] rounded-lg border border-border bg-muted" />}>
            <StormMap reports={reports} alerts={alerts} pins={pins} focus={focus} home={home} liveHail={liveHail} hailDay={/^\d/.test(day) ? day : day === "yesterday" ? new Date(Date.now() - 86400_000).toISOString().slice(0, 10) : undefined} weatherMode={weatherMode} onWeatherModeChange={selectWeatherMode} height="100%" onReady={() => setMapReady(true)} onClearFocus={() => setFocus(null)} onPick={(lat, lng) => void pickPoint(lat, lng)} onSelectPin={(p) => { setSelectedId(p.id); go(p.lat, p.lng, 16); }} />
          </Suspense>
        </ClientOnly></div>
        <div className="min-w-0 space-y-4 lg:h-full lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
          {selected && <PinSpotlight pin={selected} onClose={() => setSelectedId(null)} onMoved={(lat, lng) => go(lat, lng, 16)} />}
          <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Search className="h-5 w-5 text-ink-primary" />Check an address</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="text-xs text-muted-foreground">Type any address — a lead's home, a prospect's street, a job site — to check nearby observed reports and separate radar estimates.</p>
              <form className="flex gap-2" onSubmit={(e) => void runCheck(e)}>
                <AddressAutocomplete className="h-9" placeholder="123 Main St, Denver CO" value={checkInput} onChange={setCheckInput} near={home} onPick={(sug) => { const result = checkAddress(sug.label, { lat: sug.lat, lng: sug.lng, precision: "address" }, checkPool); setCheck(result); go(result.lat, result.lng, 12); }} />
                <Button size="sm" type="submit" disabled={checking}>{checking ? "…" : "Check"}</Button>
              </form>
              {check && <>
                {check.hit ? <div className="rounded-md border border-destructive/40 bg-destructive/5 p-2">
                  <p className="font-semibold text-destructive">Hail report near this address</p>
                  <p className="text-xs">{formatMagnitude(check.hit.report)} · {check.hit.miles.toFixed(1)} mi away · {formatReportTime(check.hit.report.time)}</p>
                  <p className="text-xs text-muted-foreground">Reported near {check.hit.report.location}, {check.hit.report.county} Co., {check.hit.report.state}</p>
                </div> : <div className="rounded-md border border-success/40 bg-success/5 p-2">
                  <p className="font-semibold text-success">No nearby hail report in this window</p>
                  <p className="text-xs text-muted-foreground">{check.nearest ? `Closest report: ${formatMagnitude(check.nearest.report)}, ${check.nearest.miles.toFixed(0)} mi away near ${check.nearest.report.location}, ${check.nearest.report.state}` : check.hailReportsChecked === 0 ? "No hail reported anywhere in the U.S. for this window." : "No hail reports nearby."}</p>
                </div>}
                {check.precision === "city" && <p className="text-xs text-warning-ink">Located at the centre of the city — a full street address gives a truer answer.</p>}
                <p className="text-[11px] text-muted-foreground">Checked against {windowLabel} · {check.hailReportsChecked} hail {check.hailReportsChecked === 1 ? "report" : "reports"}.</p>
                <div className="rounded-md border border-border p-2">
                  <p className="text-xs font-semibold">Impact dates · past 2 years</p>
                  {historyQ.isLoading ? <p className="text-xs text-muted-foreground">Loading 2-year storm history…</p> : historyQ.data?.error ? <p className="text-xs text-muted-foreground">{historyQ.data.error}</p> : historyQ.data && (() => {
                    const { impact, nearby } = splitImpactRows(historyTable(historyQ.data.events, historyQ.data.radarDays));
                    const rows = showNearby ? [...impact, ...nearby].sort((a, b) => b.day.localeCompare(a.day)) : impact;
                    const biggest = impact.reduce<number | null>((m, r) => r.hail[2] != null && (m == null || r.hail[2] > m) ? r.hail[2] : m, null);
                    return <>
                      {historyQ.data.warning && <p role="status" className="rounded-md bg-warning/15 p-2 text-xs text-warning-ink">{historyQ.data.warning}</p>}
                      <p className="text-xs">{impact.length} hail {impact.length === 1 ? "day" : "days"} within 3 mi{biggest != null && ` · biggest ${biggest.toFixed(2)}"`}{impact[0] && ` · last ${new Date(impact[0].day + "T12:00").toLocaleDateString()}`}</p>
                      <div className="mt-2 max-h-80 overflow-y-auto rounded border border-border">
                        <table className="w-full table-fixed text-[11px] tabular-nums">
                          <colgroup><col className="w-[30%]" /><col /><col /><col /><col /></colgroup>
                          <thead className="sticky top-0 bg-muted text-muted-foreground">
                            <tr>{["Date", "At home", "1 mi", "3 mi", "10 mi"].map((h, i) => <th key={h} className={`px-1 py-1.5 font-semibold ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr>
                          </thead>
                          <tbody>
                            {rows.length === 0 && <tr><td colSpan={5} className="px-2 py-3 text-center text-muted-foreground">No hail within 3 miles in the loaded history.</td></tr>}
                            {rows.map((r) => {
                              const near = r.hail[2] == null;
                              const extra = [r.radar && r.reported && !r.spotterHail ? "Radar + spotter" : r.radar ? "Radar" : "Spotter", r.spotterHail ? `Spotter ${r.spotterHail.size.toFixed(2)}" ${r.spotterHail.miles.toFixed(0)} mi` : null, r.tornado ? "Tornado" : r.wind ? `${r.wind} mph wind` : r.windDamage ? "Wind damage" : null].filter(Boolean).join(" · ");
                              return <tr key={r.day} className={`border-t border-border odd:bg-muted/30 ${near ? "opacity-60" : ""}`}>
                                <td className="px-1 py-1.5 leading-tight"><span className="block">{new Date(r.day + "T12:00").toLocaleDateString(undefined, { month: "numeric", day: "numeric", year: "2-digit" })}</span><span className="block truncate text-[9px] text-muted-foreground" title={extra}>{extra}</span></td>
                                {r.hail.map((v, i) => <td key={i} className={`px-1 py-1.5 text-right ${v == null ? "text-muted-foreground" : v >= 1 ? "font-bold text-destructive" : "font-medium"}`}>{v == null ? "—" : `${v.toFixed(2)}"`}</td>)}
                              </tr>;
                            })}
                          </tbody>
                        </table>
                      </div>
                      {nearby.length > 0 && <button type="button" className="mt-1 text-[11px] font-medium text-primary hover:underline" onClick={() => setShowNearby((v) => !v)}>{showNearby ? "Hide" : "Show"} {nearby.length} more storm {nearby.length === 1 ? "day" : "days"} 3–10 mi away</button>}
                      <p className="text-[10px] text-muted-foreground">NOAA radar hail maps (smoothed and calibrated to hail-map sizes) plus NWS spotter reports, {historyQ.data.from} to {historyQ.data.to}. Radar sizes are estimates; confirm on the roof. Full radar hail maps loaded for {historyQ.data.mapDays} of 731 days.{historyQ.data.radarFailed ? ` ${historyQ.data.radarFailed} radar months did not load. Refresh to retry.` : ""}</p>
                    </>;
                  })()}
                </div>
                <div className="space-y-2 rounded-md border border-primary/30 bg-primary/5 p-2">
                  <p className="text-xs font-semibold">Drop a marker &amp; save customer</p>
                  <Input className="h-8" placeholder="Customer name" value={drop.name} onChange={(e) => setDrop((d) => ({ ...d, name: e.target.value }))} />
                  <div className="flex gap-2">
                    <Input className="h-8" type="tel" placeholder="Phone" value={drop.phone} onChange={(e) => setDrop((d) => ({ ...d, phone: e.target.value }))} />
                    <Input className="h-8" type="email" placeholder="Email" value={drop.email} onChange={(e) => setDrop((d) => ({ ...d, email: e.target.value }))} />
                  </div>
                  <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Marker icon">
                    {MARKER_TYPES.map((m) => <button key={m} type="button" role="radio" aria-checked={drop.marker === m} onClick={() => setDrop((d) => ({ ...d, marker: m }))} className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] ${drop.marker === m ? "border-primary bg-card font-semibold ring-1 ring-primary" : "border-border bg-card/60"}`}><span className={`${markerClass(m)} inline-block h-3 w-3 rounded-full`} />{m}</button>)}
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" className="flex-1" onClick={addCheckedAsLead}><UserPlus />Save marker &amp; customer</Button>
                    <Button size="sm" variant="ghost" onClick={() => { setCheck(null); setCheckInput(""); }}><X />Clear</Button>
                  </div>
                </div>
              </>}
            </CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">Sales reps</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="text-xs text-muted-foreground">Each rep's pins carry their color and initials, so you can tell whose homes are whose. Everyone on the team sees the same colors.</p>
              <div className="space-y-1">{roster.map((r) => <button key={r.rep} aria-pressed={!hiddenReps[r.rep]} onClick={() => setHiddenReps((h) => ({ ...h, [r.rep]: !h[r.rep] }))} className="flex w-full items-center gap-2 rounded px-1 py-1 text-left hover:bg-muted">
                <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: r.color }} />
                <span className={`truncate ${hiddenReps[r.rep] ? "opacity-40" : ""}`}>{r.rep}</span>
                <span className="ml-auto text-xs text-muted-foreground">{r.count}</span>
              </button>)}</div>
              <p className="text-[11px] text-muted-foreground">Tap a rep to hide or show their pins.</p>
            </CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">Lead markers</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex flex-wrap gap-1">{MARKER_TYPES.map((m) => <button key={m} aria-pressed={shownMarkers[m]} onClick={() => setShownMarkers((s) => ({ ...s, [m]: !s[m] }))} className={`flex items-center gap-1 rounded-full border border-border px-2 py-1 text-xs ${shownMarkers[m] ? "" : "opacity-40"}`}><span className={`map-pin ${markerClass(m)} !h-3 !w-3 !border-0 !text-[0px]`} />{m} ({leads.filter((l) => markerFor(l) === m).length})</button>)}</div>
              <p className="text-xs text-muted-foreground">Tap a type to show or hide it. Red pulsing pins with a size mean hail hit.</p>
              <div className="max-h-48 space-y-1 overflow-y-auto">{leads.map((l) => <div key={l.id} className="flex items-center justify-between gap-2">
                <button className="truncate text-left hover:underline" onClick={() => l.lat != null && l.lng != null && go(l.lat, l.lng, 12)}>{l.name}</button>
                <select aria-label={`Marker for ${l.name}`} className="h-8 rounded-md border border-input bg-background px-1 text-xs" value={markerFor(l)} onChange={(e) => setLeads((p) => p.map((x) => x.id === l.id ? { ...x, marker: e.target.value as MarkerType } : x))}>{MARKER_TYPES.map((m) => <option key={m}>{m}</option>)}</select>
              </div>)}</div>
            </CardContent></Card>
          <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Home className="h-5 w-5 text-ink-primary" />Your company location</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="text-xs text-muted-foreground">The map always opens on <strong>{home.address}</strong> (★ pin).</p>
              <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!homeInput.trim()) return; setSavingHome(true); if (await setHomeAddress(homeInput.trim())) setHomeInput(""); setSavingHome(false); }}>
                <Input className="h-9" placeholder="City, state or full address" value={homeInput} onChange={(e) => setHomeInput(e.target.value)} />
                <Button size="sm" type="submit" disabled={savingHome}>{savingHome ? "…" : "Set"}</Button>
              </form>
              <Button size="sm" variant="outline" className="w-full" onClick={() => go(home.lat, home.lng, 9)}>Back to my area</Button>
            </CardContent></Card>
          <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Home className="h-5 w-5 text-ink-primary" />Leads near hail reports</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="text-xs text-muted-foreground">Watching {leadPins.length} lead {leadPins.length === 1 ? "address" : "addresses"}{unmapped > 0 ? ` · ${unmapped} still being located` : ""}. Reports within {CLIENT_HAIL_RADIUS_MILES} miles flag follow-up; they do not confirm roof damage.</p>
              {hits.length === 0 ? <p className="text-muted-foreground">No leads near reports for this day.</p> : hits.map(({ lead, report, miles }) => (
                <Button variant="outline" key={lead.id} className="block h-auto w-full whitespace-normal rounded-md border border-destructive/40 bg-destructive/5 p-2 text-left hover:bg-destructive/10" onClick={() => selectReport(report)}>
                  <strong>{lead.name}</strong>
                  <div className="text-xs text-muted-foreground">{formatMagnitude(report)} · {miles.toFixed(1)} mi away{report.location === "Simulated storm" ? " · simulated" : ""}</div>
                </Button>
              ))}
              <Button size="sm" variant="outline" className="w-full" onClick={() => go(33.08, -96.72, 10)}>Zoom to my leads</Button>
              {active.isSandbox && <div className="flex gap-2">
                <Button size="sm" variant="secondary" className="flex-1" onClick={simulate}><Zap />Simulate a hail hit</Button>
                {simulated.length > 0 && <Button size="sm" variant="ghost" onClick={clearSimulated}>Clear</Button>}
              </div>}
            </CardContent></Card>
          <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><CloudHail className="h-5 w-5 text-ink-primary" />Largest hail</CardTitle></CardHeader>
            <CardContent className="space-y-1 text-sm">
              {reportsQ.isLoading ? <p className="text-muted-foreground">Loading NOAA reports…</p> : largest.length === 0 ? <p className="text-muted-foreground">No hail reported for this day.</p> : largest.map((r) => (
                <button key={stormReportEventId(r)} className="flex w-full justify-between gap-2 rounded px-1 py-1 text-left hover:bg-muted" onClick={() => selectReport(r)}>
                  <span>{r.location === "Simulated storm" ? "SIMULATED TEST · not a real storm" : `${r.location}, ${r.state}`}</span><span className="shrink-0 font-semibold">{formatMagnitude(r).replace(" hail", "")} · {formatReportDateTime(r)}</span>
                </button>
              ))}
            </CardContent></Card>
        </div>
      </div>

      <ClientMonitoring />

      <p className="text-xs text-muted-foreground">Sources: RainViewer past precipitation-radar frames; NOAA Storm Prediction Center preliminary ground reports (convective day runs 12:00 UTC–12:00 UTC next day); National Weather Service active alerts; and NOAA MRMS rolling 24-hour maximum hail-size estimates. Address history also uses the Iowa Environmental Mesonet archive of NWS local storm reports and NOAA NCEI SWDI radar hail signatures. These layers are different evidence: precipitation radar does not verify hail or roof damage, MRMS cells are modeled estimates rather than measured storm paths, and report dots are not affected-area polygons. Geography and hazard filters apply to official reports and alerts; MRMS remains a separate rolling window. Preliminary reports can be incomplete or revised; verify damage on site. Not for life-safety decisions — follow official NWS warnings.</p>
      <Button variant="hero" size="lg" onClick={() => { go(home.lat, home.lng, 9); mapSection.current?.scrollIntoView({ block: "start", behavior: "auto" }); }}><Home />Focus my company area</Button>
    </div>
  );
}

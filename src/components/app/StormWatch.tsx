import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link, useNavigate } from "@tanstack/react-router";
import { Bell, CloudHail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCrm } from "@/components/app/CrmContext";
import { useCompany } from "@/lib/company";
import { getStormReports } from "@/lib/noaa.functions";
import { getLiveHail } from "@/lib/hail.functions";
import type { HailCell } from "@/lib/mrms";
import { geocodeAddress } from "@/lib/geocode.functions";
import { formatMagnitude, formatReportTime, type StormReport } from "@/lib/noaa";
import { findLeadHits, simulatedHail, type LeadHit } from "@/lib/storm-watch";
import { stormFocusSearch } from '@/lib/storm-focus';

interface StormWatchState {
  hits: LeadHit[];
  simulated: StormReport[];
  simulate: () => void;
  clearSimulated: () => void;
  home: HomeBase;
  setHomeAddress: (address: string) => Promise<boolean>;
  /** Today's + yesterday's hail reports plus any simulated storms: the window the alerts watch. */
  watchedReports: StormReport[];
  /** Live NOAA radar hail cells (last 24h) around the company area. */
  liveHail: HailCell[];
  liveHailAt: string | null;
  liveHailError: string | null;
  liveHailLoading: boolean;
  liveHailStale: boolean;
}
export interface HomeBase { address: string; lat: number; lng: number }
const DEFAULT_HOME: HomeBase = { address: "Washington, DC", lat: 38.9072, lng: -77.0369 };
const HOME_KEY = "stormbuddy-home-base";
/** The company home area saved on this device, or null when none was ever set (the built-in default is not a saved area). */
export function savedHomeBase(): HomeBase | null {
  try { const v = JSON.parse(localStorage.getItem(HOME_KEY) ?? "null"); return v && typeof v.lat === "number" && typeof v.lng === "number" ? { address: typeof v.address === "string" ? v.address : "", lat: v.lat, lng: v.lng } : null; } catch { return null; }
}
const Ctx = createContext<StormWatchState | null>(null);

/** Watches every lead address against today's and yesterday's NOAA hail reports and alerts the roofer on new hits. */
export function StormWatchProvider({ children }: { children: ReactNode }) {
  const navigate=useNavigate();
  const { leads, setLeads } = useCrm();
  const { active } = useCompany();
  const geocode = useServerFn(geocodeAddress);
  const todayQ = useQuery({ queryKey: ["spc", "today"], queryFn: () => getStormReports({ data: { day: "today" } }), staleTime: 5 * 60_000, refetchInterval: 10 * 60_000 });
  const yesterdayQ = useQuery({ queryKey: ["spc", "yesterday"], queryFn: () => getStormReports({ data: { day: "yesterday" } }), staleTime: 30 * 60_000 });
  const [simulated, setSimulated] = useState<StormReport[]>([]);
  const [home, setHome] = useState<HomeBase>(DEFAULT_HOME);
  useEffect(() => {
    try { const v = JSON.parse(localStorage.getItem(HOME_KEY) ?? "null"); if (v && typeof v.lat === "number") setHome(v); } catch { /* ignore */ }
  }, []);
  const setHomeAddress = async (address: string) => {
    const g = await geocode({ data: { address } });
    if (!g) { toast.error(`Couldn't find ${address} on the map.`); return false; }
    const next = { address, lat: g.lat, lng: g.lng };
    setHome(next); localStorage.setItem(HOME_KEY, JSON.stringify(next));
    toast.success(`Map now starts at ${address}`);
    return true;
  };

  // Put new leads on the map.
  const pending = useRef(new Set<string>());
  useEffect(() => {
    for (const l of leads) {
      // Imported leads awaiting address review keep no pin until corrected (no city-level guesses).
      if (l.lat != null || l.geocode?.status === "needs_review" || pending.current.has(l.id)) continue;
      pending.current.add(l.id);
      void geocode({ data: { address: l.address } }).then((g) => {
        if (!g) { toast.error(`Couldn't find ${l.address} on the map, so it isn't being watched.`); return; }
        setLeads((p) => p.map((x) => (x.id === l.id ? { ...x, lat: g.lat, lng: g.lng } : x)));
      });
    }
  }, [leads, geocode, setLeads]);

  const live = useServerFn(getLiveHail);
  const points = useMemo(() => leads.filter((l) => l.lat != null && l.lng != null).map((l) => ({ id: l.id, lat: l.lat!, lng: l.lng! })), [leads]);
  const liveQ = useQuery({ queryKey: ["live-hail", home.lat, home.lng, points.map((p) => `${p.id}:${p.lat}:${p.lng}`).join("|")], queryFn: () => live({ data: { center: { lat: home.lat, lng: home.lng }, points } }), staleTime: 4 * 60_000, refetchInterval: 5 * 60_000 });
  // Keep the actual matched radar cell; the property remains context, not a substituted storm coordinate.
  const radarHits = useMemo<StormReport[]>(() => (liveQ.data?.hits ?? []).flatMap((h) => {
    return [{ kind: "hail" as const, time: "Radar, last 24h", magnitude: String(Math.round(h.inches * 100)), location: "Radar estimate (NOAA MRMS)", county: "", state: "", lat: h.lat, lng: h.lng, observedAt: liveQ.data?.validAt ?? null, source: "radar" as const, eventId: `mrms:${liveQ.data?.validAt ?? "unknown"}:${h.lat.toFixed(5)}:${h.lng.toFixed(5)}`, comments: `Radar-estimated hail within ${h.miles.toFixed(1)} mi of this address — not a confirmed roof hit` }];
  }), [liveQ.data, points]);
  const trainingReports = useMemo(() => active.isSandbox ? simulated : [], [active.isSandbox, simulated]);
  useEffect(() => { setSimulated([]); }, [active.companyId]);
  const reports = useMemo(() => [...(todayQ.data?.reports ?? []).map(r=>({...r,day:'today'})), ...(yesterdayQ.data?.reports ?? []).map(r=>({...r,day:'yesterday'})), ...radarHits.map(r=>({...r,day:'today'})), ...trainingReports.map(r=>({...r,day:'today'}))], [todayQ.data, yesterdayQ.data, radarHits, trainingReports]);
  const hits = useMemo(() => findLeadHits(leads, reports), [leads, reports]);

  const notified = useRef(new Set<string>());
  useEffect(() => {
    for (const h of hits) {
      const key = `${h.lead.id}:${h.report.lat}:${h.report.lng}:${h.report.time}`;
      if (notified.current.has(key)) continue;
      notified.current.add(key);
      toast.warning(`${h.lead.name}: ${formatMagnitude(h.report)} ${h.report.time.startsWith("Radar") ? "radar estimate" : "reported"} nearby`, { description: `${h.lead.address} · ${h.miles.toFixed(1)} mi away`, duration: 8000,action:{label:'View affected area',onClick:()=>void navigate({to:'/dashboard/storm',search:stormFocusSearch(h.report)})} });
    }
  }, [hits]);

  const simulate = () => {
    if (!active.isSandbox) return;
    const target = leads.find((l) => l.lat != null && !hits.some((h) => h.lead.id === l.id));
    if (!target || target.lat == null || target.lng == null) { toast.info("Every mapped lead already shows a hit."); return; }
    setSimulated((s) => [...s, simulatedHail(target.lat!, target.lng!, [1, 1.25, 1.75, 2.5][s.length % 4])]);
  };

  return <Ctx.Provider value={{ hits, simulated: trainingReports, simulate, clearSimulated: () => setSimulated([]), home, setHomeAddress, watchedReports: reports, liveHail: liveQ.data?.cells ?? [], liveHailAt: liveQ.data?.validAt ?? liveQ.data?.lastValidAt ?? null, liveHailError: liveQ.isError ? "Company-area radar hail could not be loaded." : liveQ.data?.error ?? null, liveHailLoading: liveQ.isLoading, liveHailStale: liveQ.isError || !!liveQ.data?.stale }}>{children}</Ctx.Provider>;
}

export function useStormWatch() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useStormWatch requires StormWatchProvider");
  return c;
}

export function StormBell() {
  const { hits } = useStormWatch();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Storm alerts: ${hits.length} leads hit`}>
          <Bell />
          {hits.length > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">{hits.length}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="border-b border-border p-3"><p className="font-semibold">Storm alerts</p><p className="text-xs text-muted-foreground">Leads with hail within 10 miles, today or yesterday.</p></div>
        <div className="max-h-80 overflow-y-auto">
          {hits.length === 0 ? <p className="p-3 text-sm text-muted-foreground">No leads have been hit. You're all clear.</p> : hits.map((h) => (
            <Link key={h.lead.id} to="/dashboard/storm" search={stormFocusSearch(h.report)} className="flex gap-2 border-b border-border p-3 text-sm last:border-0 hover:bg-accent">
              <CloudHail className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
              <div><p className="font-medium">{h.lead.name}</p><p className="text-xs text-muted-foreground">{formatMagnitude(h.report)} · {h.miles.toFixed(1)} mi away · {formatReportTime(h.report.time)}{h.report.location === "Simulated storm" ? " · simulated" : ""}</p></div>
            </Link>
          ))}
        </div>
        <div className="p-2"><Button asChild size="sm" variant="outline" className="w-full"><Link to="/dashboard/storm">Open Storm Intelligence map</Link></Button></div>
      </PopoverContent>
    </Popover>
  );
}

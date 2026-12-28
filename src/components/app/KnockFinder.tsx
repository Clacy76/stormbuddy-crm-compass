import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DoorOpen, Hourglass, BookmarkPlus, Check, Trash2, ListChecks, Mailbox, Search, MapPin } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useCompany } from "@/lib/company";
import { useCompanyRecord } from "@/lib/company-records";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getKnockZones } from "@/lib/hail.functions";
import { reverseGeocode, geocodeAddress } from "@/lib/geocode.functions";
import { daysBetween, type KnockZone } from "@/lib/knock-zones";
import {currentLocation} from '@/lib/mobile';
import { canSeePage } from "@/lib/permissions";
import { usePerms } from "@/lib/dash-role";
import { outreachLink, type AreaFrom } from "@/lib/outreach";

export interface KnockList { id: string; place: string; lat: number; lng: number; day: string; inches: number; deadline: string; savedBy: string; savedAt: string; done: boolean }
export type KnockSelection = Pick<KnockZone, "id" | "lat" | "lng" | "day" | "inches" | "deadline"> & { place: string };

const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/** Finds hail-hit neighborhoods near the company whose insurance claim window is closing soon. */
export function KnockFinder({ home, onZones, onGo, onSelect }: { home: { lat: number; lng: number; address: string }; onZones: (z: KnockZone[]) => void; onGo: (lat: number, lng: number) => void; onSelect?: (selection: KnockSelection) => void }) {
  const [on, setOn] = useState(false);
  const [claimMonths, setClaimMonths] = useState(12);
  const [miles, setMiles] = useState(30);
  const [warnDays, setWarnDays] = useState(120);
  const [areaText, setAreaText] = useState("");
  const [looking, setLooking] = useState(false);
  const [manual, setManual] = useState<typeof home | null>(null);
  const center = manual ?? home;
  const { displayName } = useCompany();
  const [lists, setLists] = useCompanyRecord<KnockList[]>("knock_lists", []);
  // The storm screen hands an area to Proactive Outreach; the Daily Team Plan picker keeps its single choice.
  const canOutreach = canSeePage("/dashboard/proactive-outreach", usePerms()) && !onSelect;
  const [picked, setPicked] = useState<{ place: string; lat: number; lng: number; from: AreaFrom } | null>(null);
  const [asking, setAsking] = useState(false);
  const areaInput = useRef<HTMLInputElement>(null);
  const pick = (z: { place: string; lat: number; lng: number }, from: AreaFrom) => { setPicked({ place: z.place, lat: z.lat, lng: z.lng, from }); setAsking(false); onGo(z.lat, z.lng); };
  const outreach = canOutreach && (picked
    ? <Button asChild variant="secondary" className="h-auto min-h-9 max-w-full whitespace-normal"><Link to="/dashboard/proactive-outreach" search={outreachLink(picked, picked.from)}><Mailbox />Proactive Outreach: {picked.place}</Link></Button>
    : <Button variant="secondary" onClick={() => { setOn(true); setAsking(true); setTimeout(() => areaInput.current?.focus()); }}><Mailbox />Proactive Outreach</Button>);
  const today = new Date().toISOString().slice(0, 10);
  const save = (z: KnockZone & { place: string }) => {
    if (lists.some((l) => l.id === z.id)) return;
    setLists((p) => [{ id: z.id, place: z.place, lat: z.lat, lng: z.lng, day: z.day, inches: z.inches, deadline: z.deadline, savedBy: displayName, savedAt: today, done: false }, ...p]);
    toast.success(`Saved "${z.place}" to canvassing lists`, { description: "Everyone on your team can see it." });
  };
  const saved = (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><ListChecks className="h-5 w-5 text-ink-primary" />Saved canvassing lists ({lists.filter((l) => !l.done).length} open)</CardTitle></CardHeader>
      <CardContent className="space-y-1 text-sm">
        {[...lists].sort((a, b) => Number(a.done) - Number(b.done) || a.deadline.localeCompare(b.deadline)).map((l) => {
          const left = daysBetween(today, l.deadline);
          return <div key={l.id} className={`flex flex-wrap items-center gap-2 rounded-md border border-border p-2 ${l.done ? "opacity-50" : ""}`}>
            <button className="min-w-[180px] flex-1 text-left hover:underline" aria-pressed={canOutreach ? picked?.lat === l.lat && picked.lng === l.lng : undefined} onClick={() => pick(l, "saved")}>
              <strong className="block truncate">{l.place}</strong>
              <span className="text-xs text-muted-foreground">{l.inches.toFixed(2)}" hail {fmtDay(l.day)} · {left < 0 ? "deadline passed" : `${left} days left`} · saved by {l.savedBy || "team"}</span>
            </button>
            {onSelect && <Button size="sm" variant="default" onClick={() => onSelect(l)}>Use in Daily Team Plan</Button>}
            {canOutreach && <Button asChild size="sm" variant="outline"><Link to="/dashboard/proactive-outreach" search={outreachLink(l, "saved")}><Mailbox />Proactive Outreach</Link></Button>}
            <Button size="sm" variant={l.done ? "secondary" : "outline"} onClick={() => setLists((p) => p.map((x) => x.id === l.id ? { ...x, done: !x.done } : x))}><Check />{l.done ? "Worked" : "Mark worked"}</Button>
            <Button size="icon" variant="ghost" aria-label={`Remove ${l.place}`} onClick={() => setLists((p) => p.filter((x) => x.id !== l.id))}><Trash2 /></Button>
          </div>;
        })}
      </CardContent>
    </Card>
  );
  const q = useQuery({
    queryKey: ["knock-zones", center.lat, center.lng, claimMonths, miles, warnDays], enabled: on, staleTime: 30 * 60_000,
    queryFn: async () => {
      const r = await getKnockZones({ data: { lat: center.lat, lng: center.lng, miles, claimMonths, warnDays } });
      const top = r.zones.slice(0, 12);
      const names = await Promise.all(top.map((z) => reverseGeocode({ data: { lat: z.lat, lng: z.lng } }).catch(() => null)));
      const zones = top.map((z, i) => ({ ...z, place: names[i] ?? `${z.lat.toFixed(3)}, ${z.lng.toFixed(3)}` }));
      onZones(zones);
      return { ...r, zones, total: r.zones.length };
    },
  });
  const findArea = async () => {
    const a = areaText.trim();
    if (a.length < 2) { setManual(null); setPicked(null); return; }
    setLooking(true);
    const g = await geocodeAddress({ data: { address: a.length < 3 ? `${a} state` : a } }).catch(() => null);
    setLooking(false);
    if (!g) { toast.error(`Couldn't find "${a}"`, { description: "Try a city and state, a ZIP code, or a state name." }); return; }
    setManual({ lat: g.lat, lng: g.lng, address: a });
    pick({ place: a, lat: g.lat, lng: g.lng }, "search");
  };
  const sel = "h-8 rounded-md border border-input bg-background px-1 text-xs";

  if (!on) return (
    <div className="space-y-3">
      <Button variant="hero" size="lg" className="w-full sm:w-auto" onClick={() => setOn(true)}><DoorOpen />Show me where to knock</Button>
      <Button variant="outline" onClick={async()=>{try{const p=await currentLocation();setManual({lat:p.latitude,lng:p.longitude,address:'Current location'});setOn(true);onGo(p.latitude,p.longitude);}catch{toast.error('Location unavailable or denied. Search by city or address instead.');}}}><MapPin/>Use my location</Button>
      {outreach}
      {lists.length > 0 && saved}
    </div>
  );

  return (
    <div className="space-y-3">
    <Card className="border-primary/40">
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base"><Hourglass className="h-5 w-5 text-ink-primary" />Where to knock: claim time running out
          <span className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">{outreach}<Button size="sm" variant="ghost" onClick={() => { setOn(false); onZones([]); }}>Hide</Button></span>
        </CardTitle>
        {asking && !picked && <p role="status" className="text-sm font-medium">Search a city, ZIP or state, or pick an area below, then press Proactive Outreach again.</p>}
        <form className="flex flex-wrap items-end gap-2 pt-2" onSubmit={(e) => { e.preventDefault(); void findArea(); }}>
          <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-xs font-medium">Area (city & state, ZIP, or state)
            <span className="flex gap-1">
              <Input ref={areaInput} value={areaText} onChange={(e) => setAreaText(e.target.value)} placeholder={`e.g. Tulsa, OK · 73099 · Texas`} className="h-8" />
              <Button type="submit" size="sm" disabled={looking}><Search />{looking ? "Finding…" : "Search"}</Button>
            </span>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">Distance
            <select aria-label="Distance" className={sel} value={miles} onChange={(e) => setMiles(Number(e.target.value))}>
              {[10, 20, 30, 50, 75].map((m) => <option key={m} value={m}>{m} miles</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">Claim window
            <select aria-label="Claim window" className={sel} value={claimMonths} onChange={(e) => setClaimMonths(Number(e.target.value))}>
              {[6, 12, 18, 24].map((m) => <option key={m} value={m}>{m} months</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">Deadline within
            <select aria-label="Deadline within" className={sel} value={warnDays} onChange={(e) => setWarnDays(Number(e.target.value))}>
              {[30, 60, 90, 120, 180].map((d) => <option key={d} value={d}>{d} days</option>)}
            </select>
          </label>
          {manual !== null && <Button type="button" size="sm" variant="outline" onClick={() => { setManual(null); setPicked(null); setAreaText(""); }}><MapPin />My area</Button>}
        </form>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <p className="text-xs text-muted-foreground">Neighborhoods within {miles} miles of <strong>{center.address}</strong> hit by 1"+ hail, whose claim deadline is in the next {warnDays} days. Soonest deadline first. Claim windows vary by state and policy — check the homeowner's policy.</p>
        {q.isLoading ? <p className="text-muted-foreground">Searching past hail maps…</p>
          : q.error ? <p className="text-destructive">Couldn't load past hail right now.</p>
          : !q.data?.zones.length ? <p className="text-muted-foreground">No 1"+ hail in this area with a deadline in the next {warnDays} days. Try a wider distance, a longer deadline, or another area.</p>
          : <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{q.data.zones.map((z) => (
            <div key={z.id} className={`rounded-md border p-2 ${z.daysLeft <= 30 ? "border-destructive/50 bg-destructive/5" : "border-border"}`}>
              <button onClick={() => pick(z, "knock")} className="block w-full text-left hover:underline">
                <div className="flex items-center justify-between gap-2"><strong className="truncate">{z.place}</strong><span className={`shrink-0 text-xs font-bold ${z.daysLeft <= 30 ? "text-destructive" : "text-ink-primary"}`}>{z.daysLeft} days left</span></div>
                <div className="text-xs text-muted-foreground">{z.inches.toFixed(2)}" hail on {fmtDay(z.day)} · deadline {fmtDay(z.deadline)}</div>
              </button>
              {lists.some((l) => l.id === z.id)
                ? <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><Check className="h-3 w-3" />Saved</p>
                : <Button size="sm" variant="outline" className="mt-1 h-7 w-full" onClick={() => save(z)}><BookmarkPlus />Save as canvassing list</Button>}
              {onSelect && <Button size="sm" className="mt-1 h-7 w-full" onClick={() => onSelect(z)}>Use in Daily Team Plan</Button>}
              {canOutreach && <Button asChild size="sm" variant="outline" className="mt-1 h-7 w-full"><Link to="/dashboard/proactive-outreach" search={outreachLink(z, "knock")}><Mailbox />Proactive Outreach</Link></Button>}
            </div>))}</div>}
        {q.data && q.data.total > q.data.zones.length && <p className="text-[11px] text-muted-foreground">Showing the 12 most urgent of {q.data.total} areas.</p>}
        <p className="text-[11px] text-muted-foreground">Source: NOAA radar hail maps (MRMS). Radar estimates hail size; verify damage on site.</p>
      </CardContent>
    </Card>
    {lists.length > 0 && saved}
    </div>
  );
}

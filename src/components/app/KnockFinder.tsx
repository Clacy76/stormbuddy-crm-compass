import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DoorOpen, Hourglass, BookmarkPlus, Check, Trash2, ListChecks } from "lucide-react";
import { toast } from "sonner";
import { useCompany } from "@/lib/company";
import { useCompanyRecord } from "@/lib/company-records";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getKnockZones } from "@/lib/hail.functions";
import { reverseGeocode } from "@/lib/geocode.functions";
import { daysBetween, type KnockZone } from "@/lib/knock-zones";

export interface KnockList { id: string; place: string; lat: number; lng: number; day: string; inches: number; deadline: string; savedBy: string; savedAt: string; done: boolean }

const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/** Finds hail-hit neighborhoods near the company whose insurance claim window is closing soon. */
export function KnockFinder({ home, onZones, onGo }: { home: { lat: number; lng: number; address: string }; onZones: (z: KnockZone[]) => void; onGo: (lat: number, lng: number) => void }) {
  const [on, setOn] = useState(false);
  const [claimMonths, setClaimMonths] = useState(12);
  const { displayName } = useCompany();
  const [lists, setLists] = useCompanyRecord<KnockList[]>("knock_lists", []);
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
          return <div key={l.id} className={`flex items-center gap-2 rounded-md border border-border p-2 ${l.done ? "opacity-50" : ""}`}>
            <button className="min-w-0 flex-1 text-left hover:underline" onClick={() => onGo(l.lat, l.lng)}>
              <strong className="block truncate">{l.place}</strong>
              <span className="text-xs text-muted-foreground">{l.inches.toFixed(2)}" hail {fmtDay(l.day)} · {left < 0 ? "deadline passed" : `${left} days left`} · saved by {l.savedBy || "team"}</span>
            </button>
            <Button size="sm" variant={l.done ? "secondary" : "outline"} onClick={() => setLists((p) => p.map((x) => x.id === l.id ? { ...x, done: !x.done } : x))}><Check />{l.done ? "Worked" : "Mark worked"}</Button>
            <Button size="icon" variant="ghost" aria-label={`Remove ${l.place}`} onClick={() => setLists((p) => p.filter((x) => x.id !== l.id))}><Trash2 /></Button>
          </div>;
        })}
      </CardContent>
    </Card>
  );
  const q = useQuery({
    queryKey: ["knock-zones", home.lat, home.lng, claimMonths], enabled: on, staleTime: 30 * 60_000,
    queryFn: async () => {
      const r = await getKnockZones({ data: { lat: home.lat, lng: home.lng, miles: 30, claimMonths, warnDays: 120 } });
      const top = r.zones.slice(0, 12);
      const names = await Promise.all(top.map((z) => reverseGeocode({ data: { lat: z.lat, lng: z.lng } }).catch(() => null)));
      const zones = top.map((z, i) => ({ ...z, place: names[i] ?? `${z.lat.toFixed(3)}, ${z.lng.toFixed(3)}` }));
      onZones(zones);
      return { ...r, zones, total: r.zones.length };
    },
  });

  if (!on) return (
    <div className="space-y-3">
      <Button variant="hero" size="lg" className="w-full sm:w-auto" onClick={() => setOn(true)}><DoorOpen />Show me where to knock</Button>
      {lists.length > 0 && saved}
    </div>
  );

  return (
    <div className="space-y-3">
    <Card className="border-primary/40">
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base"><Hourglass className="h-5 w-5 text-ink-primary" />Where to knock: claim time running out
          <span className="ml-auto flex items-center gap-1 text-xs font-normal">Claim window
            <select aria-label="Claim window" className="h-8 rounded-md border border-input bg-background px-1" value={claimMonths} onChange={(e) => setClaimMonths(Number(e.target.value))}>
              {[6, 12, 18, 24].map((m) => <option key={m} value={m}>{m} months</option>)}
            </select>
            <Button size="sm" variant="ghost" onClick={() => { setOn(false); onZones([]); }}>Hide</Button>
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <p className="text-xs text-muted-foreground">Neighborhoods within 30 miles of {home.address} hit by 1"+ hail, whose claim deadline is in the next 4 months. Soonest deadline first. Claim windows vary by state and policy — check the homeowner's policy.</p>
        {q.isLoading ? <p className="text-muted-foreground">Searching past hail maps…</p>
          : q.error ? <p className="text-destructive">Couldn't load past hail right now.</p>
          : !q.data?.zones.length ? <p className="text-muted-foreground">No 1"+ hail near you with a deadline in the next 4 months.</p>
          : <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{q.data.zones.map((z) => (
            <div key={z.id} className={`rounded-md border p-2 ${z.daysLeft <= 30 ? "border-destructive/50 bg-destructive/5" : "border-border"}`}>
              <button onClick={() => onGo(z.lat, z.lng)} className="block w-full text-left hover:underline">
                <div className="flex items-center justify-between gap-2"><strong className="truncate">{z.place}</strong><span className={`shrink-0 text-xs font-bold ${z.daysLeft <= 30 ? "text-destructive" : "text-ink-primary"}`}>{z.daysLeft} days left</span></div>
                <div className="text-xs text-muted-foreground">{z.inches.toFixed(2)}" hail on {fmtDay(z.day)} · deadline {fmtDay(z.deadline)}</div>
              </button>
              {lists.some((l) => l.id === z.id)
                ? <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><Check className="h-3 w-3" />Saved</p>
                : <Button size="sm" variant="outline" className="mt-1 h-7 w-full" onClick={() => save(z)}><BookmarkPlus />Save as canvassing list</Button>}
            </div>))}</div>}
        {q.data && q.data.total > q.data.zones.length && <p className="text-[11px] text-muted-foreground">Showing the 12 most urgent of {q.data.total} areas.</p>}
        <p className="text-[11px] text-muted-foreground">Source: NOAA radar hail maps (MRMS). Radar estimates hail size; verify damage on site.</p>
      </CardContent>
    </Card>
    {lists.length > 0 && saved}
    </div>
  );
}

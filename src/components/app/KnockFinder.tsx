import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DoorOpen, Hourglass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getKnockZones } from "@/lib/hail.functions";
import { reverseGeocode } from "@/lib/geocode.functions";
import type { KnockZone } from "@/lib/knock-zones";

const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/** Finds hail-hit neighborhoods near the company whose insurance claim window is closing soon. */
export function KnockFinder({ home, onZones, onGo }: { home: { lat: number; lng: number; address: string }; onZones: (z: KnockZone[]) => void; onGo: (lat: number, lng: number) => void }) {
  const [on, setOn] = useState(false);
  const [claimMonths, setClaimMonths] = useState(12);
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
    <Button variant="hero" size="lg" className="w-full sm:w-auto" onClick={() => setOn(true)}><DoorOpen />Show me where to knock</Button>
  );

  return (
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
            <button key={z.id} onClick={() => onGo(z.lat, z.lng)} className={`rounded-md border p-2 text-left hover:bg-muted ${z.daysLeft <= 30 ? "border-destructive/50 bg-destructive/5" : "border-border"}`}>
              <div className="flex items-center justify-between gap-2"><strong className="truncate">{z.place}</strong><span className={`shrink-0 text-xs font-bold ${z.daysLeft <= 30 ? "text-destructive" : "text-ink-primary"}`}>{z.daysLeft} days left</span></div>
              <div className="text-xs text-muted-foreground">{z.inches.toFixed(2)}" hail on {fmtDay(z.day)} · deadline {fmtDay(z.deadline)}</div>
            </button>))}</div>}
        {q.data && q.data.total > q.data.zones.length && <p className="text-[11px] text-muted-foreground">Showing the 12 most urgent of {q.data.total} areas.</p>}
        <p className="text-[11px] text-muted-foreground">Source: NOAA radar hail maps (MRMS). Radar estimates hail size; verify damage on site.</p>
      </CardContent>
    </Card>
  );
}

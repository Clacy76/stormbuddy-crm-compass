import { ExternalLink, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatMagnitude, type StormReport, type WeatherAlert } from "@/lib/noaa";

const timestamp = (value?: string | null) => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString(undefined, { timeZoneName: "short" }) : "Observation time unavailable";

export function OfficialStormFeed({ reports, alerts, reportError, alertError, loading, checkedAt, day, onGo,onLocateAlert }: {
  reports: StormReport[]; alerts: WeatherAlert[]; reportError?: string | null; alertError?: string | null;
  loading: boolean; checkedAt: number; day: string; onGo: (lat: number, lng: number) => void;
  onLocateAlert?: (alert:WeatherAlert)=>void;
}) {
  return <section className="min-w-0 border-t border-border py-4" aria-label="Official storm feed">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-bold">Official storm feed</h3>
      <span className="text-xs text-muted-foreground">{checkedAt ? `Checked ${timestamp(new Date(checkedAt).toISOString())}` : "Checking official sources…"}</span>
    </div>
    <Tabs defaultValue="alerts">
      <TabsList><TabsTrigger value="alerts">NWS alerts ({alerts.length})</TabsTrigger><TabsTrigger value="reports">SPC reports ({reports.length})</TabsTrigger></TabsList>
      <TabsContent value="alerts">
        <p className="mb-2 text-xs text-muted-foreground">National Weather Service · weather.gov · active warnings and watches</p>
        {alertError ? <p role="status" className="text-sm text-warning-ink">{alertError}</p> : loading ? <p className="text-sm text-muted-foreground">Loading official alerts…</p> : alerts.length === 0 ? <p className="text-sm text-muted-foreground">No active alerts match these filters. This does not mean no storms are occurring.</p> : <div className="max-h-80 divide-y divide-border overflow-y-auto">
          {alerts.map((a) => <article key={a.id} className="py-3 text-sm">
            {a.polygons.length>0&&onLocateAlert&&<Button variant="outline" size="sm" onClick={()=>onLocateAlert(a)}><MapPin/>View affected area</Button>}
            <div className="flex flex-wrap justify-between gap-2"><strong>{a.event}</strong><Button asChild variant="outline" size="sm"><a href={a.sourceUrl ?? "https://www.weather.gov/"} target="_blank" rel="noopener noreferrer">NWS bulletin<ExternalLink /></a></Button></div>
            <p className="mt-1">{a.headline}</p><p className="text-xs text-muted-foreground">{a.areaDesc}</p>
            <p className="mt-1 text-xs text-muted-foreground">Issued {timestamp(a.sent)} · Begins {timestamp(a.onset)} · Expires {timestamp(a.expires)}</p>
          </article>)}
        </div>}
      </TabsContent>
      <TabsContent value="reports">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">NOAA Storm Prediction Center · {day} convective day (12:00 UTC–12:00 UTC next day) · preliminary observations</p><Button asChild variant="outline" size="sm"><a href="https://www.spc.noaa.gov/climo/reports/" target="_blank" rel="noopener noreferrer">SPC source<ExternalLink /></a></Button></div>
        {reportError ? <p role="status" className="text-sm text-warning-ink">{reportError}</p> : loading ? <p className="text-sm text-muted-foreground">Loading official reports…</p> : reports.length === 0 ? <p className="text-sm text-muted-foreground">No official reports match these filters; reports may arrive later.</p> : <div className="max-h-80 divide-y divide-border overflow-y-auto">
          {reports.map((r, i) => <article key={`${r.kind}-${r.lat}-${r.lng}-${r.time}-${i}`} className="flex items-start justify-between gap-3 py-3 text-sm">
            <div className="min-w-0"><strong>{formatMagnitude(r)}</strong><p>{r.location}, {r.county} County, {r.state}</p><p className="text-xs text-muted-foreground">Observed {timestamp(r.observedAt)} · NOAA SPC</p><p className="mt-1 text-xs text-muted-foreground">{r.comments}</p></div>
            <Button size="icon" variant="outline" aria-label={`Locate report near ${r.location}`} onClick={() => onGo(r.lat, r.lng)}><MapPin /></Button>
          </article>)}
        </div>}
      </TabsContent>
    </Tabs>
  </section>;
}
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowRight, ExternalLink, MapPin, X } from "lucide-react";
import type { MapPin as Pin } from "@/components/app/StormMap";
import { formatMagnitude, formatReportTime } from "@/lib/noaa";

const KEY = import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY"] as string | undefined;

/** The managed browser key only answers for deployed StormBuddy hosts, not the local dev preview. */
const embeddable = () => {
  const h = window.location.hostname;
  return !/-devserver-.*\.lovableproject\.com$/.test(h) && !/^localhost$/.test(h) && !/^127\.0\.0\.1$/.test(h);
};

/** Side panel for a pin the roofer clicked: who lives there, what hail did, and the street outside. */
export function PinSpotlight({ pin, onClose }: { pin: Pin; onClose: () => void }) {
  const [canEmbed, setCanEmbed] = useState(false);
  useEffect(() => { setCanEmbed(!!KEY && embeddable()); }, []);
  const pano = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${pin.lat},${pin.lng}`;
  const maps = `https://www.google.com/maps/search/?api=1&query=${pin.lat},${pin.lng}`;
  const hit = pin.hit;
  // Lead pins carry the lead's record id; knock zones and checked addresses don't.
  const leadId = pin.id.startsWith("knock-") || pin.id === "checked-address" ? null : pin.id;
  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 bg-kpi-orange/8 px-4 py-3">
        <CardTitle className="flex min-w-0 items-center gap-2 text-base">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-kpi-orange/15 text-kpi-orange"><MapPin className="h-4 w-4" /></span>
          <span className="min-w-0 truncate">{pin.name}</span>
        </CardTitle>
        <button aria-label="Close" onClick={onClose} className="shrink-0 rounded p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground"><X className="h-4 w-4" /></button>
      </CardHeader>
      <CardContent className="space-y-3 p-4 text-sm">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Address</p>
          {leadId
            ? <Link to="/dashboard/leads/$leadId" params={{ leadId }} className="font-semibold text-primary underline-offset-2 hover:underline">{pin.address || "No address on file"}</Link>
            : <p className="font-semibold">{pin.address || "No address on file"}</p>}
        </div>
        <p className={`text-xs ${hit ? "font-bold text-destructive" : "text-muted-foreground"}`}>
          {hit ? `Hail near · ${formatMagnitude(hit.report)} · ${hit.miles.toFixed(1)} mi away · ${formatReportTime(hit.report.time)}` : pin.statusText ?? "Monitored · no hail nearby"}
        </p>
        {pin.rep && <p className="text-xs text-muted-foreground">Picked by {pin.rep}</p>}
        {canEmbed && KEY
          ? <iframe title={`Street view of ${pin.address || pin.name}`} src={`https://www.google.com/maps/embed/v1/streetview?key=${KEY}&location=${pin.lat},${pin.lng}&heading=0&pitch=0`} className="h-48 w-full rounded-lg border border-border" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" />
          : <div className="grid h-28 place-items-center rounded-lg border border-dashed border-border bg-muted/40 px-3 text-center text-xs text-muted-foreground">Street view opens in Google Maps.</div>}
        <div className="flex gap-2">
          {leadId && <Button asChild size="sm" className="flex-1"><Link to="/dashboard/leads/$leadId" params={{ leadId }}><ArrowRight className="h-3.5 w-3.5" />Open lead</Link></Button>}
          <Button asChild size="sm" variant={leadId ? "outline" : "hero"} className={leadId ? "" : "flex-1"}><a href={pano} target="_blank" rel="noreferrer"><ExternalLink className="h-3.5 w-3.5" />Street view</a></Button>
          <Button asChild size="sm" variant="outline"><a href={maps} target="_blank" rel="noreferrer">Map</a></Button>
        </div>
      </CardContent>
    </Card>
  );
}

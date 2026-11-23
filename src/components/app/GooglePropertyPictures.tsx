import { useEffect, useState } from "react";
import { ExternalLink, MapPin, RefreshCw, Satellite } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CollapseSection } from "@/components/app/CollapseSection";
import { googleSatelliteEmbedUrl, googleStreetViewUrl } from "@/lib/google-property-imagery";

/** Picture-only Google provider view. Roof geometry and editing stay in their separate report canvas. */
export function GooglePropertyPictures({ lat, lng, address, imageryDate }: {
  lat: number;
  lng: number;
  address: string;
  imageryDate?: string | null;
}) {
  const point = { lat, lng };
  const satelliteUrl = googleSatelliteEmbedUrl(point);
  const streetViewUrl = googleStreetViewUrl(point);
  const [retry, setRetry] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
    const timeout = window.setTimeout(() => {
      setLoaded((current) => {
        if (!current) setFailed(true);
        return current;
      });
    }, 20_000);
    return () => window.clearTimeout(timeout);
  }, [satelliteUrl, retry]);

  if (!satelliteUrl || !streetViewUrl) return null;

  return (
    <CollapseSection
      title={<span className="inline-flex items-center gap-2"><Satellite className="h-4 w-4" />Google property pictures</span>}
      className="rounded-md border p-3"
      actions={<Button asChild size="sm" variant="outline" className="no-print">
        <a href={streetViewUrl} target="_blank" rel="noreferrer"><MapPin className="h-4 w-4" />Open Street View<ExternalLink className="h-3.5 w-3.5" /></a>
      </Button>}
    >
      <p className="text-xs text-muted-foreground">Picture-only provider view. No roof tracing, uploaded imagery, map-based editing, or geometry overlays are enabled here. Street View opens separately in Google Maps.</p>
      <div className="relative mt-3 h-[320px] overflow-hidden rounded-md border bg-muted sm:h-[420px]">
        <iframe
          key={`${satelliteUrl}:${retry}`}
          data-testid="google-satellite-view"
          title={`Google satellite picture of ${address}`}
          src={satelliteUrl}
          className="block h-full w-full border-0"
          loading="eager"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
          onLoad={() => { setLoaded(true); setFailed(false); }}
          onError={() => setFailed(true)}
        />
        {!loaded && <div className="absolute inset-0 grid place-items-center bg-muted p-4 text-center text-sm text-muted-foreground">
          <div className="space-y-3">
            <p role={failed ? "alert" : "status"}>{failed ? "Google couldn't load this property picture. Your saved roof numbers are unchanged." : "Loading Google satellite picture…"}</p>
            {failed && <div className="flex flex-wrap justify-center gap-2">
              <Button size="sm" variant="outline" className="no-print" onClick={() => setRetry((value) => value + 1)}><RefreshCw className="h-4 w-4" />Retry picture</Button>
              <Button asChild size="sm" variant="outline" className="no-print"><a href={streetViewUrl} target="_blank" rel="noreferrer">Open in Google Maps<ExternalLink className="h-4 w-4" /></a></Button>
            </div>}
          </div>
        </div>}
      </div>
      <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">Google does not supply a capture date for this picture view here; see its imagery attribution.{imageryDate ? ` The ${imageryDate} Solar imagery date applies only to the numerical roof scan, not necessarily to this picture.` : " The numerical roof scan has no saved imagery date."}</p>
    </CollapseSection>
  );
}

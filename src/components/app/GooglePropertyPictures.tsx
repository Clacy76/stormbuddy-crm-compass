import { useEffect, useRef, useState } from "react";
import { ExternalLink, MapPin, RefreshCw, Satellite } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CollapseSection } from "@/components/app/CollapseSection";
import { GOOGLE_MAP_AUTH_MESSAGE, loadRoofGoogleMaps, subscribeToGoogleMapAuthFailure } from "@/lib/google-maps-loader";
import { GOOGLE_PROPERTY_WIDE_ZOOM, GOOGLE_PROPERTY_ZOOM, googleSatelliteMapOptions, googleStreetViewUrl, validGooglePropertyPoint } from "@/lib/google-property-imagery";

type PictureStatus = "loading" | "ready" | "no_tiles" | "provider_error";

function googleMapsPropertyUrl(point: { lat: number; lng: number }) {
  if (!validGooglePropertyPoint(point)) return null;
  const params = new URLSearchParams({ api: "1", query: `${point.lat},${point.lng}`, zoom: String(GOOGLE_PROPERTY_ZOOM), basemap: "satellite" });
  return `https://www.google.com/maps/@?${params.toString()}`;
}

function canRetryProviderError(message: string) {
  return message !== GOOGLE_MAP_AUTH_MESSAGE && !/browser key is not configured/i.test(message);
}

/** Supported Google Maps picture-only view. Roof geometry and editing stay in their separate report canvas. */
export function GooglePropertyPictures({ lat, lng, address, imageryDate, variant = "measurement" }: {
  lat: number;
  lng: number;
  address: string;
  imageryDate?: string | null;
  variant?: "measurement" | "lead";
}) {
  const isLead = variant === "lead";
  const point = { lat, lng };
  const streetViewUrl = googleStreetViewUrl(point);
  const propertyUrl = googleMapsPropertyUrl(point);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const [retry, setRetry] = useState(0);
  const [zoom, setZoom] = useState(GOOGLE_PROPERTY_ZOOM);
  const [status, setStatus] = useState<PictureStatus>("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let map: any = null;
    let maps: any = null;
    let tileTimeout = 0;
    let resizeObserver: ResizeObserver | undefined;
    const unsubscribe = subscribeToGoogleMapAuthFailure((message) => {
      if (!active) return;
      window.clearTimeout(tileTimeout);
      setError(message);
      setStatus("provider_error");
    });
    setStatus("loading");
    setError(null);
    mapRef.current = null;
    containerRef.current?.replaceChildren();

    void loadRoofGoogleMaps(
      import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY"],
      import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_TRACKING_ID"],
    ).then((namespace) => {
      if (!active || !containerRef.current) return;
      const options = googleSatelliteMapOptions(point, zoom);
      if (!options) throw new Error("This saved measurement has invalid property coordinates");
      maps = namespace.maps;
      map = new maps.Map(containerRef.current, options);
      mapRef.current = map;
      map.addListener("tilesloaded", () => {
        if (!active) return;
        window.clearTimeout(tileTimeout);
        setStatus("ready");
      });
      tileTimeout = window.setTimeout(() => {
        if (active) setStatus("no_tiles");
      }, 20_000);
      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => {
          if (map && maps) maps.event.trigger(map, "resize");
        });
        resizeObserver.observe(containerRef.current);
      }
    }).catch((cause) => {
      if (!active) return;
      setError(cause instanceof Error ? cause.message : "Google satellite imagery could not be loaded");
      setStatus("provider_error");
    });

    return () => {
      active = false;
      unsubscribe();
      window.clearTimeout(tileTimeout);
      resizeObserver?.disconnect();
      if (map && maps) maps.event.clearInstanceListeners(map);
      mapRef.current = null;
      containerRef.current?.replaceChildren();
    };
  }, [lat, lng, retry, zoom]);

  if (!streetViewUrl || !propertyUrl) return null;

  return (
    <CollapseSection
      title={<span className="inline-flex items-center gap-2"><Satellite className="h-4 w-4" />{isLead ? "Google property imagery" : "Google satellite imagery"}</span>}
      className="rounded-md border p-3"
      actions={<Button asChild size="sm" variant="outline" className="no-print">
        <a href={streetViewUrl} target="_blank" rel="noreferrer"><MapPin className="h-4 w-4" />Open Street View<ExternalLink className="h-3.5 w-3.5" /></a>
      </Button>}
    >
      <p className="text-xs text-muted-foreground">{isLead
        ? "Picture-only provider view centered on this lead's saved property coordinates or measurement building center. Google's controls pan and zoom the actual satellite imagery; no roof outlines, tracing, uploaded imagery, or geometry overlays are placed on it."
        : "Picture-only provider view centered on the saved building center when available, otherwise the saved property coordinates. Google's controls pan and zoom the actual satellite imagery; no roof outlines, tracing, uploaded imagery, or geometry overlays are placed on it."}</p>

      <div className="mt-3" aria-live="polite">
        {status === "loading" && <p role="status" className="rounded-md bg-muted/50 p-2 text-xs text-muted-foreground">Loading Google satellite imagery at zoom {zoom}…</p>}
        {status === "ready" && <p className="text-xs text-muted-foreground">Google satellite · use Google's +/−, wheel, drag, and full-screen controls on the imagery.</p>}
        {status === "no_tiles" && <div role="alert" className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <p className="font-medium">No satellite tiles arrived for this view.</p>
          <p className="mt-1 text-xs text-muted-foreground">Google may not have imagery at zoom {zoom} here, or the tile request may have been interrupted. This is separate from a key/authorization rejection. Saved roof totals and geometry are unchanged.</p>
          <div className="mt-2 flex flex-wrap gap-2 no-print">
            <Button size="sm" variant="outline" onClick={() => setRetry((value) => value + 1)}><RefreshCw className="h-4 w-4" />Retry imagery</Button>
            {zoom > GOOGLE_PROPERTY_WIDE_ZOOM && <Button size="sm" variant="outline" onClick={() => setZoom(GOOGLE_PROPERTY_WIDE_ZOOM)}>Try wider view · zoom {GOOGLE_PROPERTY_WIDE_ZOOM}</Button>}
            <Button asChild size="sm" variant="outline"><a href={propertyUrl} target="_blank" rel="noreferrer">Open in Google Maps<ExternalLink className="h-3.5 w-3.5" /></a></Button>
          </div>
        </div>}
        {status === "provider_error" && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
          <p className="font-medium">Google could not provide the satellite map.</p>
          <p className="mt-1 text-xs text-muted-foreground">{error} {isLead ? "The lead record and saved property location are unchanged." : "Saved roof totals, reports, and geometry are unchanged."}</p>
          <div className="mt-2 flex flex-wrap gap-2 no-print">
            {error && canRetryProviderError(error) && <Button size="sm" variant="outline" onClick={() => setRetry((value) => value + 1)}><RefreshCw className="h-4 w-4" />Retry imagery</Button>}
            <Button asChild size="sm" variant="outline"><a href={propertyUrl} target="_blank" rel="noreferrer">Open in Google Maps<ExternalLink className="h-3.5 w-3.5" /></a></Button>
          </div>
        </div>}
      </div>

      <div ref={containerRef} data-testid="google-satellite-map" role="region" aria-label={`Interactive Google satellite imagery of ${address}`} className="mt-3 h-[320px] w-full overflow-hidden rounded-md border bg-muted sm:h-[420px]" />
      <p className="mt-2 text-xs text-muted-foreground">Google's logo, copyright, and imagery attribution remain inside the provider map. Google does not supply a capture date for this view here.{isLead ? "" : imageryDate ? ` The ${imageryDate} Solar imagery date applies only to the numerical roof scan, not necessarily to this picture.` : " The numerical roof scan has no saved imagery date."}</p>
    </CollapseSection>
  );
}

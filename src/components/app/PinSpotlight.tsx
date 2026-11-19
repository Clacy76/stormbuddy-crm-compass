import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowRight, ExternalLink, MapPin, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import type { MapPin as Pin } from "@/components/app/StormMap";
import { formatMagnitude, formatReportTime } from "@/lib/noaa";
import { useCrm } from "@/components/app/CrmContext";
import { usePerms } from "@/lib/dash-role";
import { useGeocodeLead } from "@/lib/lead-geocode";
import { AddressAutocomplete } from "@/components/app/AddressAutocomplete";

const KEY = import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY"] as string | undefined;

/** The managed browser key only answers for deployed StormBuddy hosts, not the local dev preview. */
const embeddable = () => {
  const h = window.location.hostname;
  return !/-devserver-.*\.lovableproject\.com$/.test(h) && !/^localhost$/.test(h) && !/^127\.0\.0\.1$/.test(h);
};

/** Side panel for a pin the roofer clicked: who lives there, what hail did, the street outside, and a way to correct the address the pin sits on. */
export function PinSpotlight({ pin, onClose, onMoved }: { pin: Pin; onClose: () => void; onMoved?: (lat: number, lng: number) => void }) {
  const [canEmbed, setCanEmbed] = useState(false);
  const { leads, saveRecord, adoptLead } = useCrm();
  const canEdit = usePerms()("leads", "edit") !== "none";
  const geocodeLead = useGeocodeLead();
  const [draft, setDraft] = useState(pin.address);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setCanEmbed(!!KEY && embeddable()); }, []);
  useEffect(() => { setDraft(pin.address); }, [pin.id, pin.address]);
  const pano = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${pin.lat},${pin.lng}`;
  const maps = `https://www.google.com/maps/search/?api=1&query=${pin.lat},${pin.lng}`;
  const hit = pin.hit;
  // Lead pins carry the lead's record id; knock zones and checked addresses don't.
  const leadId = pin.id.startsWith("knock-") || pin.id === "checked-address" ? null : pin.id;
  const lead = leadId ? leads.find((l) => l.id === leadId) : undefined;
  const unchanged = !draft.trim() || draft.trim() === (lead?.address ?? pin.address).trim();

  const apply = async (address: string) => {
    if (!lead) return;
    setBusy(true);
    const next = await geocodeLead({ ...lead, address });
    if (await saveRecord("leads", next.id, next)) {
      adoptLead(next);
      if (next.geocode?.status === "matched" && next.lat != null && next.lng != null) {
        toast.success(address === lead.address.trim() ? `${next.name} re-checked at the same address` : `${next.name} moved to the new address`);
        onMoved?.(next.lat, next.lng);
      } else {
        toast.error("That address couldn't be matched to a house — the lead left the map and is waiting in Leads → Map review.");
      }
    } else toast.error("The address couldn't be saved. Check your connection and try again.");
    setBusy(false);
  };

  const lookupLine = lead?.geocode
    ? lead.geocode.status === "matched"
      ? `Exact house found${lead.geocode.checkedAt ? ` on ${new Date(lead.geocode.checkedAt).toLocaleDateString()}` : ""}.`
      : (lead.geocode.reason ?? "This address still needs an address check.")
    : "This pin has no saved address lookup yet.";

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

        {leadId && (canEdit ? (
          <div className="rounded-lg border border-border bg-muted/40 p-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Change the address this pin sits on</p>
            <div className="mt-1.5 flex gap-1.5">
              <AddressAutocomplete className="h-9 min-w-0 flex-1" placeholder={pin.address || "123 Main St, Denver CO"} value={draft} onChange={setDraft} near={{ lat: pin.lat, lng: pin.lng }} onPick={(s) => setDraft(s.label)} />
              <Button size="sm" disabled={busy || unchanged} onClick={() => void apply(draft.trim())}>Save</Button>
            </div>
            <div className="mt-1.5 flex items-start justify-between gap-2">
              <p className="text-[11px] text-muted-foreground">{lookupLine} Only an exact house move puts the pin back on the map.</p>
              <Button size="sm" variant="ghost" className="h-7 shrink-0 px-2 text-[11px]" disabled={busy} onClick={() => void apply((lead?.address ?? pin.address).trim())}><RefreshCw className="h-3 w-3" />Re-check</Button>
            </div>
          </div>
        ) : <p className="text-[11px] text-muted-foreground">Your role can't change lead addresses. Ask the company owner to correct it.</p>)}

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

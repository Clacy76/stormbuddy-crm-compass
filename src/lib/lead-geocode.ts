import { useServerFn } from "@tanstack/react-start";
import { geocodeAddress } from "@/lib/geocode.functions";
import { geocodeOutcome } from "@/lib/lead-csv-import";
import type { Lead } from "@/lib/demo-data";

/**
 * Look a lead's address up the same way the rest of the CRM does, then write back
 * only what the lookup proves: an exact house gets coordinates, anything else is
 * left off the map with the reason the lookup gave. Never invents a pin.
 */
export function useGeocodeLead() {
  const geocode = useServerFn(geocodeAddress);
  return async (lead: Lead): Promise<Lead> => {
    let g: Awaited<ReturnType<typeof geocodeAddress>> = null;
    try { g = await geocode({ data: { address: lead.address } }); } catch { g = null; }
    const { lat, lng, ...outcome } = geocodeOutcome(g);
    const next: Lead = { ...lead, address: lead.address.trim(), geocode: outcome };
    if (lat != null && lng != null) { next.lat = lat; next.lng = lng; } else { delete next.lat; delete next.lng; }
    return next;
  };
}

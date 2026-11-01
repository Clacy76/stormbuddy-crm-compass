import { createServerFn } from "@tanstack/react-start";

export type GeoResult = { lat: number; lng: number; precision: "address" | "city" } | null;

const UA = "StormBuddy storm monitor (support@stormbuddy.co)";

async function census(address: string): Promise<GeoResult> {
  const url = `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${encodeURIComponent(address)}&benchmark=Public_AR_Current&format=json`;
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) return null;
  const json = (await res.json()) as { result?: { addressMatches?: { coordinates: { x: number; y: number } }[] } };
  const m = json.result?.addressMatches?.[0];
  return m ? { lat: m.coordinates.y, lng: m.coordinates.x, precision: "address" } : null;
}

async function nominatim(q: string, precision: "address" | "city"): Promise<GeoResult> {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1&countrycodes=us`;
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) return null;
  const rows = (await res.json()) as { lat: string; lon: string }[];
  return rows[0] ? { lat: Number(rows[0].lat), lng: Number(rows[0].lon), precision } : null;
}

// Public geocoding of a lead address (US Census, then OpenStreetMap; falls back to the city).
export const geocodeAddress = createServerFn({ method: "POST" })
  .inputValidator((input: { address: string }) => {
    const address = String(input?.address ?? "").trim().slice(0, 200);
    if (address.length < 3) throw new Error("Address required");
    return { address };
  })
  .handler(async ({ data }): Promise<GeoResult> => {
    try {
      const city = data.address.split(",").slice(1).join(",").trim();
      return (await census(data.address)) ?? (await nominatim(data.address, "address")) ?? (city ? await nominatim(city, "city") : null);
    } catch (e) {
      console.error("geocode failed", e);
      return null;
    }
  });

// Turns a clicked map point into a street address (OpenStreetMap reverse lookup).
export const reverseGeocode = createServerFn({ method: "POST" })
  .inputValidator((input: { lat: number; lng: number }) => {
    const lat = Number(input?.lat), lng = Number(input?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Error("Bad point");
    return { lat, lng };
  })
  .handler(async ({ data }): Promise<string | null> => {
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${data.lat}&lon=${data.lng}&format=json&zoom=18&addressdetails=1`, { headers: { "User-Agent": UA } });
      if (!res.ok) return null;
      const j = (await res.json()) as { address?: { house_number?: string; road?: string; city?: string; town?: string; village?: string; hamlet?: string; county?: string; state?: string; postcode?: string }; display_name?: string };
      const a = j.address ?? {};
      const street = [a.house_number, a.road].filter(Boolean).join(" ");
      const city = a.city ?? a.town ?? a.village ?? a.hamlet ?? a.county ?? "";
      const parts = [street, city, [a.state, a.postcode].filter(Boolean).join(" ")].filter(Boolean);
      return parts.length ? parts.join(", ") : (j.display_name ?? null);
    } catch (e) {
      console.error("reverse geocode failed", e);
      return null;
    }
  });

export interface AddressSuggestion { label: string; lat: number; lng: number }

// Address autocomplete for US addresses (Photon / OpenStreetMap).
export const suggestAddresses = createServerFn({ method: "POST" })
  .inputValidator((input: { q: string; lat?: number; lng?: number }) => {
    const q = String(input?.q ?? "").trim().slice(0, 120);
    if (q.length < 3) throw new Error("Too short");
    const lat = Number(input?.lat), lng = Number(input?.lng);
    return { q, lat: Number.isFinite(lat) ? lat : undefined, lng: Number.isFinite(lng) ? lng : undefined };
  })
  .handler(async ({ data }): Promise<AddressSuggestion[]> => {
    try {
      const bias = data.lat != null && data.lng != null ? `&lat=${data.lat}&lon=${data.lng}` : "";
      const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(data.q)}&limit=6&lang=en&bbox=-125,24,-66,50${bias}`, { headers: { "User-Agent": UA } });
      if (!res.ok) return [];
      type P = { housenumber?: string; street?: string; name?: string; city?: string; state?: string; postcode?: string; countrycode?: string };
      const j = (await res.json()) as { features?: { properties: P; geometry: { coordinates: [number, number] } }[] };
      const seen = new Set<string>();
      return (j.features ?? []).filter((f) => f.properties.countrycode === "US").map((f) => {
        const p = f.properties;
        const street = p.street ? [p.housenumber, p.street].filter(Boolean).join(" ") : p.name ?? "";
        const label = [street, p.city, [p.state, p.postcode].filter(Boolean).join(" ")].filter(Boolean).join(", ");
        return { label, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] };
      }).filter((s) => s.label && !seen.has(s.label) && seen.add(s.label));
    } catch (e) {
      console.error("suggest failed", e);
      return [];
    }
  });

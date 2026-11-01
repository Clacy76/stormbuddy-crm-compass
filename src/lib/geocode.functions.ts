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

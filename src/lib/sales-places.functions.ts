import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export interface BusinessPlace { placeId: string; name: string; address: string; city: string; state: string; zip: string; country: string; phone: string; website: string; type: string; status: string }
export interface BusinessSearchResult { configured: boolean; results: BusinessPlace[]; error?: string }

const GATEWAY_URL = "https://connector-gateway.lovable.dev/google_maps";
const FIELDS = ["id", "displayName", "formattedAddress", "addressComponents", "nationalPhoneNumber", "websiteUri", "primaryTypeDisplayName", "businessStatus"].map((f) => `places.${f}`).join(",");
type RawPlace = { id?: string; displayName?: { text?: string }; formattedAddress?: string; addressComponents?: { shortText?: string; longText?: string; types?: string[] }[]; nationalPhoneNumber?: string; websiteUri?: string; primaryTypeDisplayName?: { text?: string }; businessStatus?: string };

/**
 * One public business search per explicit click, only for members of the internal sales workspace.
 * Results are returned for review; nothing is saved, enriched or contacted here.
 */
export const searchBusinessPlaces = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ companyId: z.string().uuid(), query: z.string().trim().min(2).max(80), area: z.string().trim().min(2).max(80) }).parse(input))
  .handler(async ({ data, context }): Promise<BusinessSearchResult> => {
    // RLS returns the row only to members; the type is server-controlled, so no other company can use this lookup.
    const { data: company } = await context.supabase.from("companies").select("id, kind").eq("id", data.companyId).maybeSingle();
    if (!company || company.kind !== "internal_sales") throw new Error("Business search is only available in the Internal Sales workspace");
    const lovableKey = process.env["LOVABLE_API_KEY"], mapsKey = process.env["GOOGLE_MAPS_API_KEY"];
    if (!lovableKey || !mapsKey) return { configured: false, results: [] };
    const response = await fetch(`${GATEWAY_URL}/places/v1/places:searchText`, {
      method: "POST",
      headers: { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": mapsKey, "Content-Type": "application/json", "X-Goog-FieldMask": FIELDS },
      body: JSON.stringify({ textQuery: `${data.query} in ${data.area}`, pageSize: 20, regionCode: "US" }),
    });
    if (!response.ok) {
      const body = await response.text();
      console.error(`Business search failed [${response.status}]: ${body}`);
      const reason = response.status === 403 ? "The Google Maps connection does not allow business search (403). Check the connection's allowed services."
        : response.status === 429 ? "The daily lookup limit was reached. Try again later." : `Business search failed (${response.status}).`;
      return { configured: true, results: [], error: reason };
    }
    const json = (await response.json()) as { places?: RawPlace[] };
    const part = (p: RawPlace, type: string, long = false) => { const c = p.addressComponents?.find((x) => x.types?.includes(type)); return (long ? c?.longText : c?.shortText) ?? ""; };
    return {
      configured: true,
      results: (json.places ?? []).filter((p) => p.id && p.displayName?.text).map((p) => ({
        placeId: p.id!, name: p.displayName!.text!, address: p.formattedAddress ?? "", city: part(p, "locality", true) || part(p, "postal_town", true), state: part(p, "administrative_area_level_1"),
        zip: part(p, "postal_code"), country: part(p, "country"), phone: p.nationalPhoneNumber ?? "", website: p.websiteUri ?? "", type: p.primaryTypeDisplayName?.text ?? "", status: p.businessStatus ?? "",
      })),
    };
  });

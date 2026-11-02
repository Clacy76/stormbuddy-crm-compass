// Pure helpers for lead address parts. Kept separate so the maths is testable
// and every screen that shows a lead address reads it the same way.

export type PropertyType = "Residential" | "Commercial";

export const PROPERTY_TYPES: PropertyType[] = ["Residential", "Commercial"];

export type AddressParts = { street: string; city: string; state: string; zip: string };

export const EMPTY_PARTS: AddressParts = { street: "", city: "", state: "", zip: "" };

/** US state / territory abbreviations with the names used in the picker. */
export const US_STATES: { code: string; name: string }[] = [
  { code: "AL", name: "Alabama" }, { code: "AK", name: "Alaska" }, { code: "AZ", name: "Arizona" },
  { code: "AR", name: "Arkansas" }, { code: "CA", name: "California" }, { code: "CO", name: "Colorado" },
  { code: "CT", name: "Connecticut" }, { code: "DE", name: "Delaware" }, { code: "DC", name: "District of Columbia" },
  { code: "FL", name: "Florida" }, { code: "GA", name: "Georgia" }, { code: "HI", name: "Hawaii" },
  { code: "ID", name: "Idaho" }, { code: "IL", name: "Illinois" }, { code: "IN", name: "Indiana" },
  { code: "IA", name: "Iowa" }, { code: "KS", name: "Kansas" }, { code: "KY", name: "Kentucky" },
  { code: "LA", name: "Louisiana" }, { code: "ME", name: "Maine" }, { code: "MD", name: "Maryland" },
  { code: "MA", name: "Massachusetts" }, { code: "MI", name: "Michigan" }, { code: "MN", name: "Minnesota" },
  { code: "MS", name: "Mississippi" }, { code: "MO", name: "Missouri" }, { code: "MT", name: "Montana" },
  { code: "NE", name: "Nebraska" }, { code: "NV", name: "Nevada" }, { code: "NH", name: "New Hampshire" },
  { code: "NJ", name: "New Jersey" }, { code: "NM", name: "New Mexico" }, { code: "NY", name: "New York" },
  { code: "NC", name: "North Carolina" }, { code: "ND", name: "North Dakota" }, { code: "OH", name: "Ohio" },
  { code: "OK", name: "Oklahoma" }, { code: "OR", name: "Oregon" }, { code: "PA", name: "Pennsylvania" },
  { code: "RI", name: "Rhode Island" }, { code: "SC", name: "South Carolina" }, { code: "SD", name: "South Dakota" },
  { code: "TN", name: "Tennessee" }, { code: "TX", name: "Texas" }, { code: "UT", name: "Utah" },
  { code: "VT", name: "Vermont" }, { code: "VA", name: "Virginia" }, { code: "WA", name: "Washington" },
  { code: "WV", name: "West Virginia" }, { code: "WI", name: "Wisconsin" }, { code: "WY", name: "Wyoming" },
  { code: "PR", name: "Puerto Rico" }, { code: "GU", name: "Guam" }, { code: "VI", name: "U.S. Virgin Islands" },
];

const STATE_BY_NAME = new Map(US_STATES.map((s) => [s.name.toLowerCase(), s.code]));

/** Accepts "texas", "Texas", "tx", " Tx " and returns the two-letter code. Unknown input is upper-cased and trimmed to two letters. */
export function normalizeState(input: string): string {
  const raw = (input ?? "").trim();
  if (!raw) return "";
  const byName = STATE_BY_NAME.get(raw.toLowerCase());
  if (byName) return byName;
  const code = raw.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2);
  return US_STATES.some((s) => s.code === code) ? code : raw.toUpperCase().slice(0, 2);
}

/**
 * Builds the single address string every other screen reads (storm matching,
 * geocoding, roof measurement, proposals). Empty parts are skipped so a lead
 * typed with only a street still gets a usable address.
 */
export function composeAddress(parts: Partial<AddressParts>): string {
  const street = (parts.street ?? "").trim();
  const city = (parts.city ?? "").trim();
  const state = normalizeState(parts.state ?? "");
  const zip = (parts.zip ?? "").trim();
  const cityState = [city, state].filter(Boolean).join(" ");
  const tail = [cityState, zip].filter(Boolean).join(" ");
  return [street, tail].filter(Boolean).join(", ").replace(/\s+/g, " ").trim();
}

const WITH_ZIP = /^(.*?)[,\s]+([A-Za-z][A-Za-z .'-]*?)\s+([A-Za-z]{2})\s+(\d{5}(?:-\d{4})?)\s*$/;
const NO_ZIP = /^(.*?)[,\s]+([A-Za-z][A-Za-z .'-]*?)\s+([A-Za-z]{2})\s*$/;

/** Best-effort read of an existing address so old leads still show city / state / ZIP. */
export function splitAddress(address: string): AddressParts {
  const raw = (address ?? "").trim();
  if (!raw) return { ...EMPTY_PARTS };
  const m = raw.match(WITH_ZIP) ?? raw.match(NO_ZIP);
  if (!m) return { street: raw, city: "", state: "", zip: "" };
  return {
    street: m[1].replace(/[,;]\s*$/, "").trim(),
    city: m[2].trim(),
    state: normalizeState(m[3]),
    zip: m[4] ?? "",
  };
}

/** The parts to edit: stored parts when present, otherwise read from the address string. */
export function addressPartsOf(lead: { address: string; city?: string; state?: string; zip?: string }): AddressParts {
  if (lead.city || lead.state || lead.zip) {
    return { street: lead.address.split(",")[0]?.trim() || lead.address.trim(), city: lead.city ?? "", state: lead.state ?? "", zip: lead.zip ?? "" };
  }
  return splitAddress(lead.address);
}

export function propertyTypeLabel(type?: PropertyType | ""): string {
  return type === "Residential" || type === "Commercial" ? type : "Not set";
}

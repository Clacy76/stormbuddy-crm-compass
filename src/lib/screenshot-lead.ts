import { z } from "zod";
import type { Lead } from "./demo-data";

export const SCREENSHOT_LEAD_FIELDS = ["name", "phone", "email", "address", "notes"] as const;
export type ScreenshotLeadField = (typeof SCREENSHOT_LEAD_FIELDS)[number];

export type ScreenshotLeadDraft = Record<ScreenshotLeadField, string>;
export type AddressVerification =
  | { status: "missing" }
  | { status: "unverified" }
  | { status: "verified"; source: string; verifiedAt?: string };

export type ImportedLead = Lead & {
  phone?: string;
  email?: string;
  notes?: string;
  noteLog?: Array<{ at: string; text: string; source?: string }>;
  addressVerification?: AddressVerification;
};

export const emptyScreenshotLead = (): ScreenshotLeadDraft => ({ name: "", phone: "", email: "", address: "", notes: "" });

/** Image output is data only. Missing or non-string values stay empty; no field is guessed. */
export function normalizeExtractedLead(value: unknown): { fields: ScreenshotLeadDraft; uncertain: ScreenshotLeadField[] } {
  const input = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const fields = emptyScreenshotLead();
  for (const key of SCREENSHOT_LEAD_FIELDS) fields[key] = typeof input[key] === "string" ? input[key].trim() : "";
  const uncertain = Array.isArray(input["uncertain"])
    ? input["uncertain"].filter((key): key is ScreenshotLeadField => SCREENSHOT_LEAD_FIELDS.includes(key as ScreenshotLeadField))
    : [];
  return { fields, uncertain: [...new Set(uncertain)] };
}

export const addressVerificationSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("missing") }),
  z.object({ status: z.literal("unverified") }),
  z.object({ status: z.literal("verified"), source: z.string().trim().min(1).max(80), verifiedAt: z.string().max(60).optional() }),
]);

export const screenshotLeadInputSchema = z.object({
  companyId: z.string().uuid(),
  importKey: z.string().uuid(),
  fields: z.object({
    name: z.string().trim().min(1, "Name is required").max(160),
    phone: z.string().trim().max(60),
    email: z.string().trim().max(254).refine((value) => !value || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value), "Enter a valid email address"),
    address: z.string().trim().max(300),
    notes: z.string().trim().max(4000),
  }),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  addressVerification: addressVerificationSchema,
  resolution: z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("merge_missing"), duplicateId: z.string().min(1).max(80) }),
    z.object({ mode: z.literal("create_separate"), duplicateId: z.string().min(1).max(80) }),
  ]).nullable(),
}).superRefine((input, context) => {
  if (!input.fields.address && input.addressVerification.status !== "missing") context.addIssue({ code: "custom", message: "Missing addresses stay unverified" });
  if (input.fields.address && input.addressVerification.status === "missing") context.addIssue({ code: "custom", message: "Review the entered address" });
  if (input.addressVerification.status === "verified") {
    if (!input.fields.address) context.addIssue({ code: "custom", message: "A verified address is required" });
    if (input.lat === null || input.lng === null || (input.lat === 0 && input.lng === 0)) context.addIssue({ code: "custom", message: "Choose a mapped address suggestion" });
  }
});

export type ScreenshotLeadImportInput = z.input<typeof screenshotLeadInputSchema>;
export type DuplicateLead = { id: string; name?: string; address?: string; phone?: string; email?: string };
export type ScreenshotLeadImportResult =
  | { status: "duplicates"; duplicates: DuplicateLead[] }
  | { status: "saved"; action: "created" | "created_separate" | "merged_missing" | "existing_request"; lead: ImportedLead };

export function hasVerifiedDestination(lead: Pick<ImportedLead, "address" | "lat" | "lng" | "addressVerification">) {
  return lead.addressVerification?.status === "verified" && !!lead.address.trim() && Number.isFinite(lead.lat) && Number.isFinite(lead.lng) && (lead.lat !== 0 || lead.lng !== 0);
}

export type DailyRouteStop = {
  id: string;
  company_id: string;
  user_id: string;
  route_date: string;
  lead_rec_id: string;
  customer_name: string;
  address: string;
  lat: number;
  lng: number;
  position: number;
  fixed_time: string | null;
  is_next: boolean;
  created_at: string;
  updated_at: string;
};

export type PersonalLeadReminder = {
  id: string;
  company_id: string;
  user_id: string;
  lead_rec_id: string;
  due_date: string;
  note: string;
  status: "open" | "done";
  created_at: string;
  updated_at: string;
};

export function orderedRouteStops(stops: DailyRouteStop[]) {
  return [...stops].sort((a, b) => Number(b.is_next) - Number(a.is_next) || (a.fixed_time ?? "99:99").localeCompare(b.fixed_time ?? "99:99") || a.position - b.position);
}

/** Fixed-time stops never get displaced by a flexible stop marked next. */
export function nextRouteStop(stops: DailyRouteStop[]) {
  return stops.find((stop) => stop.is_next && !stop.fixed_time) ?? orderedRouteStops(stops)[0] ?? null;
}

export function navigationUrls(stop: Pick<DailyRouteStop, "lat" | "lng">) {
  if (!Number.isFinite(stop.lat) || !Number.isFinite(stop.lng) || (stop.lat === 0 && stop.lng === 0)) throw new Error("A verified map pin is required");
  const point = `${stop.lat},${stop.lng}`;
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(point)}`,
    waze: `https://waze.com/ul?ll=${encodeURIComponent(point)}&navigate=yes`,
  };
}

export function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

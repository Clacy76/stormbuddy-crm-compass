// WishBox rules: statuses, validation and the shared-board privacy filter.
import { z } from "zod";

export const WISH_STATUSES = ["received", "reviewing", "planned", "building", "released", "not_planned"] as const;
export type WishStatus = (typeof WISH_STATUSES)[number];
export const STATUS_LABEL: Record<WishStatus, string> = {
  received: "Received", reviewing: "Reviewing", planned: "Planned", building: "Building", released: "Released", not_planned: "Not Planned",
};
export const WISH_DISCLAIMER =
  "Submissions are requests, not promises of delivery or timelines. What gets built, and when, is at Storm Buddy's discretion. Custom requests for a single company may require a separate paid scope.";
export const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024;

export const wishSchema = z.object({
  title: z.string().trim().min(3, "Give your idea a short name").max(120),
  problem: z.string().trim().min(3, "Tell us the business problem").max(2000),
  benefit: z.string().trim().max(1000).default(""),
  shareOptIn: z.boolean().default(false),
});
export type WishInput = z.infer<typeof wishSchema>;

export function screenshotError(file: { size: number; type: string } | null): string | null {
  if (!file) return null;
  if (!file.type.startsWith("image/")) return "Screenshot must be an image";
  if (file.size > MAX_SCREENSHOT_BYTES) return "Screenshot must be 5 MB or smaller";
  return null;
}

/** Board text must be admin-written and must not contain contact details. */
export function boardTextProblem(text: string): string | null {
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(text)) return "Remove email addresses before sharing";
  if (/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/.test(text)) return "Remove phone numbers before sharing";
  if (/\d+\s+\w+\s+(st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|cir|circle|ct|court|way)\b/i.test(text)) return "Remove street addresses before sharing";
  return null;
}

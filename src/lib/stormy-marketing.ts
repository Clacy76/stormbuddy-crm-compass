import { z } from "zod";

export const MARKETING_PACKAGES = [
  { id: "starter", name: "Starter", cents: 9900, blogs: 2, includes: "Calendar, social drafts, 2 blog drafts, GBP drafts" },
  { id: "pro", name: "Pro", cents: 19900, blogs: 4, includes: "4 blog drafts, connected social publishing, SEO recommendations, review drafts, reporting" },
  { id: "growth", name: "Growth", cents: 34900, blogs: null, includes: "Localized campaigns, website recommendations, multi-channel publishing, supported attribution" },
] as const;
export const CHANNELS = ["manual", "facebook", "instagram", "linkedin", "gbp", "review_response", "seo"] as const;
export const timezoneSchema = z.string().refine((value) => { try { new Intl.DateTimeFormat("en-US", { timeZone: value }); return true; } catch { return false; } }, "Choose a valid timezone");
export const marketingDraftSchema = z.object({
  companyId: z.string().uuid(), id: z.string().uuid().optional(), revision: z.number().int().positive().optional(),
  kind: z.enum(["social_post", "blog", "service_page", "email_template"]), channel: z.enum(CHANNELS),
  title: z.string().trim().min(1).max(200), body: z.string().trim().min(1).max(20000),
  facts: z.string().max(6000), aiDisclosure: z.boolean(), plannedAt: z.string().datetime().nullable(), timezone: timezoneSchema,
});
export const marketingGenerateSchema = z.object({ companyId: z.string().uuid(), requestKey: z.string().uuid(), kind: z.enum(["social_post", "blog", "service_page", "email_template"]), channel: z.enum(CHANNELS), topic: z.string().trim().min(3).max(500), facts: z.string().max(6000) });
export const REVIEW_CHECKS = ["facts", "rights", "privacy", "platform", "disclosure"] as const;
export const REVIEW_CHECK_LABELS = { facts: "Facts and weather evidence verified", rights: "Original content and approved asset rights", privacy: "Privacy, consent and no fabricated reviews", platform: "Platform rules and no misleading claims", disclosure: "AI disclosure reviewed where required" } as const;
export function contentWarnings(body: string, facts: string): string[] {
  const issues: string[] = [];
  if (/guaranteed.{0,20}(rank|traffic|lead)|number one on google|fake testimonial|act now.{0,30}storm/i.test(body)) issues.push("Remove misleading guarantees, fabricated testimonials or storm urgency.");
  if (/hail|tornado|storm hit|wind damage/i.test(body) && facts.trim().length < 20) issues.push("Weather claims require verified report evidence and factual review.");
  const sentences = body.toLowerCase().split(/[.!?\n]+/).map((x) => x.trim()).filter((x) => x.length > 40);
  if (new Set(sentences).size < sentences.length) issues.push("Repeated passages need revision; avoid duplicate scaled content.");
  return issues;
}
export function liveMarketingAccess(e: { status: string; environment: string; verified_event_id: string | null; paid_through: string | null } | null, now: number): boolean {
  return !!e && e.status === "active" && e.environment === "live" && !!e.verified_event_id && !!e.paid_through && Date.parse(e.paid_through) > now;
}
export function seoReview(input: { title: string; description: string; headings: string; company: string; areas: string; services: string }) {
  const findings = [];
  if (!input.title.trim()) findings.push("Add a descriptive page title.");
  else if (input.title.length > 60) findings.push("Shorten the title so its main subject appears early.");
  if (!input.description.trim()) findings.push("Add an accurate page description.");
  else if (input.description.length > 160) findings.push("Keep the description concise; search engines may truncate it.");
  if (!input.headings.trim()) findings.push("Add a clear primary heading describing the actual service.");
  const areas = input.areas.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
  const services = input.services.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
  return { findings, suggestedTitle: `${services[0] ?? "Roofing"}${areas[0] ? ` in ${areas[0]}` : ""} | ${input.company}`,
    keywords: services.flatMap((service) => areas.map((area) => `${service} ${area}`)).slice(0, 30),
    basis: "Review of supplied metadata only; not a crawl, search-volume estimate or ranking promise." };
}
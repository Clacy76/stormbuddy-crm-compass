// Internal Sales CRM: business/company prospects stored as ordinary lead records in the one
// server-designated internal sales workspace. Pure helpers only (no network, storage or geocoding).
import type { Lead, LeadStatus } from "./demo-data";
import { normalizeState } from "./lead-address";
import { normalizeZip, type PreviewRow, type RowState } from "./lead-csv-import";

export const INTERNAL_SALES_KIND = "internal_sales";
export type CompanyKind = "contractor" | typeof INTERNAL_SALES_KIND;
export const isInternalSales = (kind: string | null | undefined): boolean => kind === INTERNAL_SALES_KIND;

/** The workspace is reachable only through a real membership row; the name or title of a company never grants it. */
export function internalSalesWorkspace<T extends { companyId: string; kind?: string }>(memberships: readonly T[]): T | null {
  return memberships.find((m) => isInternalSales(m.kind)) ?? null;
}

export const SALES_STAGES = ["New", "Contacted", "Follow-up", "Demo", "Trial", "Won", "Lost"] as const;
export type SalesStage = (typeof SALES_STAGES)[number];
/** Stored CRM status stays one of the existing lead statuses so shared counts and reports keep working. */
const STAGE_STATUS: Record<SalesStage, LeadStatus> = { New: "New", Contacted: "Contacted", "Follow-up": "Contacted", Demo: "Inspection", Trial: "Proposal", Won: "Won", Lost: "Lost" };
const STATUS_STAGE: Record<LeadStatus, SalesStage> = { New: "New", Contacted: "Contacted", Inspection: "Demo", Proposal: "Trial", Won: "Won", Lost: "Lost" };
export const statusForSalesStage = (stage: SalesStage): LeadStatus => STAGE_STATUS[stage];
export function salesStageOf(p: Pick<Prospect, "status" | "salesStage">): SalesStage {
  return p.salesStage && (SALES_STAGES as readonly string[]).includes(p.salesStage) ? p.salesStage : STATUS_STAGE[p.status] ?? "New";
}
export const SALES_STAGE_TONE: Record<SalesStage, "info" | "secondary" | "warning" | "default" | "success" | "danger"> = { New: "info", Contacted: "secondary", "Follow-up": "warning", Demo: "default", Trial: "default", Won: "success", Lost: "danger" };

export const PROSPECT_CATEGORIES = ["Roofing contractor", "Commercial roofing", "Supplier / distributor", "Association / vendor", "Trade contractor", "Other"] as const;
export type ProspectCategory = (typeof PROSPECT_CATEGORIES)[number];
export const PROSPECT_SOURCES = ["Apollo", "Referral", "Public search"] as const;
export const EMAIL_STATUSES = ["ok", "bounced", "opted_out"] as const;
export type EmailStatus = (typeof EMAIL_STATUSES)[number];
export const EMAIL_STATUS_LABEL: Record<EmailStatus, string> = { ok: "OK to email", bounced: "Bounced", opted_out: "Opted out" };
export const EMAIL_OUTCOMES = ["Sent", "Replied", "No response", "Bounced", "Opted out"] as const;
export type EmailOutcome = (typeof EMAIL_OUTCOMES)[number];

export type NoteEntry = { at: string; text: string };
export type Prospect = Lead & { notes?: string; noteLog?: NoteEntry[] };
export const canEmailProspect = (p: Pick<Prospect, "email" | "emailStatus">): boolean => !!p.email && p.emailStatus !== "bounced" && p.emailStatus !== "opted_out";

/** Location is whatever was entered; nothing is looked up, so a prospect never gets coordinates or a guessed address. */
export function prospectLocation(p: { street?: string; city?: string; state?: string; zip?: string; country?: string }): string {
  const tail = [p.state, p.zip].filter(Boolean).join(" ");
  return [p.street, p.city, tail, p.country && !/^(us|usa|united states)$/i.test(p.country) ? p.country : ""].map((v) => (v ?? "").trim()).filter(Boolean).join(", ");
}

export interface ProspectInput {
  company: string; contactName?: string; contactTitle?: string; email?: string; phone?: string; website?: string;
  street?: string; city?: string; state?: string; zip?: string; country?: string;
  category?: string; source?: string; stage?: SalesStage; campaign?: string; externalId?: string; placeId?: string;
}
const clean = (v: string | undefined) => (v ?? "").trim();
export const normalizeWebsite = (raw: string | undefined): string => clean(raw).replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/+$/, "").toLowerCase();
export function prospectCategory(raw: string | undefined): ProspectCategory | null {
  const n = clean(raw).toLowerCase();
  if (!n) return null;
  const exact = PROSPECT_CATEGORIES.find((c) => c.toLowerCase() === n);
  if (exact) return exact;
  if (/commercial/.test(n) && /roof/.test(n)) return "Commercial roofing";
  if (/roof/.test(n)) return "Roofing contractor";
  if (/suppl|distribut|wholesale|building material/.test(n)) return "Supplier / distributor";
  if (/associat|vendor|software|insurance/.test(n)) return "Association / vendor";
  if (/contract|construct|hvac|plumb|electric|siding|gutter|solar|restoration/.test(n)) return "Trade contractor";
  return null;
}

/** Fields that only matter for roofing leads (coordinates, map lookup, property type, monitoring) are never set here. */
export function prospectRecord(input: ProspectInput, ctx: { id: string; rep: string; today: string }): Prospect {
  const state = normalizeState(clean(input.state)) || clean(input.state);
  const zip = normalizeZip(clean(input.zip));
  const website = normalizeWebsite(input.website);
  const stage = input.stage ?? "New";
  const category = prospectCategory(input.category);
  const opt = (k: string, v: string) => (v ? { [k]: v } : {});
  return {
    id: ctx.id, name: clean(input.company),
    address: prospectLocation({ street: clean(input.street), city: clean(input.city), state, zip, country: clean(input.country) }),
    ...opt("city", clean(input.city)), ...opt("state", state), ...opt("zip", zip), ...opt("country", clean(input.country)),
    source: clean(input.source) || "Referral", status: statusForSalesStage(stage), salesStage: stage, value: 0, rep: ctx.rep, created: ctx.today,
    ...opt("contactName", clean(input.contactName)), ...opt("contactTitle", clean(input.contactTitle)), ...opt("email", clean(input.email)), ...opt("phone", clean(input.phone)),
    ...opt("website", website), ...(category ? { companyCategory: category } : {}), ...opt("campaign", clean(input.campaign)), ...opt("externalId", clean(input.externalId)), ...opt("placeId", clean(input.placeId)),
  } as Prospect;
}

export interface ProspectFilter { q?: string; area?: string; category?: string; stage?: string; email?: string; campaign?: string }
/** Simple area / name / category search over saved prospects only; it never calls a lookup service. */
export function filterProspects<T extends Prospect>(rows: readonly T[], f: ProspectFilter): T[] {
  const q = clean(f.q).toLowerCase(), area = clean(f.area).toLowerCase(), campaign = clean(f.campaign).toLowerCase();
  return rows.filter((r) => {
    if (q && !`${r.name} ${r.contactName ?? ""} ${r.email ?? ""} ${r.website ?? ""} ${r.rep}`.toLowerCase().includes(q)) return false;
    if (area && !`${r.city ?? ""} ${r.state ?? ""} ${r.zip ?? ""} ${r.address}`.toLowerCase().includes(area)) return false;
    if (f.category && f.category !== "all" && (r.companyCategory ?? "Not set") !== f.category) return false;
    if (f.stage && f.stage !== "all" && salesStageOf(r) !== f.stage) return false;
    if (f.email && f.email !== "all" && (r.emailStatus ?? "ok") !== f.email) return false;
    if (campaign && !(r.campaign ?? "").toLowerCase().includes(campaign)) return false;
    return true;
  });
}

/** A recorded outcome is a note the rep writes after the fact; it never sends anything. Bounce and opt-out also block the email link. */
export function recordEmailOutcome(p: Prospect, outcome: EmailOutcome, detail: string, at: string): Prospect {
  const prior = p.noteLog ?? (p.notes ? [{ at: "", text: p.notes }] : []);
  const text = `Email outcome: ${outcome}${p.campaign ? ` · campaign “${p.campaign}”` : ""}${detail.trim() ? ` — ${detail.trim()}` : ""}`;
  const emailStatus: EmailStatus | undefined = outcome === "Bounced" ? "bounced" : outcome === "Opted out" ? "opted_out" : p.emailStatus;
  const next: Prospect = { ...p, noteLog: [...prior, { at, text }], ...(emailStatus ? { emailStatus } : {}) };
  if (outcome === "Sent" && salesStageOf(p) === "New") { next.salesStage = "Contacted"; next.status = statusForSalesStage("Contacted"); }
  return next;
}

// ---------- Apollo / business list import (reuses the lead importer's parser, file merge and preview shell) ----------
export type ProspectField = "externalId" | "company" | "website" | "contactName" | "firstName" | "lastName" | "title" | "email" | "phone" | "street" | "city" | "state" | "zip" | "country" | "category" | "stage" | "campaign";
export const PROSPECT_FIELDS: { key: ProspectField; label: string }[] = [
  { key: "externalId", label: "Apollo / source ID" }, { key: "company", label: "Company name" }, { key: "website", label: "Website / domain" },
  { key: "contactName", label: "Contact name" }, { key: "firstName", label: "First name" }, { key: "lastName", label: "Last name" }, { key: "title", label: "Title" },
  { key: "email", label: "Business email" }, { key: "phone", label: "Business phone" }, { key: "street", label: "Street (optional)" }, { key: "city", label: "City" },
  { key: "state", label: "State" }, { key: "zip", label: "ZIP / postal" }, { key: "country", label: "Country" }, { key: "category", label: "Category / industry" },
  { key: "stage", label: "Stage" }, { key: "campaign", label: "Campaign tag" },
];
/** Aliases in priority order; Apollo's account and contact exports are both covered. */
const PROSPECT_ALIASES: Record<ProspectField, string[]> = {
  externalId: ["apollocontactid", "contactid", "apolloaccountid", "accountid", "apolloid", "id", "recordid"],
  company: ["company", "companyname", "companynameforemails", "account", "accountname", "organization", "organizationname", "business", "businessname"],
  website: ["website", "companywebsite", "websiteurl", "domain", "companydomain", "url"],
  contactName: ["contactname", "fullname", "name", "contact"],
  firstName: ["firstname", "first"],
  lastName: ["lastname", "last"],
  title: ["title", "jobtitle", "position"],
  email: ["email", "workemail", "businessemail", "emailaddress", "contactemail"],
  phone: ["companyphone", "corporatephone", "phone", "businessphone", "workdirectphone", "phonenumber", "firstphone", "mobilephone"],
  street: ["companyaddress", "companystreet", "street", "streetaddress", "address", "address1"],
  city: ["companycity", "city", "town"],
  state: ["companystate", "state", "st", "province", "region"],
  zip: ["companypostalcode", "companyzip", "zip", "zipcode", "postalcode", "postal"],
  country: ["companycountry", "country"],
  category: ["category", "companycategory", "industry", "type"],
  stage: ["stage", "status", "leadstatus"],
  campaign: ["campaign", "campaigntag", "sequence", "list", "lists"],
};
const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, "");
export type ProspectMapping = Record<ProspectField, number>;
export function guessProspectMapping(header: string[]): ProspectMapping {
  const m = Object.fromEntries(PROSPECT_FIELDS.map((f) => [f.key, -1])) as ProspectMapping;
  const keys = header.map(norm);
  const used = new Set<number>();
  for (const f of PROSPECT_FIELDS) {
    for (const alias of PROSPECT_ALIASES[f.key]) {
      const idx = keys.findIndex((k, i) => k === alias && !used.has(i));
      if (idx >= 0) { m[f.key] = idx; used.add(idx); break; }
    }
  }
  return m;
}
export function findProspectHeaderRow(grid: string[][]): number {
  for (let i = 0; i < Math.min(grid.length, 20); i++) {
    const m = guessProspectMapping(grid[i]!);
    if (m.company >= 0 && Object.values(m).filter((v) => v >= 0).length >= 2) return i;
  }
  return 0;
}
const STAGE_ALIASES: Record<string, SalesStage> = { new: "New", open: "New", contacted: "Contacted", followup: "Follow-up", demo: "Demo", demoscheduled: "Demo", trial: "Trial", won: "Won", customer: "Won", closedwon: "Won", lost: "Lost", closedlost: "Lost" };
const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "x";
const prospectKey = (p: { name: string; email?: string; contactName?: string; website?: string; city?: string }) =>
  [norm(p.name), norm(p.email || p.contactName || ""), norm(p.email ? "" : normalizeWebsite(p.website) || p.city || "")].join("|");

/** Preview for a business list. Company name is the only required cell: no street address, no lookup, no guessed contact. */
export function buildProspectPreview(grid: string[][], mapping: ProspectMapping, opts: { source: string; existing: Prospect[]; rep: string; batch: string; today: string; headerLine?: number; lines?: number[]; labels?: string[]; campaign?: string }): PreviewRow[] {
  const headerLine = opts.headerLine ?? 1;
  const byId = new Set(opts.existing.map((l) => l.id));
  const byExt = new Set(opts.existing.filter((l) => l.externalId).map((l) => `${(l.importSource ?? l.source).toLowerCase()}|${l.externalId!.toLowerCase()}`));
  const byKey = new Set(opts.existing.map(prospectKey));
  const seen = new Set<string>(), seenKey = new Set<string>();
  const cell = (r: string[], f: ProspectField) => (mapping[f] >= 0 ? (r[mapping[f]] ?? "").trim() : "");
  return grid.slice(1).map((r, i) => {
    const line = opts.lines?.[i] ?? headerLine + 1 + i;
    const label = opts.labels?.[i];
    const notes: string[] = [];
    const out = (state: RowState, reasons: string[], lead?: Lead): PreviewRow => ({ line, state, reasons, notes, ...(label ? { label } : {}), ...(lead ? { lead } : {}) });
    const company = cell(r, "company");
    if (!company) return out("invalid", ["Company name is empty"]);
    const externalId = cell(r, "externalId");
    const contactName = cell(r, "contactName") || [cell(r, "firstName"), cell(r, "lastName")].filter(Boolean).join(" ");
    const email = cell(r, "email");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) notes.push(`Email “${email}” doesn't look valid — kept as written, check before emailing`);
    const rawStage = cell(r, "stage"), rawCategory = cell(r, "category");
    const stage = rawStage ? STAGE_ALIASES[norm(rawStage)] : "New";
    if (!stage) notes.push(`Stage “${rawStage}” isn't a sales stage — saved as New`);
    if (rawCategory && !prospectCategory(rawCategory)) notes.push(`Category “${rawCategory}” not recognised — left unset`);
    if (!contactName && !email && !cell(r, "phone")) notes.push("No contact name, email or phone in this row");
    const id = externalId ? `PRO-${slug(opts.source)}-${slug(externalId)}` : `PRO-${slug(opts.source)}-${slug(company).slice(0, 24)}-${slug(email || contactName || cell(r, "city") || "co").slice(0, 24)}`;
    const lead = prospectRecord({
      company, contactName, contactTitle: cell(r, "title"), email, phone: cell(r, "phone"), website: cell(r, "website"),
      street: cell(r, "street"), city: cell(r, "city"), state: cell(r, "state"), zip: cell(r, "zip"), country: cell(r, "country"),
      category: rawCategory, source: opts.source, stage: stage ?? "New", campaign: cell(r, "campaign") || opts.campaign || "", externalId,
    }, { id, rep: opts.rep, today: opts.today });
    lead.importSource = opts.source; lead.importBatch = opts.batch;
    const extKey = externalId ? `${opts.source.toLowerCase()}|${externalId.toLowerCase()}` : "";
    const key = prospectKey(lead);
    if ((extKey && seen.has(extKey)) || seenKey.has(key)) return out("duplicate", ["Repeated earlier in this import"]);
    if (extKey) seen.add(extKey);
    seenKey.add(key);
    if ((extKey && byExt.has(extKey)) || byId.has(id)) return out("duplicate", [`Already saved (${opts.source} ID ${externalId || "match"}) — existing prospect left unchanged`]);
    if (byKey.has(key)) return out("duplicate", ["Same company and contact already saved — existing prospect left unchanged"]);
    return out("ready", [], lead);
  });
}

/** Menu entries that make sense for a business-to-business sales workspace; roofing production tools stay out of its menu. */
export const INTERNAL_SALES_PAGES: readonly string[] = ["/dashboard/leads", "/dashboard/calendar", "/dashboard/team", "/dashboard/chat", "/dashboard/email", "/dashboard/marketing", "/dashboard/support", "/dashboard/guides", "/dashboard/members", "/dashboard/login-access", "/dashboard/admin", "/dashboard/audit"];

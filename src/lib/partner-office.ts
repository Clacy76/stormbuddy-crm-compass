/**
 * Supplement Partner Office — DEMO PREVIEW model.
 * Everything here is fictional and held in memory: no database, server function, email or AI call.
 * These rules describe the intended role boundary; they are NOT security. A live version needs a
 * database-enforced, per-job sharing contract before any real contractor job can be opened.
 */
import type { MacyReport } from "@/lib/macy.functions";
import type { ItemDecision } from "@/lib/macy-rules";
import type { HealthReport } from "@/lib/inspections";
import type { Segment } from "@/lib/roof-math";
import { applyPayment, newInvoice } from "@/lib/accounting-ledger";
import { fillTemplate } from "@/lib/documents";
import type { Invoice } from "@/lib/finance-data";

export const PARTNER_VIEWS = ["home", "profile", "contractors", "queue", "writers", "documents", "invoices", "referrals"] as const;
export type PartnerView = (typeof PARTNER_VIEWS)[number];

/** Order states reused from Storm Buddy Writer Market, plus "needs_info" for work sent back to the contractor. */
export type WorkStatus = "requested" | "accepted" | "needs_info" | "delivered" | "declined" | "cancelled";
export const STATUS_LABEL: Record<WorkStatus, string> = { requested: "New request", accepted: "In progress", needs_info: "Waiting on documents", delivered: "Delivered", declined: "Declined", cancelled: "Cancelled" };
export type WorkType = "Supplement" | "Residential estimate" | "Commercial takeoff";
export type ContractorState = "pending" | "active" | "deactivated";
export type Consent = "requested" | "granted" | "withdrawn";

export interface Contractor { id: string; company: string; contact: string; email: string; state: ContractorState; since: string }
export interface Writer { id: string; name: string; focus: string }
export interface AuditEvent { at: number; who: string; event: string }
export interface Note { at: number; who: string; text: string }
export interface Evidence {
  segments?: Segment[]; wastePct?: number; measuredOn?: string;
  health?: HealthReport;
  photos: { name: string; shows: string }[];
  carrier?: { name: string; lines: { item: string; qty: number; unit: string; unitPrice: number }[] };
  analysis?: Pick<MacyReport, "items" | "missingEvidence">;
}
/** Example company details shown on the profile, invoices and correspondence. */
export interface OfficeProfile { name: string; logo: string; business: string; specialties: string; area: string; contact: string; turnaround: string; pricing: string }

export const TERMS = { receipt: { label: "Due on receipt", days: 0 }, net15: { label: "Net 15", days: 15 }, net30: { label: "Net 30", days: 30 } } as const;
export type TermId = keyof typeof TERMS;
export interface ServiceLine { description: string; qty: number; unitCents: number }
/** The office's own bill to a contractor for its service. Never a claim, adjuster or referral amount. */
export interface ServiceInvoice { number: string; date: string; due: string; terms: TermId; lines: ServiceLine[]; paidOn: string | null }

/** Written permission the contractor records before the office may even draft to an insurer. */
export interface InsurerPermission { document: string; signedOn: string; professional: string; license: string }
export const LETTER_KINDS = { request: "Request missing documents", delivery: "Delivery of completed work", general: "General update", insurer: "Insurer transmittal" } as const;
export type LetterKind = keyof typeof LETTER_KINDS;
export interface Recipient { company: string; contact: string; email: string }
export interface Letter { id: string; at: number; kind: LetterKind; to: Recipient; subject: string; body: string }

export interface Work {
  id: string; contractorId: string; type: WorkType; status: WorkStatus; consent: Consent;
  customer: string; address: string; scope: string; turnaround: string; dueAt: number;
  writerId: string | null; quoteCents: number | null; quote: "none" | "awaiting" | "approved" | "changes";
  review: "none" | "awaiting" | "approved" | "revision"; revisions: number; missing: string[];
  documents: { name: string; from: string; kind: string }[];
  evidence: Evidence; decisions: Record<string, ItemDecision>; notes: Note[]; audit: AuditEvent[];
  invoice: ServiceInvoice | null; insurer: InsurerPermission | null; letters: Letter[];
}
export interface Referral { id: string; company: string; status: "Link shared" | "Signed up" | "Active subscription" | "Subscription ended"; collectedCents: number }
export interface OfficeState { contractors: Contractor[]; writers: Writer[]; work: Work[]; referrals: Referral[] }

export type Persona = { kind: "manager" } | { kind: "writer"; id: string } | { kind: "contractor"; id: string };

/** Views each demo persona has. Contractors and writers never see the office's contractor list, staff or earnings. */
export function viewsFor(p: Persona): PartnerView[] {
  return p.kind === "manager" ? [...PARTNER_VIEWS] : ["queue", "documents"];
}

/** Rows a persona may know exist. Writers only see assigned work; a contractor only sees its own. */
export function visibleWork(s: OfficeState, p: Persona): Work[] {
  if (p.kind === "manager") return s.work;
  if (p.kind === "contractor") return s.work.filter((w) => w.contractorId === p.id);
  return s.work.filter((w) => w.writerId === p.id && canOpen(s, p, w));
}

/** Job details open only for the owning contractor, or for the office while that contractor is active AND shared this exact job. */
export function canOpen(s: OfficeState, p: Persona, w: Work): boolean {
  if (p.kind === "contractor") return w.contractorId === p.id;
  const active = s.contractors.find((c) => c.id === w.contractorId)?.state === "active";
  if (!active || w.consent !== "granted") return false;
  return p.kind === "manager" || w.writerId === p.id;
}

/** Shared-only rows for contractor and document drill-downs in this demo. */
export function sharedWork(s: OfficeState, p: Persona, contractorId?: string): Work[] {
  return visibleWork(s, p).filter((w) => canOpen(s, p, w) && (!contractorId || w.contractorId === contractorId));
}

export type OfficeAction =
  | { type: "consent"; id: string; value: "granted" | "withdrawn" }
  | { type: "accept" | "decline" | "deliver" | "approveQuote" | "changeQuote" | "approveDelivery" | "revise" | "filesReceived"; id: string }
  | { type: "assign"; id: string; writerId: string }
  | { type: "quote"; id: string; cents: number }
  | { type: "needInfo"; id: string; item: string }
  | { type: "note"; id: string; text: string }
  | { type: "decide"; id: string; index: number; value: ItemDecision }
  | { type: "saveInvoice"; id: string; lines: ServiceLine[]; terms: TermId; today: string }
  | { type: "markPaid"; id: string; on: string | null }
  | { type: "insurerPermission"; id: string; value: InsurerPermission | null }
  | { type: "letter"; id: string; kind: LetterKind; insurer?: Recipient; subject: string; body: string }
  | { type: "invite"; company: string; contact: string; email: string }
  | { type: "contractorState"; id: string; value: "active" | "deactivated" };

export type Result = { state: OfficeState; error?: string };

const actor = (s: OfficeState, p: Persona) => p.kind === "manager" ? "Office manager" : p.kind === "writer" ? s.writers.find((w) => w.id === p.id)?.name ?? "Writer" : s.contractors.find((c) => c.id === p.id)?.company ?? "Contractor";
const CONTRACTOR_ONLY = ["consent", "approveQuote", "changeQuote", "approveDelivery", "revise", "decide", "insurerPermission"];
const MANAGER_ONLY = ["accept", "decline", "assign", "quote", "invite", "contractorState", "saveInvoice", "markPaid", "letter"];

const EMAIL = /^\S+@\S+\.\S+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const dollars = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

/** Whole cents. Quantity is read to two decimals so the math never drifts. */
export const lineCents = (l: ServiceLine) => Math.round((Math.round(l.qty * 100) * l.unitCents) / 100);
export const linesTotal = (lines: ServiceLine[]) => lines.reduce((t, l) => t + lineCents(l), 0);
export const invoiceNumber = (w: Work) => `DEMO-INV-${w.id.replace(/^PO-/, "")}`;

export function dueDate(date: string, terms: TermId): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + TERMS[terms].days);
  return d.toISOString().slice(0, 10);
}

/** Why these lines can't be billed. The total must equal the quote this contractor approved. */
export function invoiceProblem(w: Work, lines: ServiceLine[]): string | null {
  if (w.quote !== "approved" || !w.quoteCents) return "The contractor must approve the service quote first.";
  if (!lines.length) return "Add at least one line.";
  for (const l of lines) {
    if (!l.description.trim()) return "Describe every line.";
    if (!Number.isFinite(l.qty) || Math.round(l.qty * 100) <= 0) return "Each quantity must be over zero.";
    if (!Number.isSafeInteger(l.unitCents) || l.unitCents <= 0) return "Each unit price must be over $0.";
  }
  const total = linesTotal(lines);
  return total === w.quoteCents ? null : `Lines add up to ${dollars(total)}. They must equal the approved quote of ${dollars(w.quoteCents)}.`;
}

/** The saved draft as a standard StormBuddy invoice, or null when the approved quote has changed since. */
export function serviceInvoiceLedger(w: Work, client: string): Invoice | null {
  const i = w.invoice;
  if (!i || invoiceProblem(w, i.lines)) return null;
  const made = newInvoice({ id: i.number, client, date: i.date, due: i.due, amount: linesTotal(i.lines) / 100, jobId: w.id }, []);
  if (!made.ok) return null;
  if (!i.paidOn) return made.value;
  const paid = applyPayment(made.value, { id: `${i.number}-demo`, date: i.paidOn, amount: made.value.billed, note: "Simulated in demo, no money moved" });
  return paid.ok ? paid.value : null;
}

const LETTER_TEXT: Record<LetterKind, { subject: string; body: string }> = {
  request: { subject: "Documents needed for {{job}}", body: "Hello {{contact}},\n\nTo continue the {{service}} for {{customer}} at {{address}}, we still need:\n\n{{items}}\n\nPlease add them to the shared job when you can.\n\nThank you,\n{{company}}" },
  delivery: { subject: "{{service}} for {{job}} is ready to review", body: "Hello {{contact}},\n\nThe {{service}} for {{customer}} at {{address}} is ready for your review. Please check the quantities, prices and supporting evidence, then approve it or ask for a revision.\n\nYou decide what is used or submitted. No result is promised.\n\nThank you,\n{{company}}" },
  general: { subject: "Update on {{job}}", body: "Hello {{contact}},\n\nHere is an update on the {{service}} for {{customer}} at {{address}}:\n\n[Write your update here]\n\nThank you,\n{{company}}" },
  insurer: { subject: "Document transmittal for {{address}}", body: "Hello,\n\nWith the policyholder's written authorization ({{document}}, signed {{signed}}), the documents listed below are provided for the property at {{address}}:\n\n[List the documents here]\n\nLicensed professional responsible: {{professional}}, {{license}}. Please direct any claim discussion to that person. This letter does not submit, negotiate or settle a claim.\n\n{{company}}" },
};
/** Editable starting text for one shared job. */
export function letterDraft(kind: LetterKind, w: Work, c: Contractor, office: string) {
  const fields = { job: w.id, service: w.type.toLowerCase(), customer: w.customer, address: w.address, contact: c.contact, company: office, items: w.missing.length ? w.missing.map((m) => `- ${m}`).join("\n") : "- [List what is missing]", document: w.insurer?.document ?? "", signed: w.insurer?.signedOn ?? "", professional: w.insurer?.professional ?? "", license: w.insurer?.license ?? "" };
  const subject = fillTemplate(LETTER_TEXT[kind].subject, fields);
  return { subject: subject.charAt(0).toUpperCase() + subject.slice(1), body: fillTemplate(LETTER_TEXT[kind].body, fields) };
}

/** Applies one simulated action in memory, or refuses it with a plain reason. */
export function applyAction(s: OfficeState, p: Persona, a: OfficeAction, now: number): Result {
  const no = (error: string): Result => ({ state: s, error });
  if (CONTRACTOR_ONLY.includes(a.type) && p.kind !== "contractor") return no("Only the contractor can do this.");
  if (MANAGER_ONLY.includes(a.type) && p.kind !== "manager") return no("Only the office manager can do this.");

  if (a.type === "invite") {
    const company = a.company.trim(), contact = a.contact.trim(), email = a.email.trim();
    if (!company || !contact || !EMAIL.test(email)) return no("Add the company, its authorized contact and a business email.");
    if (s.contractors.some((c) => c.company.toLowerCase() === company.toLowerCase())) return no("That company is already on your list.");
    return { state: { ...s, contractors: [...s.contractors, { id: `c-${now}`, company, contact, email, state: "pending", since: "Invitation previewed, not sent" }] } };
  }
  if (a.type === "contractorState") {
    return { state: { ...s, contractors: s.contractors.map((c) => c.id === a.id ? { ...c, state: a.value, since: a.value === "active" ? "Joined (simulated)" : "Deactivated (simulated)" } : c) } };
  }

  const w = s.work.find((x) => x.id === a.id);
  if (!w || !canOpen(s, p, w)) return no("This job isn't shared with you.");
  const save = (patch: Partial<Work>, event: string): Result => ({ state: { ...s, work: s.work.map((x) => x.id === w.id ? { ...x, ...patch, audit: [...x.audit, { at: now, who: actor(s, p), event }] } : x) } });

  if (a.type === "consent") return save({ consent: a.value }, a.value === "granted" ? "Shared this job with the office" : "Stopped sharing this job");
  if (a.type === "note") return a.text.trim() ? save({ notes: [...w.notes, { at: now, who: actor(s, p), text: a.text.trim() }] }, "Added a note") : no("Write the note first.");
  if (a.type === "insurerPermission") {
    if (!a.value) return save({ insurer: null }, "Withdrew insurer contact permission");
    const v = { document: a.value.document.trim(), signedOn: a.value.signedOn, professional: a.value.professional.trim(), license: a.value.license.trim() };
    if (!v.document || !DATE.test(v.signedOn) || !v.professional || !v.license) return no("Add the signed authorization, its date, the licensed professional and the license.");
    if (Date.parse(`${v.signedOn}T00:00:00Z`) > now) return no("The signed date can't be in the future.");
    return save({ insurer: v }, `Recorded insurer contact permission: ${v.document}`);
  }
  if (w.status === "declined" || w.status === "cancelled") return no("This request is closed.");

  switch (a.type) {
    case "accept": return w.status === "requested" ? save({ status: "accepted" }, "Accepted the request") : no("Only a new request can be accepted.");
    case "decline": return w.status === "requested" ? save({ status: "declined" }, "Declined the request") : no("Only a new request can be declined.");
    case "assign": {
      const writer = s.writers.find((x) => x.id === a.writerId);
      return writer ? save({ writerId: writer.id }, `Assigned to ${writer.name}`) : no("Pick one of your writers.");
    }
    case "quote": return Number.isSafeInteger(a.cents) && a.cents > 0 ? save({ quoteCents: a.cents, quote: "awaiting" }, "Quote prepared for contractor approval") : no("Enter a quote above $0.");
    case "approveQuote": return w.quote === "awaiting" ? save({ quote: "approved" }, "Approved the quote") : no("There is no quote waiting for approval.");
    case "changeQuote": return w.quote === "awaiting" ? save({ quote: "changes" }, "Asked for a different quote") : no("There is no quote waiting for approval.");
    case "saveInvoice": {
      if (w.invoice?.paidOn) return no("Undo the simulated payment before changing this invoice.");
      const problem = invoiceProblem(w, a.lines);
      if (problem) return no(problem);
      const invoice: ServiceInvoice = { number: invoiceNumber(w), date: a.today, due: dueDate(a.today, a.terms), terms: a.terms, lines: a.lines.map((l) => ({ ...l, description: l.description.trim() })), paidOn: null };
      return save({ invoice }, `${w.invoice ? "Updated" : "Drafted"} service invoice ${invoice.number} for ${dollars(linesTotal(invoice.lines))}`);
    }
    case "markPaid": {
      if (!w.invoice || invoiceProblem(w, w.invoice.lines)) return no("Save an invoice that matches the approved quote first.");
      return save({ invoice: { ...w.invoice, paidOn: a.on } }, a.on ? `Simulated: ${w.invoice.number} marked paid, no money moved` : `Simulated: ${w.invoice.number} marked unpaid`);
    }
    case "letter": {
      const c = s.contractors.find((x) => x.id === w.contractorId);
      if (!c) return no("This job isn't shared with you.");
      if (a.kind === "insurer" && !w.insurer) return no("The contractor must record the signed authorization and licensed professional first.");
      // Contractor letters always go to the job's own contractor, whatever the screen passed in.
      const to: Recipient = a.kind === "insurer" ? { company: a.insurer?.company.trim() ?? "", contact: a.insurer?.contact.trim() ?? "", email: a.insurer?.email.trim() ?? "" } : { company: c.company, contact: c.contact, email: c.email };
      if (!to.company || !EMAIL.test(to.email)) return no("Add the insurer's name and a contact email.");
      if (!a.subject.trim() || !a.body.trim()) return no("Add a subject and a message.");
      return save({ letters: [...w.letters, { id: `${w.id}-L${w.letters.length + 1}`, at: now, kind: a.kind, to, subject: a.subject.trim(), body: a.body.trim() }] }, `Saved draft to ${to.company}, not sent: ${a.subject.trim()}`);
    }
    case "needInfo": {
      if (w.status !== "accepted") return no("Accept the request before sending it back.");
      return a.item.trim() ? save({ status: "needs_info", missing: [...w.missing, a.item.trim()] }, `Sent back for: ${a.item.trim()}`) : no("Say what is missing.");
    }
    case "filesReceived": return w.status === "needs_info" ? save({ status: "accepted", missing: [] }, "Marked missing items as received") : no("Nothing is missing.");
    case "deliver":
      if (w.status !== "accepted") return no("Work must be in progress first.");
      if (w.quote !== "approved") return no("The contractor must approve the quote before delivery.");
      if (!w.writerId) return no("Assign a writer first.");
      return save({ status: "delivered", review: "awaiting" }, w.revisions ? `Delivered revision ${w.revisions} for review` : "Delivered for contractor review");
    case "approveDelivery": return w.review === "awaiting" ? save({ review: "approved" }, "Approved the delivered work") : no("Nothing is waiting for review.");
    case "revise": return w.review === "awaiting" ? save({ status: "accepted", review: "revision", revisions: w.revisions + 1 }, "Requested a revision") : no("Nothing is waiting for review.");
    case "decide": {
      const item = w.evidence.analysis?.items[a.index];
      return item ? save({ decisions: { ...w.decisions, [String(a.index)]: a.value } }, `${a.value === "approved" ? "Approved" : "Rejected"}: ${item.description}`) : no("That line isn't on this job.");
    }
  }
}

/** Office overview numbers. */
export function officeCounts(s: OfficeState, now: number) {
  const open = (w: Work) => w.status === "requested" || w.status === "accepted" || w.status === "needs_info";
  return {
    requests: s.work.filter((w) => w.status === "requested").length,
    waiting: s.work.filter((w) => w.status === "needs_info").length,
    due: s.work.filter((w) => open(w) && w.status !== "requested" && w.dueAt - now <= 48 * 3600_000).length,
    delivered: s.work.filter((w) => w.status === "delivered").length,
  };
}

export const REFERRAL_RATES = { referral: 20, distribution: 25 } as const;
/** Illustration only: share of subscription money actually collected from active referrals. Never claim proceeds or job fees. */
export function illustrativeShareCents(referrals: Referral[], tier: keyof typeof REFERRAL_RATES): number {
  const collected = referrals.filter((r) => r.status === "Active subscription").reduce((t, r) => t + r.collectedCents, 0);
  return Math.round((collected * REFERRAL_RATES[tier]) / 100);
}

/** The demo opens only on this computer and on Lovable preview addresses, never on the published site. */
export function isPartnerPreviewHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === "localhost" || h === "127.0.0.1") return true;
  if (/\.(lovableproject|lovableproject-dev)\.com$/.test(h)) return true;
  const suffix = /\.(lovable\.app|gpt-eng\.com|gptengineer\.run)$/;
  if (!suffix.test(h)) return false;
  const labels = h.replace(suffix, "").split(".");
  const first = labels[0] ?? "";
  if (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(first) || /^project--[0-9a-f-]{36}-dev$/.test(first)) return true;
  return labels.length === 2 && /^live--[0-9a-f-]{36}(?:-thr[_-][a-z0-9]+)?$/.test(first);
}

const H = 3600_000;

/** Fictional starting records. Addresses use invented streets and example.com contacts. */
export function demoOffice(now: number): OfficeState {
  const base = { quoteCents: null, quote: "none" as const, review: "none" as const, revisions: 0, missing: [], decisions: {}, notes: [], documents: [], invoice: null, insurer: null, letters: [] };
  const houseHealth: HealthReport = { id: "demo-phr-1", leadId: "demo-1", customer: "Demo Homeowner A", address: "100 Sample Ridge Ln, Exampleton", date: "2026-12-18", inspector: "Demo Inspector", condition: "Poor", damage: ["Hail bruising, rear slope", "Creased shingles, west slope", "Dented box vents"], notes: "Fictional inspection written for this demo.", measurements: "See measurement report", recommended: "Full roof replacement scope for contractor review", photos: [] };
  return {
    contractors: [
      { id: "lone-pine", company: "Lone Pine Roofing (Demo)", contact: "Sample Owner", email: "owner@lonepine.example.com", state: "active", since: "Joined 6 weeks ago" },
      { id: "bluebird", company: "Bluebird Exteriors (Demo)", contact: "Sample Manager", email: "office@bluebird.example.com", state: "active", since: "Joined 2 weeks ago" },
      { id: "granite", company: "Granite Peak Roofing (Demo)", contact: "Sample Admin", email: "admin@granitepeak.example.com", state: "pending", since: "Invited 2 days ago" },
      { id: "old-mill", company: "Old Mill Contracting (Demo)", contact: "Sample Partner", email: "team@oldmill.example.com", state: "deactivated", since: "Access ended last month" },
    ],
    writers: [
      { id: "w1", name: "Writer A (Demo)", focus: "Residential supplements" },
      { id: "w2", name: "Writer B (Demo)", focus: "Residential estimates" },
      { id: "w3", name: "Writer C (Demo)", focus: "Commercial takeoffs" },
    ],
    work: [
      { ...base, id: "PO-1001", contractorId: "lone-pine", type: "Supplement", status: "accepted", consent: "granted", customer: "Demo Homeowner A", address: "100 Sample Ridge Ln, Exampleton", scope: "Review the carrier estimate against the roof report and photos. Identify line items the contractor may want to request.", turnaround: "48 hours", dueAt: now + 20 * H, writerId: "w1", quoteCents: 15000, quote: "approved",
        documents: [{ name: "carrier-estimate-demo.pdf", from: "Contractor", kind: "Carrier estimate" }, { name: "roof-report-demo.pdf", from: "BuddyScope", kind: "Measurements" }, { name: "property-health-demo.pdf", from: "Contractor", kind: "Property Health Report" }],
        evidence: {
          segments: [{ pitchDegrees: 26.57, areaM2: 92 }, { pitchDegrees: 26.57, areaM2: 88 }, { pitchDegrees: 33.69, areaM2: 41 }, { pitchDegrees: 33.69, areaM2: 38 }], wastePct: 12, measuredOn: "Dec 17, 2026",
          health: houseHealth,
          photos: [{ name: "Rear slope test square", shows: "Marked impacts, 10 ft square" }, { name: "West slope close-up", shows: "Creased tabs" }, { name: "Eave edge", shows: "No drip edge visible" }],
          carrier: { name: "Sample Mutual (fictional)", lines: [{ item: "Remove laminated shingles", qty: 27.88, unit: "SQ", unitPrice: 62 }, { item: "Install laminated shingles", qty: 31, unit: "SQ", unitPrice: 245 }, { item: "Synthetic underlayment", qty: 27.88, unit: "SQ", unitPrice: 34 }] },
          analysis: { missingEvidence: ["Photo showing valley lining condition"], items: [
            { description: "Drip edge", category: "Roofing", quantity: 210, unit: "LF", formula: "eaves + rakes", note: null, reason: "Not found in the carrier estimate; the eave photo shows none installed.", codeReference: "IRC R905.2.8.5", evidence: "supported", evidenceNeeded: "", unitPrice: 3.1, priceSource: "roofer_price_sheet", priceNote: "Demo price" },
            { description: "Starter course", category: "Roofing", quantity: 128, unit: "LF", formula: "eaves", note: null, reason: "Not listed separately. Confirm it isn't already in the shingle waste.", codeReference: null, evidence: "partial", evidenceNeeded: "Carrier note confirming waste contents", unitPrice: 2.25, priceSource: "roofer_price_sheet", priceNote: "Demo price" },
            { description: "Valley metal", category: "Flashing", quantity: null, unit: "LF", formula: null, note: null, reason: "Roof has valleys, but no photo shows their condition.", codeReference: null, evidence: "missing", evidenceNeeded: "Valley photo and measured length", unitPrice: null, priceSource: "none", priceNote: "Needs a price" },
          ] },
        },
        notes: [{ at: now - 5 * H, who: "Lone Pine Roofing (Demo)", text: "Eave photo added to the shared file." }],
        audit: [{ at: now - 30 * H, who: "Lone Pine Roofing (Demo)", event: "Shared this job with the office" }, { at: now - 28 * H, who: "Office manager", event: "Accepted the request" }, { at: now - 27 * H, who: "Lone Pine Roofing (Demo)", event: "Approved the quote" }, { at: now - 26 * H, who: "Office manager", event: "Assigned to Writer A (Demo)" }] },
      { ...base, id: "PO-1002", contractorId: "bluebird", type: "Residential estimate", status: "needs_info", consent: "granted", customer: "Demo Homeowner B", address: "22 Placeholder Ct, Exampleton", scope: "Build a retail reroof estimate from the roof report.", turnaround: "3 days", dueAt: now + 40 * H, writerId: "w2", quoteCents: 17500, quote: "approved", missing: ["Shingle color and product choice"],
        documents: [{ name: "roof-report-demo-b.pdf", from: "BuddyScope", kind: "Measurements" }],
        evidence: { segments: [{ pitchDegrees: 18.43, areaM2: 104 }, { pitchDegrees: 18.43, areaM2: 101 }], wastePct: 10, measuredOn: "Dec 19, 2026", photos: [{ name: "Front elevation", shows: "Single layer, two slopes" }] },
        audit: [{ at: now - 20 * H, who: "Bluebird Exteriors (Demo)", event: "Shared this job with the office" }, { at: now - 6 * H, who: "Writer B (Demo)", event: "Sent back for: Shingle color and product choice" }] },
      { ...base, id: "PO-1003", contractorId: "lone-pine", type: "Commercial takeoff", status: "requested", consent: "granted", customer: "Demo Warehouse", address: "7 Fictional Industrial Way, Exampleton", scope: "Low-slope section takeoff with parapet and drain counts.", turnaround: "5 days", dueAt: now + 118 * H, writerId: null,
        documents: [{ name: "roof-plan-demo.pdf", from: "Contractor", kind: "Plan" }],
        evidence: { segments: [{ pitchDegrees: 1.19, areaM2: 1450 }], wastePct: 8, measuredOn: "Dec 21, 2026", photos: [{ name: "Roof overview", shows: "Four drains, parapet on three sides" }] },
        audit: [{ at: now - 2 * H, who: "Lone Pine Roofing (Demo)", event: "Shared this job with the office" }] },
      { ...base, id: "PO-1004", contractorId: "bluebird", type: "Supplement", status: "requested", consent: "requested", customer: "Demo Homeowner C", address: "9 Private Demo Dr, Exampleton", scope: "Not shared yet.", turnaround: "48 hours", dueAt: now + 46 * H, writerId: null, evidence: { photos: [] },
        audit: [{ at: now - 1 * H, who: "Bluebird Exteriors (Demo)", event: "Request started; job not shared yet" }] },
      { ...base, id: "PO-1005", contractorId: "lone-pine", type: "Residential estimate", status: "delivered", consent: "granted", customer: "Demo Homeowner D", address: "58 Mockup Ave, Exampleton", scope: "Repair estimate for one slope.", turnaround: "24 hours", dueAt: now - 12 * H, writerId: "w2", quoteCents: 9500, quote: "approved", review: "awaiting",
        documents: [{ name: "repair-estimate-demo.pdf", from: "Writer B (Demo)", kind: "Delivered estimate" }],
        evidence: { segments: [{ pitchDegrees: 22.62, areaM2: 38 }], wastePct: 10, measuredOn: "Dec 20, 2026", photos: [{ name: "Garage slope", shows: "Wind-lifted tabs" }] },
        audit: [{ at: now - 60 * H, who: "Lone Pine Roofing (Demo)", event: "Shared this job with the office" }, { at: now - 14 * H, who: "Writer B (Demo)", event: "Delivered for contractor review" }] },
    ],
    referrals: [
      { id: "r1", company: "Lone Pine Roofing (Demo)", status: "Active subscription", collectedCents: 20000 },
      { id: "r2", company: "Bluebird Exteriors (Demo)", status: "Active subscription", collectedCents: 20000 },
      { id: "r3", company: "Granite Peak Roofing (Demo)", status: "Link shared", collectedCents: 0 },
      { id: "r4", company: "Old Mill Contracting (Demo)", status: "Subscription ended", collectedCents: 0 },
    ],
  };
}

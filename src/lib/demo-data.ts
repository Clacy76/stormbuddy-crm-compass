// ALL DATA IN THIS FILE IS FICTIONAL DEMO DATA. Nothing here is imported from StormBuddy or any real customer.

import type { PropertyType } from "./lead-address";

export type LeadStatus = "New" | "Contacted" | "Inspection" | "Proposal" | "Won" | "Lost";
export interface Lead {
  id: string;
  name: string;
  /** Full address as one string: "123 Main St, Dallas TX 75201". Everything that geocodes or matches by address reads this. */
  address: string;
  city?: string;
  state?: string;
  zip?: string;
  propertyType?: PropertyType;
  source: string;
  status: LeadStatus;
  value: number;
  rep: string;
  created: string;
  lat?: number;
  lng?: number;
  /** Map marker type chosen by the roofer; falls back to a type based on status. */
  marker?: MarkerType;
  /** CSV import provenance: the source list's own ID, scoped by importSource within this company. */
  externalId?: string;
  importSource?: string;
  importBatch?: string;
  /** Buyer contact and unit from imported lists (agent columns are never used here). */
  phone?: string;
  email?: string;
  unit?: string;
  closeDate?: string;
  importRaw?: { type: string; status: string; value: string };
  /** Address lookup result for map pins; needs_review leads never get a guessed pin. */
  geocode?: { status: "matched" | "needs_review"; reason?: string; precision?: string; checkedAt: string };
  /** Internal Sales workspace only: business prospect fields. Roofing leads never set these. */
  salesStage?: "New" | "Contacted" | "Follow-up" | "Demo" | "Trial" | "Won" | "Lost";
  contactName?: string;
  contactTitle?: string;
  website?: string;
  country?: string;
  companyCategory?: string;
  campaign?: string;
  emailStatus?: "ok" | "bounced" | "opted_out";
  /** Place identifier from an explicit public business search the user ran and saved. */
  placeId?: string;
}
export type MarkerType = "Hot" | "Warm" | "Cold" | "In progress" | "Done";

export const leads: Lead[] = [
  { id: "L-1042", name: "Maria Delgado", address: "418 Cedar Ridge Dr, Plano TX", source: "Door knock", status: "Inspection", value: 18400, rep: "J. Ortiz", created: "2026-10-14", lat: 33.0405, lng: -96.7312 },
  { id: "L-1041", name: "Ben Whitaker", address: "77 Larkspur Ln, Frisco TX", source: "Storm map", status: "Proposal", value: 24650, rep: "A. Chen", created: "2026-10-13", lat: 33.1507, lng: -96.8236 },
  { id: "L-1040", name: "Kessler Family Dental", address: "1200 Commerce St, Allen TX", source: "Referral", status: "New", value: 61200, rep: "D. Price", created: "2026-10-13", lat: 33.1032, lng: -96.6706 },
  { id: "L-1039", name: "Tomás Rivera", address: "9 Harbor View Ct, McKinney TX", source: "Website", status: "Contacted", value: 12900, rep: "J. Ortiz", created: "2026-10-12", lat: 33.1972, lng: -96.6398 },
  { id: "L-1038", name: "Grace Okafor", address: "305 Pine Hollow Rd, Wylie TX", source: "Door knock", status: "Won", value: 21300, rep: "A. Chen", created: "2026-10-10", lat: 33.0151, lng: -96.5389 },
  { id: "L-1037", name: "Lone Star Storage", address: "4410 Industrial Blvd, Garland TX", source: "Storm map", status: "Proposal", value: 88750, rep: "D. Price", created: "2026-10-09", lat: 32.9126, lng: -96.6389 },
  { id: "L-1036", name: "Hannah Brooks", address: "62 Willow Bend, Plano TX", source: "Website", status: "Lost", value: 9800, rep: "S. Patel", created: "2026-10-08", lat: 33.0198, lng: -96.6989 },
  { id: "L-1035", name: "Raj Malhotra", address: "811 Bluebonnet Way, Allen TX", source: "Referral", status: "Inspection", value: 16750, rep: "S. Patel", created: "2026-10-07", lat: 33.1176, lng: -96.645 },
  { id: "L-1034", name: "Summit Church", address: "2500 Main St, Frisco TX", source: "Referral", status: "Contacted", value: 47200, rep: "D. Price", created: "2026-10-06", lat: 33.139, lng: -96.81 },
  { id: "L-1033", name: "Kyle Henderson", address: "14 Oak Trail, Prosper TX", source: "Door knock", status: "Won", value: 19950, rep: "J. Ortiz", created: "2026-10-04", lat: 33.2362, lng: -96.8011 },
];

export const jobStages = ["Sold", "Materials", "Scheduled", "In Progress", "Inspection", "Invoiced"] as const;
export interface Job { id: string; customer: string; address: string; type: string; stage: number; crew: string; value: number; start: string; }
export const jobs: Job[] = [
  { id: "J-2207", customer: "Grace Okafor", address: "305 Pine Hollow Rd, Wylie", type: "Full re-roof · 32 sq", stage: 3, crew: "Crew Bravo", value: 21300, start: "Oct 20" },
  { id: "J-2206", customer: "Kyle Henderson", address: "14 Oak Trail, Prosper", type: "Re-roof + gutters", stage: 1, crew: "Crew Alpha", value: 19950, start: "Oct 23" },
  { id: "J-2205", customer: "Westfield Plaza", address: "880 Market Pl, Plano", type: "TPO commercial · 140 sq", stage: 2, crew: "Sub: Apex Commercial", value: 112400, start: "Oct 27" },
  { id: "J-2204", customer: "Luis Moreno", address: "51 Sunset Ave, Allen", type: "Siding repair", stage: 4, crew: "Crew Charlie", value: 7600, start: "Oct 12" },
  { id: "J-2203", customer: "Priya Nair", address: "220 Elm Creek, Frisco", type: "Full re-roof · 28 sq", stage: 5, crew: "Crew Alpha", value: 18200, start: "Oct 02" },
  { id: "J-2202", customer: "Oakmont HOA", address: "Building C, McKinney", type: "Hail claim · 6 buildings", stage: 0, crew: "Unassigned", value: 204000, start: "TBD" },
];

export const revenueSeries = [
  { m: "May", revenue: 182, booked: 210 },
  { m: "Jun", revenue: 240, booked: 268 },
  { m: "Jul", revenue: 221, booked: 245 },
  { m: "Aug", revenue: 305, booked: 330 },
  { m: "Sep", revenue: 352, booked: 401 },
  { m: "Oct", revenue: 398, booked: 462 },
];
export const pipelineSeries = [
  { stage: "New", count: 42 },
  { stage: "Contacted", count: 31 },
  { stage: "Inspection", count: 22 },
  { stage: "Proposal", count: 14 },
  { stage: "Won", count: 9 },
];

export interface StormEvent { id: string; time: string; type: "Hail" | "Wind" | "Tornado warning"; severity: "Severe" | "Moderate" | "Watch"; area: string; size: string; homes: number; x: number; y: number; }
export const stormEvents: StormEvent[] = [
  { id: "S-1", time: "Oct 17 · 4:12 PM", type: "Hail", severity: "Severe", area: "North Plano / Frisco", size: '1.75" hail', homes: 4820, x: 38, y: 30 },
  { id: "S-2", time: "Oct 17 · 5:40 PM", type: "Wind", severity: "Moderate", area: "Allen / Fairview", size: "62 mph gusts", homes: 2210, x: 62, y: 44 },
  { id: "S-3", time: "Oct 16 · 9:05 PM", type: "Hail", severity: "Moderate", area: "McKinney East", size: '1.25" hail', homes: 1560, x: 70, y: 22 },
  { id: "S-4", time: "Oct 15 · 2:30 PM", type: "Tornado warning", severity: "Watch", area: "Wylie / Sachse", size: "Rotation reported", homes: 640, x: 52, y: 68 },
];

export type Supplier = "SRS Distribution" | "ABC Supply" | "QXO";
export interface Product { sku: string; name: string; brand: string; unit: string; price: number; category: string; }
export const products: Product[] = [
  { sku: "SH-TLHDZ-CH", name: "Timberline HDZ Shingles · Charcoal", brand: "GAF", unit: "bundle", price: 42.5, category: "Shingles" },
  { sku: "SH-DUR-OC", name: "Duration Shingles · Onyx Black", brand: "Owens Corning", unit: "bundle", price: 41.25, category: "Shingles" },
  { sku: "UL-FELT-SYN", name: "Synthetic Underlayment 10 sq", brand: "GAF", unit: "roll", price: 118, category: "Underlayment" },
  { sku: "IW-WEATHER", name: "Ice & Water Shield 2 sq", brand: "Grace", unit: "roll", price: 96, category: "Underlayment" },
  { sku: "DE-DRIP-WH", name: "Drip Edge 10' · White", brand: "Amerimax", unit: "piece", price: 8.4, category: "Metals" },
  { sku: "VT-RIDGE", name: "Cobra Ridge Vent 4'", brand: "GAF", unit: "piece", price: 14.9, category: "Ventilation" },
  { sku: "NL-COIL-125", name: 'Coil Roofing Nails 1.25"', brand: "Grip-Rite", unit: "box", price: 54, category: "Fasteners" },
  { sku: "TPO-60-WH", name: "TPO Membrane 60 mil · 10x100", brand: "Carlisle", unit: "roll", price: 1240, category: "Commercial" },
];

export const vendors = [
  { name: "SkyView Drone Inspections", cat: "Drone & Measurements", rating: 4.9, jobs: 312, price: "From $79 / property", tag: "Fast turnaround" },
  { name: "ClaimRight Supplements", cat: "Insurance Supplements", rating: 4.8, jobs: 940, price: "$150 per order", tag: "StormBuddy service" },
  { name: "HaulAway Dumpsters", cat: "Dumpsters & Disposal", rating: 4.6, jobs: 488, price: "From $385 / drop", tag: "Same-week" },
  { name: "Apex Commercial Crews", cat: "Subcontract Labor", rating: 4.7, jobs: 156, price: "Quote per sq", tag: "Commercial TPO" },
  { name: "BrightSign Yard Signs", cat: "Marketing & Print", rating: 4.5, jobs: 1203, price: "From $4.20 / sign", tag: "Brand kits" },
  { name: "Gutter Pros DFW", cat: "Gutters", rating: 4.8, jobs: 274, price: "Quote per LF", tag: "Seamless" },
];

export type Priority = "Urgent" | "High" | "Normal" | "Low";
export type TicketStatus = "Open" | "Pending" | "Resolved";
export interface Message { from: "customer" | "agent" | "assistant" | "note"; author: string; text: string; time: string; }
export interface Ticket { id: string; subject: string; customer: string; company: string; channel: "Email" | "Chat" | "Phone" | "In-app"; priority: Priority; status: TicketStatus; assignee: string; category: string; updated: string; messages: Message[]; }

export const agents = ["Unassigned", "Nina (Support Lead)", "Marcus (Billing)", "Elena (Integrations)", "Theo (Onboarding)"];

export const initialTickets: Ticket[] = [
  { id: "T-5821", subject: "ABC Supply order not showing in job", customer: "Derek Walsh", company: "Walsh Roofing Co.", channel: "In-app", priority: "Urgent", status: "Open", assignee: "Elena (Integrations)", category: "Material Ordering", updated: "6m ago",
    messages: [
      { from: "customer", author: "Derek Walsh", text: "Placed a material order for the Henderson job this morning but it isn't linked on the job page. Crew is scheduled tomorrow at 7am.", time: "9:02 AM" },
      { from: "note", author: "Elena", text: "Checking supplier account mapping for this branch.", time: "9:10 AM" },
    ] },
  { id: "T-5820", subject: "How do I add 2 more seats?", customer: "Alicia Gomez", company: "Lone Peak Exteriors", channel: "Email", priority: "Normal", status: "Open", assignee: "Unassigned", category: "Billing & Seats", updated: "24m ago",
    messages: [{ from: "customer", author: "Alicia Gomez", text: "We're hiring two canvassers next week. What's the cost to add seats and is it prorated?", time: "8:40 AM" }] },
  { id: "T-5819", subject: "Customer can't open e-sign link", customer: "Sam Patel", company: "Patel Home Pros", channel: "Chat", priority: "High", status: "Pending", assignee: "Nina (Support Lead)", category: "Proposals & E-sign", updated: "1h ago",
    messages: [
      { from: "customer", author: "Sam Patel", text: "Homeowner says the signature link says expired.", time: "7:55 AM" },
      { from: "agent", author: "Nina", text: "Thanks Sam — links expire after the window set on the proposal. You can resend from Proposals › ⋯ › Resend. Can you try that and let me know?", time: "8:03 AM" },
    ] },
  { id: "T-5818", subject: "Storm map shows no events for my county", customer: "Jordan Lee", company: "Skyline Roofing", channel: "Phone", priority: "Normal", status: "Open", assignee: "Theo (Onboarding)", category: "Storm Center", updated: "2h ago",
    messages: [{ from: "customer", author: "Jordan Lee", text: "We service Tulsa county but the storm center looks empty for last week.", time: "7:12 AM" }] },
  { id: "T-5817", subject: "Supplement order status", customer: "Rita Chambers", company: "Chambers & Sons", channel: "Email", priority: "Low", status: "Resolved", assignee: "Marcus (Billing)", category: "Supplements", updated: "Yesterday",
    messages: [
      { from: "customer", author: "Rita Chambers", text: "Submitted a supplement Monday. Any update?", time: "Mon" },
      { from: "agent", author: "Marcus", text: "It's with the supplement team and in review. You'll see updates on the job's Supplements tab.", time: "Tue" },
    ] },
  { id: "T-5816", subject: "White-label logo upload failing", customer: "Grant Ellis", company: "Midwest Distributors", channel: "In-app", priority: "High", status: "Open", assignee: "Unassigned", category: "White-label", updated: "Yesterday",
    messages: [{ from: "customer", author: "Grant Ellis", text: "SVG logo won't upload in brand settings, just spins.", time: "Sat" }] },
];

export const kb = [
  { q: "How are additional seats priced?", a: "StormBuddy CIP Core is $249/month with one user included, or $225/month when billed yearly. Extra team seats are $75 each for users 2–9, $70 each for users 10–19, and $60 each for users 20 and up. Current pricing is always listed at stormbuddy.co/pricing.", cat: "Billing & Seats" },
  { q: "Which suppliers can I order from?", a: "StormBuddy is designed to support supplier ordering with SRS Distribution, ABC Supply and QXO. Availability depends on your supplier accounts, branch and integration permissions.", cat: "Material Ordering" },
  { q: "Where does storm data come from?", a: "Storm Center uses NOAA and National Weather Service data, including MRMS radar hail estimates, storm reports and live alerts.", cat: "Storm Center" },
  { q: "How much does a supplement cost?", a: "Supplements are $125 each when done by Macy, our AI supplement writer, or $150 each when done by a human supplement writer. They are charged separately from your subscription. Insurer approval and payment are never guaranteed.", cat: "Supplements" },
  { q: "How do I resend an e-sign proposal?", a: "Open the proposal, choose ⋯ › Resend. You can adjust the expiry window before resending.", cat: "Proposals & E-sign" },
  { q: "What are assistant agents?", a: "Stormy AI assistants are $75/month each and help with follow-ups, scheduling and paperwork. Jackie, the phone receptionist, is $100/month.", cat: "Billing & Seats" },
  { q: "Can distributors white-label StormBuddy?", a: "Yes — the white-label distributor program lets distributors offer the platform under their own brand to their contractor network.", cat: "White-label" },
];

export const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n % 1 ? 2 : 0 });

/**
 * Partner sandbox AI Phone Center — SIMULATED calls only. No phone call is ever placed.
 * Inbound Receptionist (company-chosen name) and Jackie Outbound (fixed name) are demoed separately.
 * Outbound scenarios run the real eligibility rules from outbound.ts against fictional consent records.
 */
import { recipientReasons, campaignBlocks, REASON_LABEL, type Consent, type Reason } from "@/lib/outbound";
import { OUTBOUND_AGENT_NAME } from "@/lib/phone-agents";

export const SANDBOX_DAILY_SIM_LIMIT = 40;
export type DemoProduct = "inbound" | "outbound";
export type DemoOutcome = "lead_created" | "lead_matched" | "appointment_requested" | "opted_out" | "blocked_ineligible" | "no_answer" | "called_simulated";
export interface Line { who: "agent" | "caller"; text: string }
export interface Scenario {
  id: string; product: DemoProduct; title: string; summary: string;
  caller: { name: string; phone: string; address: string; state: string };
  hail?: { date: string; inches: number; source: string };
  consent?: "valid" | "missing" | "revoked" | "harborshield_only";
  existingLead?: boolean; appointment?: string; optOut?: boolean; noAnswer?: boolean;
  script: (agent: string, business: string) => Line[];
}

const DISCLOSURE = "This call is transcribed so our team can follow up.";
const AI_NOTICE = "I'm Jackie, an AI assistant calling for";

export const SCENARIOS: Scenario[] = [
  { id: "in-new-hail", product: "inbound", title: "New homeowner — hail damage", summary: "First-time caller reports hail damage; receptionist captures details and creates a lead.",
    caller: { name: "Dana Whitfield", phone: "+12145550142", address: "4810 Cedar Springs Rd, Dallas, TX 75219", state: "TX" }, hail: { date: "2026-11-03", inches: 1.75, source: "Sample NOAA MRMS (demo)" },
    script: (a, b) => [
      { who: "agent", text: `Thanks for calling ${b}. This is ${a}, the virtual assistant. ${DISCLOSURE} Can I get your name, please?` },
      { who: "caller", text: "Hi, this is Dana Whitfield. We had golf-ball hail Monday night." },
      { who: "agent", text: "I'm sorry to hear that, Dana. What's the property address?" },
      { who: "caller", text: "4810 Cedar Springs Road, Dallas, 75219." },
      { who: "agent", text: "Got it. Is this number the best one to call you back on?" },
      { who: "caller", text: "Yes, this cell is fine." },
      { who: "agent", text: "Thanks. I have Dana Whitfield at 4810 Cedar Springs Road, hail damage from Monday. Someone from our team will call you to schedule an inspection. Anything else?" },
      { who: "caller", text: "No, that's it. Thank you!" } ] },
  { id: "in-existing", product: "inbound", title: "Existing lead calls back", summary: "Caller already in the CRM; receptionist matches the lead instead of creating a duplicate.",
    caller: { name: "Marcus Bell", phone: "+12145550177", address: "915 Elm Ridge Dr, Plano, TX 75023", state: "TX" }, existingLead: true,
    script: (a, b) => [
      { who: "agent", text: `Thanks for calling ${b}. This is ${a}, the virtual assistant. ${DISCLOSURE} Can I get your name, please?` },
      { who: "caller", text: "Marcus Bell. Your rep came by last week at 915 Elm Ridge." },
      { who: "agent", text: "Thanks, Marcus — I found your file at 915 Elm Ridge Drive. What can I help with today?" },
      { who: "caller", text: "Just wanted to know when the estimate is coming." },
      { who: "agent", text: "I've noted that on your file and asked your rep to call you back today." } ] },
  { id: "in-booking", product: "inbound", title: "Inspection booking request", summary: "Caller asks for an inspection time; receptionist logs an appointment REQUEST (team confirms).",
    caller: { name: "Priya Raman", phone: "+19725550133", address: "2207 Bluebonnet Ln, Frisco, TX 75034", state: "TX" }, appointment: "Thursday 10:00 AM",
    script: (a, b) => [
      { who: "agent", text: `Thanks for calling ${b}. This is ${a}, the virtual assistant. ${DISCLOSURE} Can I get your name, please?` },
      { who: "caller", text: "Priya Raman. I'd like a roof inspection." },
      { who: "agent", text: "Happy to help, Priya. What's the property address?" },
      { who: "caller", text: "2207 Bluebonnet Lane in Frisco." },
      { who: "agent", text: "What day and time works best for you?" },
      { who: "caller", text: "Thursday around 10 in the morning." },
      { who: "agent", text: "I've requested Thursday at 10 AM. The team will confirm the time with you — it isn't booked until they do." } ] },
  { id: "in-optout", product: "inbound", title: "Caller says \u201cstop calling me\u201d", summary: "Caller asks not to be contacted; number is added to the do-not-call list.",
    caller: { name: "Unknown caller", phone: "+14695550188", address: "", state: "TX" }, optOut: true,
    script: (a, b) => [
      { who: "agent", text: `Thanks for calling ${b}. This is ${a}, the virtual assistant. ${DISCLOSURE} Can I get your name, please?` },
      { who: "caller", text: "I got a call from you guys. Please stop calling me and take me off your list." },
      { who: "agent", text: "Understood. I've added this number to our do-not-call list. You won't hear from us again. Have a good day." } ] },

  { id: "out-approved", product: "outbound", title: "Approved campaign — consented homeowner", summary: "Valid AI-call consent, inside calling hours, approved campaign: Jackie would call.",
    caller: { name: "Ellen Ortiz", phone: "+12145550111", address: "3300 Turtle Creek Blvd, Dallas, TX 75219", state: "TX" }, hail: { date: "2026-11-03", inches: 2.0, source: "Sample NOAA MRMS (demo)" }, consent: "valid", appointment: "Saturday 9:00 AM",
    script: (_a, b) => [
      { who: "agent", text: `Hi, may I speak with Ellen? ${AI_NOTICE} ${b}. You signed up for storm alerts. Radar shows 2-inch hail near your home on November 3rd. Would you like a free... sorry — a no-obligation inspection? You can say "stop" anytime.` },
      { who: "caller", text: "Yes, actually. Saturday morning works." },
      { who: "agent", text: "I've requested Saturday at 9 AM. The team will confirm. Thanks, Ellen!" } ] },
  { id: "out-noconsent", product: "outbound", title: "Invalid consent — HarborShield enrollment only", summary: "Homeowner is enrolled in monitoring but never signed AI-call consent. Call blocked.",
    caller: { name: "Ray Coleman", phone: "+12145550122", address: "77 Lakewood Blvd, Dallas, TX 75214", state: "TX" }, consent: "harborshield_only", script: () => [] },
  { id: "out-revoked", product: "outbound", title: "Opted out earlier (suppressed)", summary: "Consent was revoked and the number is on do-not-call. Call blocked.",
    caller: { name: "Gina Park", phone: "+12145550133", address: "510 Swiss Ave, Dallas, TX 75204", state: "TX" }, consent: "revoked", optOut: true, script: () => [] },
  { id: "out-noanswer", product: "outbound", title: "No answer", summary: "Eligible homeowner doesn't pick up. Logged as no answer, no retry today.",
    caller: { name: "Tom Nguyen", phone: "+12145550144", address: "1201 Main St, Dallas, TX 75202", state: "TX" }, consent: "valid", noAnswer: true, script: () => [] },
  { id: "out-optout", product: "outbound", title: "Homeowner opts out during the call", summary: "Homeowner says stop; Jackie ends the call and suppresses the number.",
    caller: { name: "Lisa Grant", phone: "+12145550155", address: "4400 Lemmon Ave, Dallas, TX 75219", state: "TX" }, consent: "valid", optOut: true,
    script: (_a, b) => [
      { who: "agent", text: `Hi, may I speak with Lisa? ${AI_NOTICE} ${b} about recent hail near your home. You can say "stop" anytime.` },
      { who: "caller", text: "Stop. Don't call me again." },
      { who: "agent", text: "Understood. You're removed and won't be called again. Goodbye." } ] },
];

function demoConsent(s: Scenario): Consent | null {
  if (!s.consent || s.consent === "missing" || s.consent === "harborshield_only") return null;
  return { phone: s.caller.phone, channel: "ai_voice_call", consent_text: "Demo: I agree to AI-generated storm calls. Not a condition of purchase.", signer_name: s.caller.name, evidence_ref: "DEMO-ESIGN", captured_at: "2026-10-01", revoked_at: s.consent === "revoked" ? "2026-10-20" : null };
}

export interface DemoResult { product: DemoProduct; agentName: string; transcript: Line[]; outcome: DemoOutcome; eligibility: { reason: Reason; label: string }[]; createsLead: boolean; createsAppointment: boolean; suppress: boolean; simulated: true }

/** Pure: runs a scenario. `now` is pinned to 11am Texas time so hours rules are deterministic in demos. */
export function runScenario(s: Scenario, opts: { inboundName: string; business: string; existingLeadFound?: boolean; now?: Date }): DemoResult {
  const agentName = s.product === "outbound" ? OUTBOUND_AGENT_NAME : (opts.inboundName.trim() || "Receptionist");
  const base = { product: s.product, agentName, simulated: true as const };
  if (s.product === "inbound") {
    const transcript = s.script(agentName, opts.business);
    if (s.optOut) return { ...base, transcript, outcome: "opted_out", eligibility: [], createsLead: false, createsAppointment: false, suppress: true };
    const matched = !!(s.existingLead && opts.existingLeadFound);
    return { ...base, transcript, outcome: s.appointment ? "appointment_requested" : matched ? "lead_matched" : "lead_created", eligibility: [], createsLead: !matched, createsAppointment: !!s.appointment, suppress: false };
  }
  const now = opts.now ?? new Date("2026-11-07T17:00:00Z");
  const dnc = new Set<string>(s.consent === "revoked" ? [s.caller.phone] : []);
  const reasons = [...campaignBlocks({ outboundEnabled: false, legalReviewed: false, approved: true, callerIdVerified: true, dryRun: true, callsSoFar: 0, maxCalls: 25, spentCents: 0, maxSpendCents: 2500 }),
    ...recipientReasons({ phone: s.caller.phone, state: s.caller.state, harborshieldEnrolled: s.consent === "harborshield_only", consent: demoConsent(s) }, { now, dnc, recentAttempts: () => 0, maxAttempts: 1, startHour: 9, endHour: 19 })];
  const eligibility = reasons.map((r) => ({ reason: r, label: REASON_LABEL[r] }));
  if (reasons.length) return { ...base, transcript: [{ who: "agent", text: `[Simulated] Call blocked before dialing: ${eligibility.map((e) => e.label).join("; ")}.` }], outcome: "blocked_ineligible", eligibility, createsLead: false, createsAppointment: false, suppress: false };
  if (s.noAnswer) return { ...base, transcript: [{ who: "agent", text: "[Simulated] Rang 25 seconds, no answer. No voicemail left. Next attempt not before the frequency limit." }], outcome: "no_answer", eligibility, createsLead: false, createsAppointment: false, suppress: false };
  const transcript = s.script(agentName, opts.business);
  if (s.optOut) return { ...base, transcript, outcome: "opted_out", eligibility, createsLead: false, createsAppointment: false, suppress: true };
  return { ...base, transcript, outcome: s.appointment ? "appointment_requested" : "called_simulated", eligibility, createsLead: true, createsAppointment: !!s.appointment, suppress: false };
}

export const OUTCOME_LABEL: Record<DemoOutcome, string> = { lead_created: "Lead created", lead_matched: "Matched existing lead", appointment_requested: "Appointment requested", opted_out: "Opted out — number suppressed", blocked_ineligible: "Blocked before dialing", no_answer: "No answer", called_simulated: "Simulated call completed" };

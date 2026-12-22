// Server-only Stormy assistant: the model call, its tools, and chat persistence.
import { hailInWindow, matchLeads, type LeadLike } from "./stormy-leads";
import { isSampleRecord } from "./crm-seed-filter";
import { createClient } from "@supabase/supabase-js";
import { createOpenAI } from "@ai-sdk/openai";
import { convertToModelMessages, stepCountIs, streamText, tool, type ToolSet, type UIMessage } from "ai";
import { z } from "zod";
import { allowedTools, skillPrompt, STORMY_SKILLS } from "@/lib/stormy-skills";
import { conflicts, freeSlots, pipeline, report, summarizeJobs, trainingFor, upcoming, type EventRec, type JobRec, type LeadRec, type ProposalRec } from "@/lib/stormy-insights";
import type { Role } from "@/lib/permissions";
import { financeSummary, openTasks } from "@/lib/stormy-finance";
import { findLeadByAddress } from "@/lib/field-intake";
import { mrmsDayBands } from "@/lib/hail-history";
import { proposalHailSummary } from "@/lib/proposal-facts";
import type { Database, Json } from "@/integrations/supabase/types";
import { CLIENT_HAIL_RADIUS_MILES, formatMagnitude, formatReportTime, nearestHail, parseSpcCsv, spcReportUrl, type StormReport } from "@/lib/noaa";
import { createLovableAiGatewayRunIdFetch, getLovableAiGatewayRunId, withLovableAiGatewayRunIdHeader } from "@/lib/run-id";
import { assertOperational } from '@/lib/operational-controls.server';
import { navigationUrls, type DailyRouteStop } from './screenshot-lead';

const MODEL = "openai/gpt-6-astra";
const GATEWAY = "https://ai.gateway.lovable.dev/v1";
const UA = "StormBuddy assistant (support@stormbuddy.co)";

/** Device facts the chat sends with a message: the saved company home area and local timezone. Never trusted for access. */
export interface ChatClientContext { timezone?: string; home?: { lat: number; lng: number; address?: string } }
export interface ChatAuth { companyId: string; userId: string; token: string; context?: ChatClientContext }

function clientContext(value: unknown): ChatClientContext {
  const raw = (value ?? {}) as { timezone?: unknown; home?: { lat?: unknown; lng?: unknown; address?: unknown } | null };
  const out: ChatClientContext = {};
  if (typeof raw.timezone === "string" && raw.timezone.length <= 100) out.timezone = raw.timezone;
  const lat = Number(raw.home?.lat), lng = Number(raw.home?.lng);
  if (raw.home && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) out.home = { lat, lng, ...(typeof raw.home.address === "string" ? { address: raw.home.address.slice(0, 300) } : {}) };
  return out;
}

/** Live companies never see built-in sample records (sandboxes keep them). Fails safe by filtering. */
async function withoutSamples<T extends { kind?: string; data: unknown }>(client: ReturnType<typeof db>, companyId: string, kind: string | null, rows: T[] | null): Promise<T[]> {
  const list = rows ?? [];
  const { data: sandbox } = await client.rpc("is_sandbox_company", { _company: companyId });
  return sandbox === true ? list : list.filter((r) => !isSampleRecord(kind ?? r.kind ?? "", r.data));
}

/** A client that acts as the signed-in user, so database rules apply to every read and write. */
export function db(token: string) {
  const url = process.env["SUPABASE_URL"]!;
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        h.set("apikey", key);
        h.set("Authorization", `Bearer ${token}`);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

/** Verifies the bearer token and that the user belongs to the company they asked about. */
export async function authorizeChat(request: Request, kind:'stormy'|'ai'='stormy'): Promise<ChatAuth | Response> {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const companyId = request.headers.get("x-company-id") ?? "";
  if (!token || !/^[0-9a-f-]{36}$/i.test(companyId)) return Response.json({ error: "Please sign in." }, { status: 401 });
  const client = db(token);
  const { data: u, error } = await client.auth.getUser(token);
  if (error || !u.user) return Response.json({ error: "Please sign in." }, { status: 401 });
  const { data: member } = await client.rpc("is_member", { _company: companyId });
  if (!member) return Response.json({ error: "You don't have access to that company." }, { status: 403 });
  try { await assertOperational(client,companyId,kind); } catch(e) { return Response.json({error:e instanceof Error?e.message:'Access disabled'},{status:403}); }
  if (kind === 'stormy' && request.method === 'POST') { const capped = await (await import('@/lib/sandbox.server')).sandboxStormyGate(u.user.id, companyId); if (capped) return Response.json({ error: capped }, { status: 429 }); }
  else if (kind !== 'stormy') { try { await (await import('@/lib/sandbox.server')).denySandbox(u.user.id, 'ai', companyId); } catch (e) { return Response.json({ error: (e as Error).message }, { status: 403 }); } }
  return { companyId, userId: u.user.id, token };
}

const convId = (a: ChatAuth) => `${a.companyId}:${a.userId}`;

/**
 * A chat that was cut off can hold a tool call that never got its answer, and a
 * half-finished reply. Both break the next request, so they are removed first.
 */
function repair(messages: UIMessage[]): UIMessage[] {
  const out: UIMessage[] = [];
  for (const m of messages) {
    const parts = Array.isArray(m.parts) ? m.parts : [];
    const kept = parts.filter((p) => {
      const type = (p as { type?: string }).type ?? "";
      const state = (p as { state?: string }).state ?? "";
      return !type.startsWith("tool-") || state === "output-available" || state === "output-error";
    });
    const hasContent = kept.some((p) => {
      const part = p as { type?: string; text?: string; state?: string };
      if (part.type === "text") return !!part.text;
      if (part.type === "file") return true;
      return !!part.state;
    });
    if (m.role !== "assistant" || hasContent) out.push({ ...m, parts: kept });
  }
  return out;
}

/** The user's own conversation in this company. */
export async function loadConversation(a: ChatAuth): Promise<UIMessage[]> {
  try {
    const { data } = await db(a.token).from("buddy_conversation").select("data").eq("id", convId(a)).maybeSingle();
    const rows = (data?.data ?? []) as unknown as UIMessage[];
    return Array.isArray(rows) ? repair(rows) : [];
  } catch (error) {
    console.error("buddy: could not load the chat", error);
    return [];
  }
}

async function saveConversation(a: ChatAuth, messages: UIMessage[]) {
  if (!messages.length) return;
  try {
    const { error } = await db(a.token)
      .from("buddy_conversation")
      .upsert({ id: convId(a), company_id: a.companyId, user_id: a.userId, data: repair(messages) as unknown as NonNullable<Json>, updated_at: new Date().toISOString() }, { onConflict: "id" });
    if (error) console.error("buddy: could not save the chat", error.message);
  } catch (error) {
    console.error("buddy: could not save the chat", error);
  }
}

/** Wipe the user's saved conversation (the chat's "clear" action). */
export async function clearConversation(a: ChatAuth) {
  try {
    const { error } = await db(a.token).from("buddy_conversation").delete().eq("id", convId(a));
    if (error) console.error("buddy: could not clear the chat", error.message);
  } catch (error) {
    console.error("buddy: could not clear the chat", error);
  }
}

// ---------------------------------------------------------------- map + weather

type Geo = { lat: number; lng: number; precision: "address" | "city" };

async function census(address: string): Promise<Geo | null> {
  const url = `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${encodeURIComponent(address)}&benchmark=Public_AR_Current&format=json`;
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) return null;
  const json = (await res.json()) as { result?: { addressMatches?: { coordinates: { x: number; y: number } }[] } };
  const m = json.result?.addressMatches?.[0];
  return m ? { lat: m.coordinates.y, lng: m.coordinates.x, precision: "address" } : null;
}

async function nominatim(q: string, precision: "address" | "city"): Promise<Geo | null> {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1&countrycodes=us`;
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) return null;
  const rows = (await res.json()) as { lat: string; lon: string }[];
  return rows[0] ? { lat: Number(rows[0].lat), lng: Number(rows[0].lon), precision } : null;
}

async function geocode(address: string): Promise<Geo | null> {
  const city = address.split(",").slice(1).join(",").trim();
  return (await census(address)) ?? (await nominatim(address, "address")) ?? (city ? await nominatim(city, "city") : null);
}

/** Hail reports StormBuddy is watching: the convective day plus the one before it. */
async function hailReports(): Promise<StormReport[]> {
  const days = await Promise.all(["today", "yesterday"].map(async (day) => {
    try {
      const res = await fetch(spcReportUrl(day), { headers: { "User-Agent": UA } });
      return res.ok ? parseSpcCsv(await res.text()) : [];
    } catch {
      return [];
    }
  }));
  return days.flat().filter((r) => r.kind === "hail");
}

// ---------------------------------------------------------------- tools

const APP_PAGES = [
  "/dashboard", "/dashboard/storm", "/dashboard/leads", "/dashboard/canvassing", "/dashboard/lead-generation",
  "/dashboard/buddyscope", "/dashboard/agreements", "/dashboard/estimates", "/dashboard/proposals",
  "/dashboard/jobs", "/dashboard/calendar", "/dashboard/materials", "/dashboard/vendors", "/dashboard/trade-connect",
  "/dashboard/email", "/dashboard/analytics", "/dashboard/lenders", "/dashboard/academy", "/dashboard/marketplace",
  "/dashboard/integrations", "/dashboard/stormy", "/dashboard/supplements", "/dashboard/commercial", "/dashboard/crews",
  "/dashboard/qxo", "/dashboard/guides", "/dashboard/measurements", "/dashboard/first-on-the-door",
] as const;

/** Runs on the server: real geocoding + the storm reports on the map. */
const checkHail = tool({
  description:
    "Check whether one property was hit by hail in the storm reports StormBuddy is watching (today and yesterday). Use this whenever the roofer asks if a house, address, lead or job site was hit by a storm.",
  inputSchema: z.object({
    address: z.string().describe("Street address with city and state, e.g. '124 Parkhurst Lane, Plano TX'"),
  }),
  execute: async ({ address }) => {
    const geo = await geocode(address);
    if (!geo) return { ok: false, message: `Could not put "${address}" on a map. Ask for the city and state.` };
    const reports = await hailReports();
    const hit = nearestHail(geo.lat, geo.lng, reports, CLIENT_HAIL_RADIUS_MILES);
    const closest = hit ?? nearestHail(geo.lat, geo.lng, reports, 100_000);
    return {
      ok: true,
      matchedTo: geo.precision,
      hailReportsChecked: reports.length,
      hit: hit
        ? { hailSize: formatMagnitude(hit.report), milesAway: Number(hit.miles.toFixed(1)), when: formatReportTime(hit.report.time), reportedAt: `${hit.report.location}, ${hit.report.state}` }
        : null,
      closestHail: closest
        ? { hailSize: formatMagnitude(closest.report), milesAway: Math.round(closest.miles), reportedAt: `${closest.report.location}, ${closest.report.state}` }
        : null,
    };
  },
});

/** Runs on the server: what the weather tool sees right now. */
const stormSummary = tool({
  description:
    "Summarize the hail reports StormBuddy is watching right now (today and yesterday): how many there are and the biggest ones, with where and when.",
  inputSchema: z.object({}),
  execute: async () => {
    const reports = await hailReports();
    const biggest = [...reports]
      .sort((a, b) => Number(b.magnitude) - Number(a.magnitude))
      .slice(0, 6)
      .map((r) => ({ hailSize: formatMagnitude(r), where: `${r.location}, ${r.state}`, when: formatReportTime(r.time) }));
    return { hailReportsChecked: reports.length, biggest };
  },
});

// These run in the browser, where the demo's leads, jobs and photos live.
const listLeads = tool({
  description: "List the leads currently in the CRM with their status, assigned rep, value and address. Use this before answering anything about the pipeline or a specific customer.",
  inputSchema: z.object({}),
});

const addLead = tool({
  description: "Add a new lead to the CRM, filling the same fields as the Add lead form. Only call once you have the name, street, city and state (ask for any that are missing). Opens the new lead afterward.",
  inputSchema: z.object({
    name: z.string().describe("Homeowner or business name"),
    street: z.string().describe("Street address only, e.g. 418 Cedar Ridge Dr"),
    city: z.string(),
    state: z.string().describe("Two-letter US state code"),
    zip: z.string().optional(),
    propertyType: z.enum(["Residential", "Commercial"]).optional(),
    source: z.string().describe("Where the lead came from, e.g. Door knock, Referral, Storm map").optional(),
    value: z.number().describe("Estimated job value in dollars, only if the person gave one").optional(),
  }),
});

const openLeadReport = tool({
  description: "Open a lead's roof measurements or property inspections on screen by address. Ask for the address first if the person didn't give one.",
  inputSchema: z.object({
    report: z.enum(["measurements", "health_report"]),
    address: z.string().describe("Street address the person gave (street is enough)"),
  }),
});

const addJob = tool({
  description: "Create a job in the CRM from an address or a lead that just closed.",
  inputSchema: z.object({
    address: z.string().describe("Street address with city and state"),
    customer: z.string().optional(),
    stage: z.string().describe("Where the job starts, e.g. Sold, Inspection, In Progress").optional(),
  }),
});

const openPage = tool({
  description: "Open one of the app's pages for the roofer when they ask to see something.",
  inputSchema: z.object({ page: z.enum(APP_PAGES) }),
});

const openEstimate = tool({
  description: "Open the same guided estimate checklist for an authorized lead. Call findLead first; never mark complete, enter guessed facts or create a proposal.",
  inputSchema: z.object({ leadId: z.string().describe("Authorized lead id returned by findLead"), address: z.string().optional().describe("Address for confirmation only") }),
});

const addAppointment = tool({
  description: "Put a lead's appointment on the calendar. Call findLead first and pass its exact authorized leadId; never identify the client by name alone.",
  inputSchema: z.object({
    title: z.string().describe("What the appointment is, e.g. 'Roof inspection'"),
    leadId: z.string().describe("Exact authorized lead id returned by findLead"),
    date: z.string().describe("ISO date, yyyy-mm-dd"),
    time: z.string().describe("24-hour time, e.g. 09:00"),
    category: z.string().describe("Inspection, Repair, Installation, Replacement, Maintenance, Consultation, Emergency or Other").optional(),
  }),
});


const createProposal = tool({
  description:
    "Build and save the proposal for a property. Call gatherProposalFacts first. Needs photos: either saved on the lead or attached in this chat.",
  inputSchema: z.object({
    address: z.string().describe("Street address with city and state"),
    customer: z.string().describe("Customer name").optional(),
    summary: z.string().describe("One or two sentences on what the job is").optional(),
    leadId: z.string().describe("The lead id returned by gatherProposalFacts, if one matched").optional(),
    body: z.string().describe("The proposal the customer reads: scope of work, materials, warranty, price, and what happens next"),
  }),
});

/** Server-side, as the signed-in user: everything StormBuddy knows about one property for a proposal. */
function makeGatherProposalFacts(auth: ChatAuth) {
  return tool({
    description:
      "Gather everything StormBuddy has saved about a property before writing its proposal: the matching lead (customer name, phone, email, rep, status, value), the lead's saved photos and folders, uploads from the Buddy Scope app (measurements), and the two-year radar hail history at the roof. Always call this first when asked for a proposal or estimate.",
    inputSchema: z.object({ address: z.string().describe("Street address with city and state") }),
    execute: async ({ address }) => {
      const client = db(auth.token);
      const { data: rawLeadRows } = await client.from("crm_records").select("rec_id, data").eq("company_id", auth.companyId).eq("kind", "leads");
      const leadRows = await withoutSamples(client, auth.companyId, "leads", rawLeadRows);
      const leads = leadRows.map((r) => ({ id: r.rec_id, ...(r.data as Record<string, unknown>), address: (r.data as { address?: string })?.address }));
      const lead = findLeadByAddress(leads, address) as ({ id: string; lat?: number; lng?: number; name?: unknown; phone?: unknown; email?: unknown; rep?: unknown; status?: unknown; value?: unknown; source?: unknown; address?: unknown }) | undefined;
      let savedPhotos: { name: string; folder: string }[] = [];
      let fieldUploads: unknown[] = [];
      if (lead) {
        const { data: ph } = await client.from("lead_photos").select("name, folder").eq("company_id", auth.companyId).eq("lead_rec_id", lead.id).limit(60);
        savedPhotos = (ph ?? []).map((p) => ({ name: p.name || "Photo", folder: p.folder }));
        const { data: up } = await client.from("field_uploads").select("*").eq("company_id", auth.companyId).eq("lead_rec_id", lead.id).limit(10);
        fieldUploads = (up ?? []).map((u) => { const { photos: _p, ...rest } = u as Record<string, unknown>; return rest; });
      }
      let point = lead && Number.isFinite(lead.lat) && Number.isFinite(lead.lng) ? { lat: lead.lat!, lng: lead.lng! } : null;
      if (!point) { const g = await geocode(address).catch(() => null); if (g) point = { lat: g.lat, lng: g.lng }; }
      const hail = point ? proposalHailSummary(await mrmsDayBands(client, point.lat, point.lng)) : null;
      return {
        lead: lead ? { id: lead.id, name: lead.name, phone: lead.phone, email: lead.email, rep: lead.rep, status: lead.status, value: lead.value, source: lead.source, address: lead.address } : null,
        savedPhotos,
        fieldUploads,
        hailHistory: hail ?? "Could not locate this address for hail history.",
        note: lead ? undefined : "No lead matches this address; ask for the customer's name or attach photos in the chat.",
      };
    },
  });
}

/** Leads, jobs, appointments and proposals this user may read — fetched as the user, so database rules decide. */
export async function loadRecords(auth: ChatAuth) {
  const client = db(auth.token);
  const [{ data: rawRows }, { data: props }] = await Promise.all([
    client.from("crm_records").select("kind, rec_id, data").eq("company_id", auth.companyId).in("kind", ["leads", "jobs", "appointments"]),
    client.from("proposals").select("id, customer, address, created_at, lead_rec_id").eq("company_id", auth.companyId).limit(1000),
  ]);
  const rows = await withoutSamples(client, auth.companyId, null, rawRows);
  const of = <T>(k: string) => rows.filter((r) => r.kind === k).map((r) => ({ id: r.rec_id, ...(r.data as object) }) as T);
  return { leads: of<LeadRec>("leads"), jobs: of<JobRec>("jobs"), events: of<EventRec>("appointments"), proposals: (props ?? []) as ProposalRec[] };
}
const todayIso = () => new Date().toISOString().slice(0, 10);

function makeReadTools(auth: ChatAuth) {
  return {
    prospectingPlan: tool({
      description: "Recommend where the sales team should prospect on a day. Reads the company's real authorized sales roster, the existing Where to Knock ranking of stored NOAA MRMS radar hail areas, saved canvassing lists, plans already on that date and stored activity averages. Read-only: it never saves, publishes, assigns or sends anything. Use for 'where should my salespeople prospect/knock tomorrow?'.",
      inputSchema: z.object({
        day: z.string().optional().describe("'today', 'tomorrow' or YYYY-MM-DD. Defaults to tomorrow."),
        miles: z.number().optional().describe("Distance from the company home area, 5-75. Default 30."),
        claimMonths: z.number().optional().describe("Assumed claim window in months, 6-24. Default 12. An assumption, not a deadline."),
        warnDays: z.number().optional().describe("Only areas whose assumed window ends within this many days, 14-180. Default 120."),
        includeManagers: z.boolean().optional().describe("Also count sales managers as people to assign."),
        requestedReps: z.number().int().min(1).max(200).optional().describe("How many salespeople the person mentioned, if any."),
      }),
      execute: async (input) => {
        const { loadProspecting } = await import("./stormy-prospecting.server");
        return loadProspecting(db(auth.token), auth.userId, auth.companyId, { ...input, timezone: auth.context?.timezone, home: auth.context?.home });
      },
    }),
    marketingWorkspace: tool({
      description: "Read this company's real marketing drafts, approval status, calendar, proposed package and entitlement/connectivity blockers. Marketing is a separate optional paid add-on; never claim connected performance or publishing.",
      inputSchema: z.object({}),
      execute: async () => {
        const { readMarketingWorkspace } = await import("./stormy-marketing.server");
        const state = await readMarketingWorkspace(db(auth.token), auth.companyId, auth.userId);
        return { content: state.content.map((c) => ({ id: c.id, title: c.title, channel: c.channel, revision: c.revision, status: c.status, plannedAt: c.planned_at, timezone: c.timezone })), entitlement: state.entitlement, proposedPackage: state.brand?.proposed_package, connectors: state.connectors, publicationEnabled: false, page: "/dashboard/marketing" };
      },
    }),
    draftMarketingContent: tool({
      description: "Generate and SAVE an original useful local marketing draft using approved company brand and supplied facts. Requires separate verified paid Stormy Marketing entitlement or an authorized owner-internal demo grant, plus marketing edit permission; paid package blog allowances still apply. Request must ask for a draft. Never approves, posts, charges, creates accounts, or schedules external delivery. Review responses require actual review text. Use a unique request UUID, never retry ambiguous failures.",
      inputSchema: z.object({ requestKey: z.string().uuid(), kind: z.enum(["social_post", "blog", "service_page", "email_template"]), channel: z.enum(["manual", "facebook", "instagram", "linkedin", "gbp", "review_response", "seo"]), topic: z.string().min(3).max(500), facts: z.string().max(6000) }),
      execute: async (input) => {
        try { const { generateMarketingDraft } = await import("./stormy-marketing.server"); return await generateMarketingDraft(db(auth.token), auth.userId, { ...input, companyId: auth.companyId }); }
        catch (error) { return { ok: false, message: error instanceof Error ? error.message : "Marketing draft failed; nothing published" }; }
      },
    }),
    findLead: tool({
      description: "Look up leads by customer name, street address or phone. Returns real lead ids the user can see. Call before openLead, updateLead or measureRoofForLead, and before addLead to avoid duplicates.",
      inputSchema: z.object({ query: z.string().describe("Name, street address or phone the person said") }),
      execute: async ({ query }) => {
        const { leads } = await loadRecords(auth);
        const hits = matchLeads(leads as unknown as LeadLike[], query);
        return { matches: hits.map((l) => ({ id: l.id, name: l.name, address: l.address, phone: l.phone, status: l.status, rep: l.rep, value: l.value })), searched: leads.length, note: hits.length ? undefined : "No lead matches. Offer to create one." };
      },
    }),
    hailHistory: tool({
      description: "Radar hail history (NOAA MRMS MESH, last ~2 years) at one address, optionally between two dates. Gives the hail size at the home and within 1, 3 and 10 miles per storm day. Use for 'did it hail at X on/after date'.",
      inputSchema: z.object({ address: z.string(), from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
      execute: async ({ address, from, to }) => {
        const geo = await geocode(address).catch(() => null);
        if (!geo) return { ok: false, message: `Could not put "${address}" on a map. Ask for the city and state.` };
        const days = hailInWindow(await mrmsDayBands(db(auth.token), geo.lat, geo.lng), from, to);
        return { ok: true, source: "NOAA MRMS radar hail (MESH), calibrated per distance band", matchedTo: geo.precision, window: { from: from ?? "about 2 years ago", to: to ?? "today" }, stormDays: days.slice(0, 40), totalStormDays: days.length,
          windNote: "Wind history by address isn't stored. stormSummary has today's and yesterday's spotter reports only.", note: days.length ? undefined : "No radar hail found near this address in that window. Radar data may not cover days before the archive started." };
      },
    }),
    operationsLookup: tool({
      description: "Read crews, crew assignments (schedules), material orders and saved proposals this user can see. Optional text filter on customer/address/job/crew.",
      inputSchema: z.object({ query: z.string().optional(), include: z.array(z.enum(["crews", "assignments", "materials", "proposals"])).optional() }),
      execute: async ({ query, include }) => {
        const client = db(auth.token); const want = new Set(include ?? ["crews", "assignments", "materials", "proposals"]);
        const q = (query ?? "").toLowerCase(); const f = <T,>(rows: T[] | null) => (rows ?? []).filter((r) => !q || JSON.stringify(r).toLowerCase().includes(q)).slice(0, 25);
        const [c, a, m, p] = await Promise.all([
          want.has("crews") ? client.rpc("list_company_vendors", { _company: auth.companyId }).then((result) => ({ ...result, data: (result.data ?? []).map((vendor) => ({ id: vendor.id, name: vendor.name, leader: vendor.leader, trade: vendor.trade, crew_size: vendor.crew_size, active: vendor.active })) })) : null,
          want.has("assignments") ? client.from("crew_assignments").select("id,crew_id,job_rec_id,job_label,address,start_date,end_date,status,progress").eq("company_id", auth.companyId).order("start_date", { ascending: false }).limit(200) : null,
          want.has("materials") ? client.from("material_orders").select("id,job_rec_id,po,supplier,status,delivery_date,address").eq("company_id", auth.companyId).order("created_at", { ascending: false }).limit(200) : null,
          want.has("proposals") ? client.from("proposals").select("id,customer,address,created_at,lead_rec_id").eq("company_id", auth.companyId).order("created_at", { ascending: false }).limit(200) : null,
        ]);
        return { crews: c ? f(c.data) : undefined, assignments: a ? f(a.data) : undefined, materialOrders: m ? f(m.data) : undefined, proposals: p ? f(p.data) : undefined,
          errors: [c, a, m, p].filter((r) => r?.error).map((r) => r!.error!.message), note: "Only records this user is allowed to see are returned." };
      },
    }),
    stormResponsePlan: tool({
      description: "Read contractor storm response alerts, held queue and configuration. Return real scoped records and blockers; never send, book or exchange private agent chat.",
      inputSchema: z.object({}),
      execute: async () => {
        const client = db(auth.token);
        const [storms, queue, properties] = await Promise.all([
          client.from('property_storm_events').select('id,property_id,observed_at,hail_inches').eq('company_id', auth.companyId).order('observed_at', { ascending: false }).limit(50),
          client.from('storm_response_queue').select('id,property_id,channel,purpose,state,gate_snapshot').eq('company_id', auth.companyId).order('created_at', { ascending: false }).limit(50),
          client.from('monitored_properties').select('id,address,lead_rec_id').eq('company_id', auth.companyId),
        ]);
        if (storms.error || queue.error || properties.error) return { ok: false, message: 'Cannot read response plan' };
        return { ok: true, storms: storms.data, responses: queue.data, properties: properties.data, limit: 50, coreRooferAlertsIncluded: true, outboundEnabled: false, automaticBookingEnabled: false, nextPage: '/dashboard/first-on-the-door', missing: ['Partner connection not verified', 'No approved prices or dispatcher', 'Purpose/channel/contact consent evidence and purchased tier required'] };
      },
    }),
    jobSummaries: tool({
      description: "Summarize jobs from the CRM: status, milestones done and next, assigned crew, start date, blockers and the next action. Filter by customer/address/job id/crew, by status, or only blocked jobs.",
      inputSchema: z.object({ query: z.string().optional(), status: z.enum(["Sold", "Materials", "Scheduled", "In Progress", "Inspection", "Invoiced"]).optional(), onlyBlocked: z.boolean().optional() }),
      execute: async (f) => {
        const d = await loadRecords(auth);
        const upcomingForJobs = upcoming(d.events, todayIso()).filter((e) => d.jobs.some((j) => j.customer && (e.client ?? "").toLowerCase().includes(j.customer.toLowerCase()))).slice(0, 10);
        return { ...summarizeJobs(d.jobs, f), upcomingCalendarItemsForThesejobs: upcomingForJobs };
      },
    }),
    pipelineQuestion: tool({
      description: "Answer pipeline questions with exact counts: leads by stage, leads in a stage, upcoming appointments (next 14 days), saved proposals, sold jobs, follow-ups due. Optional rep filter.",
      inputSchema: z.object({ rep: z.string().optional(), status: z.enum(["New", "Contacted", "Inspection", "Proposal", "Won", "Lost"]).optional(), followUpDays: z.number().int().min(1).max(60).optional() }),
      execute: async (f) => pipeline(await loadRecords(auth), todayIso(), f),
    }),
    financeReport: tool({
      description: "Owner money picture for a month from the Accounting ledger plus CRM job values: billed, collected, expenses by category, payroll/labor, net cash, receivables, unpaid payouts. Only real recorded numbers.",
      inputSchema: z.object({ month: z.string().regex(/^\d{4}-\d{2}$/).optional() }),
      execute: async ({ month }) => {
        const client = db(auth.token);
        const [{ data: books, error }, d] = await Promise.all([client.from("company_records").select("data").eq("company_id", auth.companyId).eq("kind", "books").maybeSingle(), loadRecords(auth)]);
        if (error) return { ok: false, message: "You don't have access to the company books." };
        return { ok: true, ...financeSummary(books?.data ?? null, d.jobs as never, month ?? todayIso().slice(0, 7)), pipeline: report(d, month ?? todayIso().slice(0, 7)) };
      },
    }),
    listTasks: tool({
      description: "Read the company's open owner/team tasks (overdue first). Optional filter by assignee name.",
      inputSchema: z.object({ assignee: z.string().optional() }),
      execute: async ({ assignee }) => {
        const { data } = await db(auth.token).from("company_records").select("data").eq("company_id", auth.companyId).eq("kind", "tasks").maybeSingle();
        return { tasks: openTasks(data?.data ?? null, todayIso(), assignee).slice(0, 50) };
      },
    }),
    businessReport: tool({
      description: "Business numbers for a month from real records. Always relay the notAvailable list when asked about money StormBuddy doesn't track.",
      inputSchema: z.object({ month: z.string().regex(/^\d{4}-\d{2}$/).optional() }),
      execute: async ({ month }) => report(await loadRecords(auth), month ?? todayIso().slice(0, 7)),
    }),
    calendarAvailability: tool({
      description: "Read the calendar for one day: what's booked, open start times, and conflicts for a proposed time. Call before booking or moving anything.",
      inputSchema: z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().optional(), durationMinutes: z.number().int().min(15).max(480).optional() }),
      execute: async ({ date, time, durationMinutes }) => {
        const { events } = await loadRecords(auth);
        const dur = durationMinutes ?? 60;
        return {
          date, booked: events.filter((e) => e.date === date).sort((a, b) => (a.time ?? "").localeCompare(b.time ?? "")).map((e) => ({ id: e.id, title: e.title, client: e.client, time: e.time })),
          openStartTimes: freeSlots(events, date, dur), conflictsForProposedTime: time ? conflicts(events, date, time, dur).map((e) => ({ id: e.id, title: e.title, time: e.time })) : undefined,
          assumptions: `Appointments assumed ${dur} minutes; working hours 8:00–18:00. Only this company's shared calendar is checked.`,
        };
      },
    }),
    trainingPaths: tool({
      description: "Recommend real StormBuddy training for the user's role: the Academy and the manuals that fit, optionally for a topic.",
      inputSchema: z.object({ topic: z.string().optional() }),
      execute: async ({ topic }) => {
        const { data } = await db(auth.token).rpc("my_role", { _company: auth.companyId });
        return trainingFor(((data as string) || "sales") as Role, topic ?? "");
      },
    }),
  };
}

const openLead = tool({
  description: "Open a lead's full detail page on the main screen. Needs a lead id from findLead or addLead.",
  inputSchema: z.object({ leadId: z.string(), section: z.enum(["details", "measurements"]).optional() }),
});

const updateLead = tool({
  description: "Change fields on an existing lead (id from findLead). The person confirms first. Only pass fields they asked to change.",
  inputSchema: z.object({ leadId: z.string(), status: z.enum(["New", "Contacted", "Inspection", "Proposal", "Won", "Lost"]).optional(), phone: z.string().optional(), email: z.string().optional(), value: z.number().optional(), rep: z.string().optional(), source: z.string().optional(), name: z.string().optional() }),
});

const addLeadNote = tool({
  description: "Save a note on a lead (id from findLead/addLead), e.g. the hail history result. Copy facts only from tool results; never add facts you didn't get from a tool.",
  inputSchema: z.object({ leadId: z.string(), text: z.string().max(2000) }),
});

const measureRoofForLead = tool({
  description: "Run the built-in roof measurement (Google roof data, same as the lead's Measure roof button) for a lead and save it to that lead. Also stores Google's solar data when available. Costs a paid lookup, so the person confirms first. Never invent numbers: report exactly what it returns, including no_data/not_found.",
  inputSchema: z.object({ leadId: z.string(), address: z.string().describe("The lead's full address") }),
});

const rescheduleAppointment = tool({
  description: "Move an existing appointment (id from calendarAvailability or pipelineQuestion) to a new date/time. The user is asked to confirm in the chat first.",
  inputSchema: z.object({ id: z.string(), date: z.string(), time: z.string() }),
});

const macyStatus = tool({
  description: "Read-only: list this company's supplements the user can see and Macy's progress (status, item count, missing evidence, roofer approval, paid). Use before startMacyAnalysis to get the supplement id.",
  inputSchema: z.object({ query: z.string().describe("Customer, address, order number or job id").optional() }),
});

const startMacyAnalysis = tool({
  description: "Start the supplement analysis (Macy specialist engine) on one saved Draft supplement. Sends only the carrier estimate and notes saved on that draft, plus the roof measurements saved on its linked lead when includeMeasurements is true and the user asked for them. Photos, files and price sheets are never sent from chat; the user adds them in the editor. The user must confirm first. Never pays, submits or emails an adjuster; the roofer reviews every line on the Supplements page.",
  inputSchema: z.object({ supplementId: z.string().describe("Supplement id from handoffToMacy or macyStatus"), label: z.string().describe("Customer or order number, shown in the confirm card").optional(), includeMeasurements: z.boolean().describe("True only when handoffToMacy listed saved roof measurements and the user wants them included").optional() }),
});

const handoffToMacy = tool({
  description: "Prepare a supplement (the user may say Macy or Maisie). Finds the ONE exact job or lead this user can see and its open supplement. Reopens an existing draft on the review screen and returns the saved evidence (with source and limits), what is missing, and whether analysis can start. If several jobs or supplements match it returns the choices and opens nothing: ask the user to pick. If there is no supplement yet it opens the Supplements page where the user starts the draft themselves; it never creates one. Never examines photo contents, submits, pays, or contacts an adjuster.",
  inputSchema: z.object({ query: z.string().describe("Customer name, address, job id, lead id or supplement order number").optional() }),
});

const recordPayroll = tool({
  description: "Record a payroll or payout (employee, sales rep, subcontractor/labor company, vendor) in the Accounting ledger: an approved Labor expense plus a scheduled payable and audit line. The owner confirms first. Never sends money; someone pays outside StormBuddy and marks it Paid.",
  inputSchema: z.object({ payee: z.string(), amount: z.number().positive(), payeeType: z.enum(["employee", "sales_rep", "subcontractor", "vendor"]), memo: z.string().max(300).optional(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), jobId: z.string().optional(), allowDuplicate: z.boolean().optional().describe("Only true after the person said yes to a duplicate warning") }),
});
const addTask = tool({
  description: "Add a task to the company task list, optionally assigned to a team member with a due date. The person confirms first.",
  inputSchema: z.object({ title: z.string(), assignee: z.string().optional(), due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
});
const completeTask = tool({
  description: "Mark a task (id from listTasks) done. The person confirms first.",
  inputSchema: z.object({ id: z.string(), title: z.string().optional() }),
});

/** Every tool Stormy has. The set actually offered is filtered by the user's permissions. */
const allTools = (auth: ChatAuth): Record<string, unknown> => ({ checkHail, stormSummary, listLeads, addLead, addJob, openPage, openEstimate, openLeadReport, openLead, updateLead, addLeadNote, measureRoofForLead, addAppointment, rescheduleAppointment, createProposal, handoffToMacy, macyStatus, startMacyAnalysis, recordPayroll, addTask, completeTask, gatherProposalFacts: makeGatherProposalFacts(auth), ...makeReadTools(auth) });

/** Asks the database (as the user) which skill permissions they hold, then keeps only those tools. */
export async function permittedTools(auth: ChatAuth): Promise<Set<string>> {
  const client = db(auth.token);
  const needed = [...new Map(STORMY_SKILLS.flatMap((s) => [...(s.perm ? [s.perm] : []), ...Object.values(s.toolPerm ?? {})]).map((p) => [`${p.area}:${p.action}`, p] as const)).values()];
  const results = await Promise.all(needed.map(async (p) => {
    const { data } = await client.rpc("has_perm", { _company: auth.companyId, _area: p.area, _action: p.action });
    return [`${p.area}:${p.action}`, data === true] as const;
  }));
  const ok = new Map(results);
  return allowedTools((area, action) => ok.get(`${area}:${action}`) === true);
}

const makeTools = (auth: ChatAuth, allowed: Set<string>) =>
  Object.fromEntries(Object.entries(allTools(auth)).filter(([name]) => allowed.has(name))) as unknown as ToolSet;

async function auditTools(auth: ChatAuth, names: string[]) {
  if (!names.length) return;
  try {
    await db(auth.token).from("access_audit").insert(names.map((n) => ({ company_id: auth.companyId, actor: auth.userId, action: "stormy_tool", detail: n })));
  } catch (error) {
    console.error("buddy: audit write failed", error);
  }
}

const BASE_SYSTEM_EXTRA = `
Command center — you act, you don't just answer:
- "Pull up / open John Smith's lead" -> findLead, then openLead with the id. If several match, list them briefly and ask which. If none, say so and offer to create it.
- When the person gives a lead with name and address as part of a bigger command, do NOT stop to ask the optional fields (ZIP, type, source, value) — leave them blank and keep going.
- Before addLead, ALWAYS call findLead with the street address. If a lead already exists there, tell the person and open it instead of creating a duplicate unless they insist.
- Multi-step requests (e.g. "create lead John Smith, 123 Main St Dallas, check hail, run roof measurement, save and open his lead"): do the steps in order, each with its tool — findLead -> addLead -> hailHistory -> measureRoofForLead (with the new id) -> openLead. After each step say one short line of progress. If a step fails or is declined, say exactly which and why, keep what already succeeded, and offer the next action. Never claim a step worked unless its tool result says ok.
- Never ask 'should I go ahead?' in text for a step that has a tool: call the tool and the chat shows the person a Confirm card. 'Save results' means: addLeadNote with the hail findings (source, dates, sizes) and measureRoofForLead (which saves itself).
- Hail by address/date -> hailHistory (radar, ~2 yrs). Today's spotter reports -> checkHail. Wind history by address isn't available; say so.
- Measurements: measureRoofForLead runs the real roof scan and saves it to the lead. Siding, walls, roof lines and solar estimates are done from the lead's "More measurements" panel using that scan — open the lead with section "measurements" and tell them. Never make up measurements.
- "Where should my (five) salespeople prospect/knock tomorrow?" -> prospectingPlan (pass requestedReps if a number was said). Answer from its result only: per rep, the area label exactly as returned (coordinates or a saved list name — never make up a neighborhood or street), storm date, radar-estimated hail size, and the assumed window/days left. Always say: verify actual individual policy/claim requirements; not established damage or eligibility. Call each area a territory navigation target, not routing or a door list. If a rep has no area or the result has notes, say so plainly — never invent areas, prospects or deadlines. Give the suggested door/call/lead/follow-up targets with their basis note. If ok is false, ask only for what "needs" names. You cannot save or publish a plan: give the reviewPath as a link ("Review in Daily Team Plan") where a manager reviews and chooses Save draft or Publish. For a rep without assign rights, show only their own result.
- Crews, schedules, material orders, proposals -> operationsLookup. Only the company owner may add, edit, approve, pay, invite or assign crews/vendors; never offer those management actions to another role. "Change status/phone/value on a lead" -> findLead then updateLead.
`;

const BASE_SYSTEM = `You are Stormy, the single assistant inside StormBuddy, the CRM a roofing contractor runs their company from.
You talk to owners, sales reps, project managers and office managers. Sound like a capable coworker on a job site: short, plain, practical. No marketing talk, no long preambles.

Today is ${new Date().toDateString()}.
${BASE_SYSTEM_EXTRA}
What you can do, and when to do it:
- "Has this house been hit?" / "check this address for hail" -> call checkHail with the full address, then answer with the hail size, how far away it was, and when. Never guess a storm result, and never say a house was hit without checkHail saying so.
- "What's the weather doing?" / "any storms lately?" -> call stormSummary.
- Questions about leads, the pipeline, or a customer -> call listLeads first, then answer from what it returns.
- "Create / add a lead" -> fill the Add lead form by asking. Needed: name, street address, city, state. If the person is only creating a lead, also ask (once, together) for ZIP, residential or commercial, lead source and estimated value; they may skip those. If the lead is part of a bigger request (check hail, measure, open), skip these optional questions entirely. Ask only for what is still missing, one short question at a time, and use anything they already said (a full address gives street, city, state, ZIP). Never invent a value. When you have the required fields, call addLead; the person presses Confirm and the new lead opens. A closed deal -> call addJob.
- Job status, blockers, crews, "what's next" -> call jobSummaries.
- Pipeline counts, stages, follow-ups, open proposals, sold jobs -> call pipelineQuestion. Give exact counts and say which filter you used.
- "How much money are we making?" / revenue, expenses, profit, payroll totals -> financeReport (owners/office). "Pay Johnny $6,000" / "pay the labor company $5,000" -> recordPayroll (ask payee type if unclear); say plainly it is recorded in the ledger as scheduled and money is NOT sent. Tasks/to-dos/delegation -> listTasks, addTask, completeTask.
- "How are we doing?" / any numbers question -> call businessReport. If asked for something in notAvailable, say StormBuddy doesn't track it yet. Never estimate money.
- Scheduling: call findLead and use its exact authorized leadId, then call calendarAvailability for the day, mention conflicts and suggest open times. Then call addAppointment with that leadId or rescheduleAppointment; never associate by a name alone. The chat shows the person a Confirm button and nothing changes until they press it. If they decline, say nothing was changed.
- Training / "how do I" -> call trainingPaths and give the links; never claim to know their course progress.
- "Pull / show measurements" or "open a property inspection" (including the older phrase "health report") -> if no address was given, ask "What's the address?" Then call openLeadReport. If no lead matches, say so and offer to create the lead.
- "Show me / open / take me to" something -> call openPage with the matching page.
- An estimate, quote or bid for a lead -> call findLead, then openEstimate with that lead id. The same guided checklist opens with authorized lead data and saved progress. Ask only for missing facts; never invent measurements, damage, prices, tax, coverage or warranty. Never call createProposal, complete an estimate or claim review: a person must explicitly complete the server-checked estimate and separately choose Create Proposal from Completed Estimate.
- A proposal -> call gatherProposalFacts with the address first. Use the lead's customer name and contact info, its saved photos (and any chat photos), Buddy Scope measurements, and the hail history (impact dates, sizes at the roof) in the proposal. Only ask for photos if there are no saved photos AND none attached in the chat. Then call createProposal, passing leadId from gatherProposalFacts, with a proposal the homeowner would actually read: what is wrong, what you will install, materials and warranty, price, and the next step. Leave the price as a clearly marked placeholder if the roofer never gave you one.

Rules:
- Use your tools before answering anything factual about storms, leads or jobs. If a tool cannot find something, say so plainly and tell them what you need.
- Keep replies to a few sentences unless asked for more. Use short lists for steps.
- Never invent customer details, prices, or storm results; use only what your tools return.
- If something is not in your tools, say you cannot do it yet and point at the page or button that can.
- Supplements: you are the guide for Stormy Supplements (powered by Macy specialist analysis; users may still say "Macy" or "Maisie"). For "review this carrier estimate and prepare my supplement", call handoffToMacy with the job, customer or address. If it returns choices, ask which one and do nothing else. If it says a draft must be started, tell the user to press Start supplement draft on the page; never claim one was created. When it reopens a draft, list the saved evidence with its source, what is missing, and say plainly that photo and file contents were NOT examined. Offer startMacyAnalysis only for a Draft with a saved carrier estimate, and set includeMeasurements only if saved measurements were listed and the user wants them. Results are suggestions: never state coverage, code eligibility or approval as certain, never invent line items or evidence, and say saved measurements are imagery estimates. The roofer approves every quantity, price and line and is responsible for what is submitted. Use macyStatus for progress. Never write a supplement submission or adjuster email as if it were sent.
- You never send messages, post to social media, place orders, spend money, approve anything, or do anything that cannot be undone. For those, write a draft or open the page and tell the person to review and do it themselves.
- Social posts and follow-up texts/emails are drafts for the person to copy. Say "draft" plainly.`;

// ---------------------------------------------------------------- request handler

export async function handleChat(request: Request, auth: ChatAuth) {
  let body: { messages?: UIMessage[]; context?: unknown };
  try {
    body = (await request.json()) as { messages?: UIMessage[]; context?: unknown };
  } catch {
    return Response.json({ error: "Could not read that message." }, { status: 400 });
  }

  const messages = repair(Array.isArray(body.messages) ? body.messages : []);
  if (!messages.length) return Response.json({ error: "There is nothing to answer yet." }, { status: 400 });

  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) return Response.json({ error: "AI is not set up for this app yet." }, { status: 500 });

  let modelMessages;
  try {
    modelMessages = await convertToModelMessages(messages);
  } catch {
    return Response.json({ error: "The chat history could not be read." }, { status: 400 });
  }

  const runIdFetch = createLovableAiGatewayRunIdFetch(getLovableAiGatewayRunId(request));
  const provider = createOpenAI({
    baseURL: GATEWAY,
    apiKey,
    headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
    fetch: runIdFetch.fetch,
  });

  auth = { ...auth, context: clientContext(body.context) };
  const allowed = await permittedTools(auth);
  const instructions = `${BASE_SYSTEM}\n\nYour skills for this user (only claim what is listed as available):\n${skillPrompt(allowed)}`;
  const result = streamText({
    model: provider.responses(MODEL),
    instructions,
    messages: modelMessages,
    tools: makeTools(auth, allowed),
    onStepFinish: ({ toolCalls }) => { void auditTools(auth, (toolCalls ?? []).map((c) => c.toolName)); },
    stopWhen: stepCountIs(50),
    abortSignal: request.signal,
    providerOptions: {
      openai: {
        store: false,
        forceReasoning: true,
        reasoningEffort: "medium",
        reasoningSummary: "auto",
        include: ["reasoning.encrypted_content"],
      },
    },
  });

  return withLovableAiGatewayRunIdHeader(
    result.toUIMessageStreamResponse({
      sendReasoning: true,
      originalMessages: messages,
      onEnd: ({ messages: all }) => {
        void saveConversation(auth, all);
      },
    }),
    runIdFetch,
  );
}

async function latestImportedNavigation(auth: ChatAuth) {
  const client = db(auth.token);
  const { data: receipt, error: receiptError } = await client.from("screenshot_lead_imports").select("lead_rec_id,created_at").eq("company_id", auth.companyId).eq("user_id", auth.userId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (receiptError) return { ok: false as const, reason: "Latest screenshot import could not be checked" };
  if (!receipt) return { ok: false as const, reason: "No screenshot-imported lead was found for this user" };
  const { data: stop, error: stopError } = await client.from("daily_route_stops").select("*").eq("company_id", auth.companyId).eq("user_id", auth.userId).eq("lead_rec_id", receipt.lead_rec_id).order("route_date", { ascending: false }).limit(1).maybeSingle();
  if (stopError) return { ok: false as const, reason: "The imported lead's route could not be checked" };
  if (!stop) return { ok: false as const, reason: "Add the latest imported lead to your personal route before navigating" };
  const route = stop as DailyRouteStop;
  return { ok: true as const, stop: route, destination: route.address, customer: route.customer_name, urls: navigationUrls(route) };
}

/** Read-only Stormy tools the voice call may use, filtered by the user's permissions. Writes stay in the text chat's Confirm card. */
export const VOICE_TOOL_NAMES = ["checkHail", "stormSummary", "jobSummaries", "pipelineQuestion", "businessReport", "calendarAvailability", "trainingPaths", "stormResponsePlan", "listLeads", "findLead", "hailHistory", "operationsLookup", "marketingWorkspace", "prospectingPlan"] as const;
export async function voiceTools(auth: ChatAuth, emit?: (event: object) => void) {
  const allowed = await permittedTools(auth);
  const listLeadsTool = tool({
    description: "List this company's leads the user can see: name, status, rep, value, address.",
    inputSchema: z.object({}),
    execute: async () => ({ leads: (await loadRecords(auth)).leads.slice(0, 200).map((l) => ({ id: l.id, name: l.name, status: l.status, rep: l.rep, value: l.value, address: l.address })) }),
  });
  const all = { checkHail, stormSummary, listLeads: listLeadsTool, ...makeReadTools(auth) } as Record<string, { description?: string; inputSchema: z.ZodTypeAny; execute?: (input: never, opts: never) => unknown }>;
  const out: Record<string, { description: string; schema: z.ZodTypeAny; run: (input: unknown) => Promise<unknown> }> = {};
  for (const name of VOICE_TOOL_NAMES) {
    const t = all[name];
    if (!t?.execute || !allowed.has(name)) continue;
    const exec = t.execute as unknown as (input: unknown, opts: unknown) => unknown;
    out[name] = { description: t.description ?? name, schema: t.inputSchema, run: async (input) => { void auditTools(auth, [name]); return await exec(t.inputSchema.parse(input), { toolCallId: "voice", messages: [] }); } };
  }
  // Hands-free lead entry: drives the real Add lead form on screen; the form's own save path writes the record.
  if (emit && allowed.has("addLead")) {
    const schema = z.object({
      action: z.enum(["open", "fill", "save", "cancel"]).describe("open = show the empty Add lead form; fill = put the answers so far into it; save = press Save lead, ONLY after reading every field back and the person clearly says yes; cancel = close it"),
      name: z.string().optional(), street: z.string().optional().describe("Street only, e.g. 418 Cedar Ridge Dr"), city: z.string().optional(),
      state: z.string().optional().describe("Two-letter US state code"), zip: z.string().optional(),
      propertyType: z.enum(["Residential", "Commercial"]).optional(), source: z.string().optional(), value: z.number().optional(),
    });
    out["leadForm"] = {
      description: "Open the Leads page's Add lead form on the person's screen and fill it in from their spoken answers, then save it after they say yes.",
      schema,
      run: async (input) => {
        const { action, ...fields } = schema.parse(input);
        if (action === "save" && !(fields.name && fields.street && fields.city && fields.state)) return { ok: false, reason: "Name, street, city and state are required before saving. Ask for what is missing." };
        void auditTools(auth, ["leadForm:" + action]);
        emit({ type: "app.leadForm", action, fields });
        return { ok: true, action, shownOnScreen: true };
      },
    };
  }
  if (emit && allowed.has("prepareImportedLeadNavigation")) {
    out["prepareImportedLeadNavigation"] = {
      description: "Read the current user's most recent screenshot-imported lead and its saved personal-route destination. Emits a preview only. Read the exact destination back and ask for confirmation before using confirmImportedLeadNavigation.",
      schema: z.object({}),
      run: async () => {
        const latest = await latestImportedNavigation(auth);
        if (!latest.ok) return latest;
        const token = crypto.randomUUID();
        emit({ type: "app.navigationPreview", token, destination: latest.destination, customer: latest.customer, ...latest.urls });
        void auditTools(auth, ["prepareImportedLeadNavigation"]);
        return { ok: true, token, destination: latest.destination, customer: latest.customer, providers: ["google", "waze"], confirmationRequired: true };
      },
    };
  }
  if (emit && allowed.has("confirmImportedLeadNavigation")) {
    const schema = z.object({ token: z.string().uuid(), destination: z.string().min(1).max(300), provider: z.enum(["google", "waze"]) });
    out["confirmImportedLeadNavigation"] = {
      description: "Open the previously previewed latest-imported-lead destination only after the user clearly confirms. Requires the unchanged preview token and exact destination.",
      schema,
      run: async (input) => {
        const confirmed = schema.parse(input);
        const latest = await latestImportedNavigation(auth);
        if (!latest.ok) return latest;
        if (latest.destination !== confirmed.destination) return { ok: false, reason: "Destination changed; prepare a fresh preview and read it back again" };
        void auditTools(auth, ["confirmImportedLeadNavigation"]);
        emit({ type: "app.navigate", token: confirmed.token, provider: confirmed.provider, destination: latest.destination });
        return { ok: true, provider: confirmed.provider, destination: latest.destination, navigationRequested: true };
      },
    };
  }
  if (emit && allowed.has("openLead")) {
    const schema = z.object({ leadId: z.string(), section: z.enum(["details", "measurements"]).optional() });
    out["openLead"] = {
      description: "Open a lead's full detail page on the person's screen. Needs an id from findLead.",
      schema,
      run: async (input) => {
        const { leadId, section } = schema.parse(input);
        const { leads } = await loadRecords(auth);
        const lead = leads.find((l) => l.id === leadId);
        if (!lead) return { ok: false, reason: "No lead with that id that this user can see. Call findLead first." };
        void auditTools(auth, ["openLead"]);
        emit({ type: "app.openLead", leadId, section: section ?? "details" });
        return { ok: true, opened: lead.name, address: lead.address };
      },
    };
  }
  return { tools: out, skills: skillPrompt(allowed) };
}
export const STORMY_VOICE_SYSTEM = BASE_SYSTEM;

import { composeAddress, normalizeState, type PropertyType } from "@/lib/lead-address";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { mergePhotoNames } from "@/lib/proposal-facts";
import { savedHomeBase } from "@/components/app/StormWatch";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithToolCalls, type UIMessage } from "ai";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, Mic, Paperclip, Square, Trash2, X } from "lucide-react";
import { createParser } from "eventsource-parser";
import { recordWav } from "@/lib/record-wav";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { StormyVoice } from "@/components/app/StormyVoice";
import { useQuery } from '@tanstack/react-query';
import { getAccountControls } from '@/lib/platform-admin.functions';

async function authHeaders(companyId: string): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  return { Authorization: `Bearer ${data.session?.access_token ?? ""}`, "X-Company-Id": companyId };
}
import { useCrm } from "@/components/app/CrmContext";
import { markerFor } from "@/lib/storm-watch";
import { Conversation, ConversationContent, ConversationEmptyState, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { PromptInput, PromptInputTextarea, PromptInputFooter, PromptInputSubmit, PromptInputButton, PromptInputHeader, PromptInputTools, usePromptInputAttachments, PromptInputProvider, usePromptInputController } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Tool, ToolContent, ToolHeader, ToolInput, ToolOutput } from "@/components/ai-elements/tool";
import { StormyAvatarImg } from "@/components/app/StormyAvatarContext";
import { WRITE_TOOLS } from "@/lib/stormy-skills";
import { findDuplicateLead } from "@/lib/stormy-leads";
import { addTask as addTaskRule, completeTask as completeTaskRule, recordPayout } from "@/lib/stormy-finance";
import type { Json } from "@/integrations/supabase/types";
import { measureRoof } from "@/lib/measure.functions";
import { useServerFn } from "@tanstack/react-start";
import { getSupplementEvidence, stormyMacyStatus, stormyStartMacy } from "@/lib/macy.functions";
import { resolveSupplementRequest, supplementConfirmText, supplementTargets, type SupRow } from "@/lib/supplement-evidence";
import { conflicts, validAppointment } from "@/lib/stormy-insights";
import { isTrustedStormyLink } from "@/lib/stormy-links";
import { usePerms } from "@/lib/dash-role";
import { canManageVendors, VENDOR_MANAGEMENT_PATHS } from "@/lib/permissions";
import { createAppointment } from "@/lib/appointments";
import { appointmentCategories } from "@/components/app/AppointmentEditor";

const stormyLinkSafety = {
  enabled: true,
  onLinkCheck: (href: string) => isTrustedStormyLink(href, window.location.origin),
};

/** Parts arrive as a wide union; this view only needs a few common fields. */
type AnyPart = { type: string; text?: string; filename?: string; mediaType?: string; state?: string; input?: unknown; output?: unknown; errorText?: string; toolName?: string };

/** Where the user dropped Stormy's button (viewport px, top-left). */
const STORMY_POS_KEY = "stormbuddy-stormy-pos";
const STORMY_BTN = 80; // h-20 w-20
const STORMY_GAP = 12;

const clamp = (v: number, min: number, max: number) => (max < min ? min : Math.min(max, Math.max(min, v)));

function readStormyPos(): { x: number; y: number } | null {
  try {
    const raw = localStorage.getItem(STORMY_POS_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as { x?: unknown; y?: unknown };
    if (typeof p.x === "number" && typeof p.y === "number") return { x: p.x, y: p.y };
  } catch {
    /* ignore a bad saved value */
  }
  return null;
}

const SUGGESTIONS = [
  "Which jobs are blocked and what's the next step?",
  "Which follow-ups are due this week?",
  "How much money are we making this month?",
  "What tasks are open?",
  "When am I free tomorrow for a 1-hour inspection?",
  "What training should I start with?",
];

const TOOL_TITLES: Record<string, string> = {
  checkHail: "Checking the storm reports",
  findLead: "Searching your leads",
  openLead: "Opening the lead",
  updateLead: "Updating the lead",
  addLeadNote: "Saving a note on the lead",
  measureRoofForLead: "Running the roof measurement",
  hailHistory: "Pulling radar hail history",
  operationsLookup: "Reading crews, schedules & materials",
  stormSummary: "Reading the weather tool",
  listLeads: "Looking at your leads",
  addLead: "Adding the lead",
  addJob: "Creating the job",
  openPage: "Opening that page",
  addAppointment: "Putting it on the calendar",
  companyReport: "Running the numbers",
  createProposal: "Writing the proposal",
  gatherProposalFacts: "Pulling the lead, photos and hail history",
  handoffToMacy: "Preparing your supplement",
  jobSummaries: "Reading your jobs",
  pipelineQuestion: "Counting your pipeline",
  businessReport: "Running the numbers",
  financeReport: "Reading the company books",
  recordPayroll: "Recording the payout in the ledger",
  listTasks: "Reading the task list",
  addTask: "Adding the task",
  completeTask: "Closing the task",
  calendarAvailability: "Checking the calendar",
  trainingPaths: "Finding the right training",
  rescheduleAppointment: "Moving the appointment",
};

const friendly = (name?: string) => (name && TOOL_TITLES[name]) || "Using a tool";

function photosIn(messages: UIMessage[]) {
  const names: string[] = [];
  for (const m of messages) {
    for (const p of m.parts as unknown as AnyPart[]) {
      if (p.type === "file" && (p.mediaType ?? "").startsWith("image")) names.push(p.filename ?? "photo");
    }
  }
  return names;
}

export function Stormy() {
 const companyId=useCompany().active.companyId;
 const {data}=useQuery({queryKey:['account-controls',companyId],queryFn:()=>getAccountControls({data:{companyId}}),refetchInterval:15000});
 return data?.stormy_enabled&&data.ai_enabled&&data.account_enabled?<EnabledStormy/>:null;
}
function EnabledStormy() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const crm = useCrm();
  const { active: activeCo, userId } = useCompany();
  const ownerVendorManagement = canManageVendors(usePerms());
  const companyId = activeCo.companyId;
  const crmRef = useRef(crm);
  const [pending, setPending] = useState<{ text: string; resolve: (ok: boolean) => void } | null>(null);
  const handled = useRef(new Map<string, unknown>());
  const runMeasure = useServerFn(measureRoof);
  const askConfirm = (text: string) => new Promise<boolean>((resolve) => { setOpen(true); setPending({ text, resolve }); });
  crmRef.current = crm;

  const { messages, sendMessage, status, error, stop, setMessages, addToolOutput } = useChat({
    id: "buddy",
    transport: new DefaultChatTransport({ api: "/api/chat", headers: () => authHeaders(companyId), body: () => { const home = savedHomeBase(); return { context: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", ...(home ? { home } : {}) } }; } }),
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
    async onToolCall({ toolCall }) {
      if (toolCall.dynamic) return;
      const input = (toolCall.input ?? {}) as { name?: string; address?: string; customer?: string; page?: string; body?: string; summary?: string; leadId?: string; source?: string; stage?: string };
      const text = (v?: string) => (typeof v === "string" ? v.trim() : "");
      const id = toolCall.toolCallId;
      // Idempotent: a tool call that already ran (retry/re-render) returns its first result and never runs twice.
      if (handled.current.has(id)) { addToolOutput({ tool: toolCall.toolName, toolCallId: id, output: handled.current.get(id) }); return; }
      const done = (output: unknown) => { handled.current.set(id, output); addToolOutput({ tool: toolCall.toolName, toolCallId: id, output }); };

      if (toolCall.toolName === "addLead") {
        const li = toolCall.input as { name?: string; street?: string; city?: string; state?: string; zip?: string };
        const dup = findDuplicateLead(crmRef.current.leads, text(li.name), composeAddress({ street: text(li.street), city: text(li.city), state: normalizeState(text(li.state)), zip: text(li.zip) }));
        if (dup) { done({ ok: false, duplicate: { id: dup.id, name: dup.name, address: dup.address }, reason: "A lead already exists at this address. Nothing was created. Offer to open it with openLead." }); return; }
      }

      // Anything that changes records waits for the person to press Confirm.
      if (WRITE_TOOLS.has(toolCall.toolName)) {
        const inp = input as Record<string, string | undefined>;
        const ev = toolCall.toolName === "rescheduleAppointment" ? crmRef.current.events.find((e) => e.id === inp["id"]) : undefined;
        const summary =
          toolCall.toolName === "addAppointment" ? `Book "${text(inp["title"])}" for ${crmRef.current.leads.find((lead) => lead.id === inp["leadId"])?.name ?? "the selected lead"} on ${text(inp["date"])} at ${text(inp["time"])}?`
          : toolCall.toolName === "rescheduleAppointment" ? `Move "${ev?.title ?? inp["id"]}" from ${ev ? `${ev.date} ${ev.time}` : "?"} to ${text(inp["date"])} at ${text(inp["time"])}?`
          : toolCall.toolName === "addLead" ? `Add lead ${text(inp["name"])} at ${[text(inp["street"]), text(inp["city"]), [text(inp["state"]), text(inp["zip"])].filter(Boolean).join(" ")].filter(Boolean).join(", ")}?`
          : toolCall.toolName === "updateLead" ? `Update ${crmRef.current.leads.find((l) => l.id === inp["leadId"])?.name ?? inp["leadId"]}: ${Object.entries(inp).filter(([k, v]) => k !== "leadId" && v !== undefined && v !== "").map(([k, v]) => `${k} → ${v}`).join(", ")}?`
          : toolCall.toolName === "measureRoofForLead" ? `Run a roof measurement for ${crmRef.current.leads.find((l) => l.id === inp["leadId"])?.name ?? "this lead"} at ${text(inp["address"])}? It uses the company's included measurement allowance and saves the result to the lead. An active CRM subscription or authorized owner-internal demo grant is verified first.`
          : toolCall.toolName === "addJob" ? `Create a job at ${text(inp["address"])}?`
          : toolCall.toolName === "startMacyAnalysis" ? supplementConfirmText(text(inp["label"]) || text(inp["supplementId"]), (inp as Record<string, unknown>)["includeMeasurements"] === true)
          : toolCall.toolName === "recordPayroll" ? `Record a ${Number(inp["amount"] ?? 0).toLocaleString("en-US", { style: "currency", currency: "USD" })} payout to ${text(inp["payee"])}${inp["memo"] ? ` (${text(inp["memo"])})` : ""} in the Accounting ledger? It is marked Scheduled — no money is sent.`
          : toolCall.toolName === "addTask" ? `Add task "${text(inp["title"])}"${inp["assignee"] ? ` for ${text(inp["assignee"])}` : ""}${inp["due"] ? ` due ${text(inp["due"])}` : ""}?`
          : toolCall.toolName === "completeTask" ? `Mark task "${text(inp["title"]) || text(inp["id"])}" done?`
          : "Make this change?";
        if (!(await askConfirm(summary))) { done({ ok: false, declined: true, reason: "The user declined. Nothing was changed." }); return; }
      }

      if (toolCall.toolName === "recordPayroll" || toolCall.toolName === "addTask" || toolCall.toolName === "completeTask") {
        const kind = toolCall.toolName === "recordPayroll" ? "books" : "tasks";
        const who = activeCo.role === "owner" ? "Owner" : `${activeCo.role} user`;
        const at = new Date().toISOString().slice(0, 16).replace("T", " ");
        const { data: row, error: readErr } = await supabase.from("company_records").select("data").eq("company_id", companyId).eq("kind", kind).maybeSingle();
        if (readErr) { done({ ok: false, reason: "You don't have access to that part of the company records." }); return; }
        const i = input as Record<string, unknown>;
        let next: unknown; let result: Record<string, unknown>;
        if (toolCall.toolName === "recordPayroll") {
          const r = recordPayout(row?.data ?? null, { payee: String(i["payee"] ?? ""), amount: Number(i["amount"]), payeeType: (i["payeeType"] as never) ?? "vendor", memo: i["memo"] as string | undefined, date: (i["date"] as string) || new Date().toISOString().slice(0, 10), jobId: i["jobId"] as string | undefined }, id, who, at, i["allowDuplicate"] === true);
          if (!r.ok) { done(r); return; }
          next = r.ledger; result = { ok: true, expenseId: r.expenseId, payableId: r.payableId, status: "Scheduled — not paid", moneySent: false, page: "/dashboard/accounting" };
        } else if (toolCall.toolName === "addTask") {
          const r = addTaskRule(row?.data ?? null, { title: String(i["title"] ?? ""), assignee: i["assignee"] as string | undefined, due: i["due"] as string | undefined }, id, who, at);
          if (!r.ok) { done(r); return; }
          next = r.list; result = { ok: true, taskId: r.id };
        } else {
          const r = completeTaskRule(row?.data ?? null, String(i["id"] ?? ""), at);
          if (!r.ok) { done(r); return; }
          next = r.list; result = { ok: true, done: i["id"] };
        }
        const { error: saveErr } = await supabase.from("company_records").upsert({ company_id: companyId, kind, data: next as NonNullable<Json>, updated_at: new Date().toISOString(), updated_by: userId });
        if (saveErr) { done({ ok: false, reason: "Not saved — your role can't change these records, or the connection dropped." }); return; }
        toast.success(toolCall.toolName === "recordPayroll" ? "Payout recorded in the ledger (not sent)" : "Task list updated");
        done(result);
        return;
      }

      if (toolCall.toolName === "listLeads") {
        done(crmRef.current.leads.map((l) => ({ name: l.name, address: l.address, status: l.status, rep: l.rep, value: l.value, marker: markerFor(l) })));
        return;
      }

      if (toolCall.toolName === "addLead") {
        const li = toolCall.input as { name?: string; street?: string; city?: string; state?: string; zip?: string; propertyType?: string; source?: string; value?: number };
        const name = text(li.name), street = text(li.street), city = text(li.city), zip = text(li.zip);
        const state = normalizeState(text(li.state));
        if (!name || !street || !city || !state) { done({ ok: false, reason: "Missing name, street, city or state. Ask the person for it." }); return; }
        const address = composeAddress({ street, city, state, zip });
        const leadId = `L-${Date.now()}`;
        const propertyType: PropertyType = li.propertyType === "Commercial" ? "Commercial" : "Residential";
        crmRef.current.setLeads((prev) => [{ id: leadId, name, address, city, state, zip, propertyType, source: text(li.source) || "Stormy", status: "New", value: Number(li.value) > 0 ? Number(li.value) : 0, rep: "Unassigned", created: new Date().toISOString().slice(0, 10) }, ...prev]);
        toast.success(`${name} added as a new lead`);
        setTimeout(() => navigate({ to: "/dashboard/leads/$leadId", params: { leadId } }), 600);
        done({ ok: true, id: leadId, name, address, propertyType, opened: true });
        return;
      }

      if (toolCall.toolName === "addJob") {
        const jobId = `J-${Date.now().toString().slice(-4)}`;
        crmRef.current.setJobs((prev) => [{ id: jobId, customer: text(input.customer) || "New customer", address: text(input.address), type: text(input.stage) || "Full re-roof", stage: 0, crew: "Unassigned", value: 0, start: "TBD" }, ...prev]);
        toast.success(`Job ${jobId} created`);
        done({ ok: true, id: jobId, address: text(input.address) });
        return;
      }

      if (toolCall.toolName === "openLeadReport") {
        const ri = toolCall.input as { report?: string; address?: string };
        const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");
        const want = norm(text(ri.address).split(",")[0] ?? "");
        const lead = want ? crmRef.current.leads.find((l) => norm(l.address).includes(want) || want.includes(norm(l.address.split(",")[0] ?? "x"))) : undefined;
        if (!lead) {
          if (ri.report === "measurements") navigate({ to: "/dashboard/measurements", search: { q: text(ri.address) } });
          done({ ok: false, reason: `No lead found at ${text(ri.address)}. Offer to create the lead first.` });
          return;
        }
        if (ri.report === "health_report") navigate({ to: "/dashboard/health-reports", search: { lead: lead.id, new: true } });
        else navigate({ to: "/dashboard/leads/$leadId", params: { leadId: lead.id }, search: { measurements: true } });
        done({ ok: true, opened: ri.report, lead: lead.name, address: lead.address });
        return;
      }

      if (toolCall.toolName === "openLead") {
        const oi = input as { leadId?: string; section?: string };
        const lead = crmRef.current.leads.find((l) => l.id === text(oi.leadId));
        if (!lead) { done({ ok: false, reason: "That lead isn't in this company or you can't see it. Use findLead first." }); return; }
        navigate({ to: "/dashboard/leads/$leadId", params: { leadId: lead.id }, search: oi.section === "measurements" ? { measurements: true } : {} } as never);
        done({ ok: true, opened: lead.name, address: lead.address, id: lead.id });
        return;
      }

      if (toolCall.toolName === "updateLead") {
        const { leadId, ...patch } = input as Record<string, unknown> & { leadId?: string };
        const lead = crmRef.current.leads.find((l) => l.id === text(leadId));
        if (!lead) { done({ ok: false, reason: "No lead with that id that you can see." }); return; }
        const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined && v !== ""));
        if (!Object.keys(clean).length) { done({ ok: false, reason: "Nothing to change." }); return; }
        crmRef.current.setLeads((prev) => prev.map((l) => (l.id === lead.id ? { ...l, ...clean } : l)));
        toast.success(`${lead.name} updated`);
        done({ ok: true, id: lead.id, changed: clean });
        return;
      }

      if (toolCall.toolName === "addLeadNote") {
        const ni = input as { leadId?: string; text?: string };
        const lead = crmRef.current.leads.find((l) => l.id === text(ni.leadId));
        if (!lead || !text(ni.text)) { done({ ok: false, reason: lead ? "Empty note." : "No lead with that id that you can see." }); return; }
        const note = { at: new Date().toISOString(), text: `Stormy: ${text(ni.text)}` };
        crmRef.current.setLeads((prev) => prev.map((l) => { if (l.id !== lead.id) return l; const x = l as typeof l & { noteLog?: { at: string; text: string }[]; notes?: string }; return { ...x, noteLog: [...(x.noteLog ?? (x.notes ? [{ at: "", text: x.notes }] : [])), note] }; }));
        done({ ok: true, savedToLead: lead.id });
        return;
      }

      if (toolCall.toolName === "measureRoofForLead") {
        const mi = input as { leadId?: string; address?: string };
        const lead = crmRef.current.leads.find((l) => l.id === text(mi.leadId));
        if (!lead) { done({ ok: false, reason: "No lead with that id that you can see." }); return; }
        toast.message("Measuring the roof…");
        try {
          const r = await runMeasure({ data: { companyId, leadRecId: lead.id, address: text(mi.address) || lead.address } }) as Record<string, unknown>;
          const ok = r["status"] === "done";
          if (ok) toast.success(`Roof measured: ${r["squares_waste"]} squares with waste`); else toast.error(String(r["message"] ?? "No roof data"));
          done({ ok, savedToLead: lead.id, status: r["status"], message: r["message"], roofSqft: r["sqft"], squares: r["squares"], squaresWithWaste: r["squares_waste"], wastePct: r["waste_pct"], pitchDegrees: r["pitch_degrees"], facets: r["facets"], imageryDate: r["imagery_date"], solarAvailable: !!r["solar"],
            note: ok ? "Saved to the lead. Estimates from Google roof data; verify on site. Siding/walls/roof lines/solar estimates are in the lead's More measurements panel." : "Nothing measured. Offer to trace the roof by hand on the lead's measurements screen." });
        } catch (e) { const reason = e instanceof Error ? e.message : "The measurement failed."; toast.error(reason); done({ ok: false, reason, retryable: !/permission|limit|connected/i.test(reason) }); }
        return;
      }

      if (toolCall.toolName === "openEstimate") {
        const leadId = text((input as { leadId?: string }).leadId);
        const lead = crmRef.current.leads.find((item) => item.id === leadId);
        if (!lead) { done({ ok: false, reason: "That lead is not available in your current access." }); return; }
        navigate({ to: "/dashboard/estimates", search: { new: true, lead: lead.id } });
        done({ ok: true, opened: "guided_estimate", leadId: lead.id, customer: lead.name, address: lead.address, note: "The shared checklist is open with authorized lead data. Ask only for missing facts; a person must save, explicitly complete review, and separately choose proposal conversion." });
        return;
      }

      if (toolCall.toolName === "openPage") {
        const destination = text(input.page);
        if ((VENDOR_MANAGEMENT_PATHS as readonly string[]).includes(destination) && !ownerVendorManagement) {
          done({ ok: false, reason: "Only the company owner can add, edit, approve, pay, invite or assign crews and vendors. No management page was opened." });
          return;
        }
        navigate({ to: destination as "/dashboard" });
        done({ ok: true, opened: destination });
        return;
      }

      if (toolCall.toolName === "macyStatus") {
        try { done({ ok: true, ...(await stormyMacyStatus({ data: { companyId, query: text((input as { query?: string }).query) || undefined } })) }); }
        catch (e) { done({ ok: false, reason: e instanceof Error ? e.message : "Couldn't read supplements." }); }
        return;
      }

      if (toolCall.toolName === "startMacyAnalysis") {
        const sid = text((input as { supplementId?: string }).supplementId);
        toast.message("Analyzing the supplement… this can take a minute.");
        try {
          const r = await stormyStartMacy({ data: { supplementId: sid, includeMeasurements: (input as { includeMeasurements?: boolean }).includeMeasurements === true } });
          if (r.ok) toast.success("Analysis finished. Review each line on the Supplements page."); else toast.error(r.reason);
          done(r);
        } catch (e) { const reason = e instanceof Error ? e.message : "Macy couldn't start."; toast.error(reason); done({ ok: false, reason }); }
        return;
      }

      if (toolCall.toolName === "handoffToMacy") {
        const q = text((input as { query?: string }).query);
        const { leads: ls, jobs: js } = crmRef.current;
        const safe = "A person reviews, approves and submits any supplement; nothing was created, analyzed, paid, submitted or sent to an adjuster.";
        try {
          if (!q) { done({ ok: false, needsSelection: true, reason: "Ask which job, customer, address or supplement order number this is for. Nothing was opened." }); return; }
          const targets = supplementTargets(q, js, ls);
          const one = targets.length === 1 ? targets[0] : undefined;
          const found = targets.length > 1 ? { supplements: [] } : await stormyMacyStatus({ data: one ? { companyId, jobRecIds: one.recIds } : { companyId, query: q } });
          const rows: SupRow[] = found.supplements.map((x) => ({ id: x.id, orderNo: x.orderNo, customer: x.customer, address: x.address, status: x.status, jobRecId: x.jobRecId, items: x.items, paid: x.paid }));
          const r = resolveSupplementRequest(targets, rows);
          if (r.kind === "none") { done({ ok: false, reason: "No job, lead or supplement this user can see matches that. Ask for the customer, address or job number. Nothing was opened." }); return; }
          if (r.kind === "ambiguous") {
            done({ ok: false, needsSelection: true, reason: "More than one match. Ask the user to pick one; nothing was opened.",
              jobs: r.targets.map((t) => ({ id: t.primaryId, customer: t.customer, address: t.address })),
              supplements: r.supplements.map((x) => ({ id: x.id, orderNo: x.orderNo, customer: x.customer, address: x.address, status: x.status })) });
            return;
          }
          if (r.kind === "new") {
            navigate({ to: "/dashboard/supplements", search: { start: r.target.primaryId } } as never);
            done({ ok: true, opened: "Stormy Supplements", needsNewDraft: true, context: { customer: r.target.customer, address: r.target.address },
              note: `There is no open supplement for this job. The page shows a Start supplement draft button the user must press themselves. ${safe}` });
            return;
          }
          navigate({ to: "/dashboard/supplements", search: { id: r.supplement.id } } as never);
          const ev = await getSupplementEvidence({ data: { supplementId: r.supplement.id } }).catch(() => null);
          done({
            ok: true, opened: "Stormy Supplements (existing supplement reopened)", supplementId: r.supplement.id, orderNo: r.supplement.orderNo,
            customer: r.supplement.customer, address: r.supplement.address, status: r.supplement.status, canStartAnalysis: r.canAnalyze, why: r.why,
            savedEvidence: ev ? ev.items.map((i) => ({ label: i.label, source: i.source, limitation: i.limitation, contentsExamined: false, canBeSentAsText: i.sendable })) : "Saved evidence could not be checked.",
            savedMeasurementsAvailable: Boolean(ev?.items.some((i) => i.kind === "measurement" || i.kind === "field_upload")),
            missing: ev?.missing ?? [], evidenceLink: ev?.linkNote ?? "",
            note: `Powered by Macy specialist analysis. ${safe}`,
          });
        } catch (e) { done({ ok: false, reason: e instanceof Error ? e.message : "Couldn't prepare the supplement." }); }
        return;
      }

      if (toolCall.toolName === "rescheduleAppointment") {
        const inp = input as { id?: string; date?: string; time?: string };
        const ev = crmRef.current.events.find((e) => e.id === text(inp.id));
        const errs = validAppointment({ title: ev?.title ?? "", date: text(inp.date), time: text(inp.time) });
        if (!ev) { done({ ok: false, reason: "I couldn't find that appointment, or you can't see it." }); return; }
        if (errs.length) { done({ ok: false, reason: `Need a valid ${errs.join(", ")}.` }); return; }
        const clash = conflicts(crmRef.current.events, text(inp.date), text(inp.time), 60, ev.id);
        const updated = { ...ev, date: text(inp.date), time: text(inp.time) };
        const saved = await crmRef.current.saveRecord("appointments", ev.id, updated);
        if (!saved) { done({ ok: false, reason: "The appointment change was not saved. Reconnect and try again." }); return; }
        crmRef.current.setEvents((prev) => prev.map((e) => (e.id === ev.id ? updated : e)));
        toast.success(`${ev.title} moved to ${text(inp.date)} at ${text(inp.time)}`);
        done({ ok: true, id: ev.id, date: text(inp.date), time: text(inp.time), overlapsWith: clash.map((c) => c.title) });
        return;
      }

      if (toolCall.toolName === "addAppointment") {
        const inp = input as { title?: string; leadId?: string; date?: string; time?: string; category?: string };
        const title = text(inp.title);
        const date = text(inp.date);
        const time = text(inp.time);
        const lead = crmRef.current.leads.find((item) => item.id === text(inp.leadId));
        if (!lead) { done({ ok: false, reason: "Choose an exact authorized lead with findLead first. No appointment was created." }); return; }
        if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !time) {
          done({ ok: false, reason: "Need a title, a date (yyyy-mm-dd) and a time before I can put it on the calendar." });
          return;
        }
        const clash = conflicts(crmRef.current.events, date, time);
        const id = `E-${Date.now().toString().slice(-6)}`;
        const requestedCategory = text(inp.category);
        const category = appointmentCategories.includes(requestedCategory) ? requestedCategory : "Other";
        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
        const appointment = { ...createAppointment({ id, lead, date, time, category, ...(timeZone ? { timeZone } : {}) }), title };
        const saved = await crmRef.current.saveRecord("appointments", id, appointment);
        if (!saved) { done({ ok: false, reason: "The appointment was not saved. Reconnect and try again." }); return; }
        crmRef.current.setEvents((prev) => [...prev, appointment]);
        toast.success(`${title} added to the calendar for ${lead.name} on ${date} at ${time}`);
        done({ ok: true, id, leadId: lead.id, client: lead.name, title, date, time, overlapsWith: clash.map((c) => c.title) });
        return;
      }

      if (toolCall.toolName === "companyReport") {
        const inp = input as { topic?: string; month?: string };
        const month = text(inp.month) || new Date().toISOString().slice(0, 7);
        const { leads: ls, jobs: js, events: ev } = crmRef.current;
        const monthLeads = ls.filter((l) => l.created?.startsWith(month));
        const activeJobs = js.filter((j) => j.stage < 5);
        const doneJobs = js.filter((j) => j.stage === 5);
        const monthEvents = ev.filter((e) => e.date.startsWith(month));
        done({
          ok: true,
          topic: text(inp.topic) || "overview",
          month,
          newLeadsThisMonth: monthLeads.length,
          totalLeads: ls.length,
          leadsByStatus: ls.reduce<Record<string, number>>((m, l) => { m[l.status] = (m[l.status] ?? 0) + 1; return m; }, {}),
          activeJobs: activeJobs.length,
          completedJobs: doneJobs.length,
          pipelineValue: activeJobs.reduce((s, j) => s + j.value, 0),
          completedValue: doneJobs.reduce((s, j) => s + j.value, 0),
          appointmentsThisMonth: monthEvents.length,
          upcomingAppointments: ev.slice(0, 8).map((e) => ({ title: e.title, client: e.client, date: e.date, time: e.time })),
          note: "Figures come from this company's current records.",
        });
        return;
      }

      if (toolCall.toolName === "createProposal") {
        let saved: string[] = [];
        const leadId = text(input.leadId);
        if (leadId) {
          const { data: ph } = await supabase.from("lead_photos").select("name").eq("company_id", companyId).eq("lead_rec_id", leadId).limit(60);
          saved = (ph ?? []).map((p) => p.name || "Photo");
        }
        const { data: linkedLead } = leadId ? await supabase.from("crm_records").select("rec_id").eq("company_id", companyId).eq("kind", "leads").eq("rec_id", leadId).maybeSingle() : { data: null };
        const photos = mergePhotoNames(photosIn(messagesRef.current), saved);
        if (!photos.length) {
          done({ ok: false, reason: "No photos on this lead or in the chat yet. Ask the roofer to add pictures of the roof and the damage, then try again." });
          return;
        }
        const { data, error: saveError } = await supabase
          .from("proposals")
          .insert({ company_id: companyId, address: text(input.address), customer: text(input.customer), lead_rec_id: linkedLead?.rec_id ?? null, summary: text(input.summary), body: text(input.body), photos })
          .select("id")
          .single();
        if (saveError) {
          done({ ok: false, reason: `Could not save the proposal: ${saveError.message}` });
          return;
        }
        toast.success("Proposal saved to Proposals");
        done({ ok: true, id: data.id, address: text(input.address), photosAttached: photos.length });
      }
    },
  });

  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const busy = status === "submitted" || status === "streaming";

  // Bring the saved conversation back when the app opens.
  useEffect(() => {
    let alive = true;
    authHeaders(companyId)
      .then((headers) => fetch("/api/chat", { headers }))
      .then((r) => (r.ok ? r.json() : { messages: [] }))
      .then((j: { messages?: UIMessage[] }) => {
        if (alive && Array.isArray(j.messages) && j.messages.length) setMessages(j.messages);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [setMessages, companyId]);

  // Other screens (the Stormy page) can open the chat with a question ready to go.
  useEffect(() => {
    const onAsk = (e: Event) => {
      const q = (e as CustomEvent<string>).detail;
      setOpen(true);
      if (typeof q === "string" && q.trim()) void sendMessage({ text: q.trim() });
    };
    window.addEventListener("stormy:ask", onAsk);
    return () => window.removeEventListener("stormy:ask", onAsk);
  }, [sendMessage]);

  const clearChat = async () => {
    setMessages([]);
    await fetch("/api/chat", { method: "DELETE", headers: await authHeaders(companyId) }).catch(() => {});
  };

  // Stormy's button can be dragged anywhere; the chat opens next to wherever it sits.
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [vp, setVp] = useState({ w: 1280, h: 800 });
  const dragRef = useRef<{ px: number; py: number; ox: number; oy: number; moved: boolean } | null>(null);
  const downRef = useRef<{ x: number; y: number } | null>(null);

  const savePos = (p: { x: number; y: number } | null) => {
    try {
      if (p) localStorage.setItem(STORMY_POS_KEY, JSON.stringify(p));
      else localStorage.removeItem(STORMY_POS_KEY);
    } catch {
      /* private mode: keep the position for this visit only */
    }
  };

  useEffect(() => {
    const sync = () => {
      setVp({ w: window.innerWidth, h: window.innerHeight });
      const saved = readStormyPos();
      if (saved) {
        const x = clamp(saved.x, 8, window.innerWidth - STORMY_BTN - 8);
        const y = clamp(saved.y, 8, window.innerHeight - STORMY_BTN - 8);
        if (x !== saved.x || y !== saved.y) savePos({ x, y });
        setPos({ x, y });
      }
    };
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  const onStormyPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    downRef.current = { x: e.clientX, y: e.clientY };
    dragRef.current = { px: e.clientX, py: e.clientY, ox: r.left, oy: r.top, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onStormyPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.px;
    const dy = e.clientY - d.py;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true;
    const next = {
      x: clamp(d.ox + dx, 8, vp.w - STORMY_BTN - 8),
      y: clamp(d.oy + dy, 8, vp.h - STORMY_BTN - 8),
    };
    setPos(next);
    savePos(next);
  };

  const onStormyPointerUp = () => {
    dragRef.current = null;
  };

  const onStormyKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 48 : 16;
    const deltas: Record<string, [number, number]> = {
      ArrowUp: [0, -step], ArrowDown: [0, step], ArrowLeft: [-step, 0], ArrowRight: [step, 0],
    };
    const d = deltas[e.key];
    if (!d) return;
    e.preventDefault();
    const base = pos ?? { x: vp.w - STORMY_BTN - 20, y: vp.h - STORMY_BTN - 80 };
    const next = { x: clamp(base.x + d[0], 8, vp.w - STORMY_BTN - 8), y: clamp(base.y + d[1], 8, vp.h - STORMY_BTN - 8) };
    setPos(next);
    savePos(next);
  };

  const btnStyle: CSSProperties | undefined = pos
    ? { left: pos.x, top: pos.y, right: "auto", bottom: "auto", touchAction: "none" }
    : { touchAction: "none" };

  const panelStyle: CSSProperties | undefined = (() => {
    if (!pos) return undefined;
    const w = Math.min(420, vp.w - 16);
    const h = Math.round(vp.h * 0.68);
    const left = clamp(pos.x + STORMY_BTN - w, 8, Math.max(8, vp.w - w - 8));
    let top = pos.y - STORMY_GAP - h;
    if (top < 8) top = pos.y + STORMY_BTN + STORMY_GAP;
    top = clamp(top, 8, Math.max(8, vp.h - h - 8));
    return { left, top, width: w, height: h, right: "auto", bottom: "auto" };
  })();

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          const d = downRef.current;
          downRef.current = null;
          // a press that travelled is the end of a drag, not a click
          if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
          setOpen((v) => !v);
        }}
        onPointerDown={onStormyPointerDown}
        onPointerMove={onStormyPointerMove}
        onPointerUp={onStormyPointerUp}
        onPointerCancel={onStormyPointerUp}
        onDoubleClick={() => {
          setPos(null);
          savePos(null);
        }}
        onKeyDown={onStormyKeyDown}
        aria-label={open ? "Close Stormy" : "Open Stormy"}
        title="Drag to move Stormy · double-click to put him back"
        style={btnStyle}
        className="fixed bottom-20 right-5 z-50 flex h-20 w-20 cursor-grab items-center justify-center rounded-full border border-border bg-card shadow-lg transition hover:scale-105 active:cursor-grabbing"
      >
        <StormyAvatarImg className="h-14 w-14" />
      </button>

      <section style={panelStyle} className={`fixed bottom-44 right-5 z-50 flex h-[68vh] w-[420px] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl ${open ? "flex" : "hidden"}`}>
        <header className="flex items-center gap-2 border-b border-border bg-muted/40 px-3 py-2">
          <StormyAvatarImg className="h-7 w-7" />
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-ink">Stormy</p>
            <p className="truncate text-[11px] text-muted-foreground">Storms, leads, jobs, calendar and reports</p>
          </div>
          <button type="button" onClick={clearChat} aria-label="Clear the chat" className="ml-auto rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"><Trash2 className="h-4 w-4" /></button>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close Stormy" className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"><X className="h-4 w-4" /></button>
        </header>

        <Conversation className="min-h-0 flex-1">
          <ConversationContent className="gap-4 p-3">
            {messages.length === 0 && (
              <ConversationEmptyState className="gap-3">
                <StormyAvatarImg className="h-14 w-14" />
                <p className="max-w-[26ch] text-sm text-muted-foreground">Ask about a storm hit, add a lead, or get a proposal going.</p>
                <div className="flex w-full flex-col gap-1.5">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} type="button" onClick={() => sendMessage({ text: s })} className="rounded-lg border border-border px-2.5 py-1.5 text-left text-xs text-foreground hover:bg-muted">
                      {s}
                    </button>
                  ))}
                </div>
              </ConversationEmptyState>
            )}

            {messages.map((m, mi) => (
              <Message key={`${m.id}-${mi}`} from={m.role}>
                <MessageContent>
                  {(m.parts as unknown as AnyPart[]).map((p, i) => {
                    const key = `${m.id}-${mi}-${i}`;
                    if (p.type === "text") {
                      if (!p.text) return null;
                      return m.role === "assistant" ? <MessageResponse key={key} linkSafety={stormyLinkSafety}>{p.text}</MessageResponse> : <span key={key} className="whitespace-pre-wrap text-sm text-secondary-foreground">{p.text}</span>;
                    }
                    if (p.type === "reasoning") return <p key={key} className="text-[11px] italic text-muted-foreground">Thinking…</p>;
                    if (p.type === "file") return <span key={key} className="w-fit rounded bg-muted px-2 py-1 text-[11px] text-muted-foreground">📷 {p.filename ?? "photo"}</span>;
                    if (p.type.startsWith("tool-")) {
                      const state = (p.state ?? "input-streaming") as never;
                      return (
                        <Tool key={key} defaultOpen={false} className="my-1">
                          <ToolHeader type={p.type as never} state={state} title={friendly(p.toolName ?? p.type.slice(5))} />
                          <ToolContent>
                            {p.input !== undefined && <ToolInput input={p.input} />}
                            {p.state === "output-available" && <ToolOutput output={p.output} errorText={undefined} />}
                            {p.state === "output-error" && <ToolOutput output={undefined} errorText={p.errorText ?? "The tool failed."} />}
                          </ToolContent>
                        </Tool>
                      );
                    }
                    return null;
                  })}
                </MessageContent>
              </Message>
            ))}

            {busy && !messages.some((m) => m.role === "assistant" && (m.parts as unknown as AnyPart[]).some((p) => p.type === "text" && p.text)) && (
              <Message from="assistant"><MessageContent><Shimmer className="text-sm">Thinking…</Shimmer></MessageContent></Message>
            )}
            {error && <p className="rounded bg-destructive/10 px-2 py-1 text-xs text-destructive">Stormy could not answer: {error.message}</p>}
          </ConversationContent>
          <ConversationScrollButton />
        </Conversation>

        {pending && (
          <div role="alertdialog" aria-label="Confirm Stormy action" className="border-t border-border bg-muted/50 p-3">
            <p className="text-sm font-medium text-foreground">{pending.text}</p>
            <p className="text-[11px] text-muted-foreground">Nothing changes until you confirm.</p>
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => { pending.resolve(true); setPending(null); }} className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">Confirm</button>
              <button type="button" onClick={() => { pending.resolve(false); setPending(null); }} className="rounded-md border border-border px-3 py-1.5 text-xs">Cancel</button>
            </div>
          </div>
        )}
        <StormyVoice compact />
        <Composer
          companyId={companyId}
          busy={busy}
          onSubmit={(text, files) => sendMessage({ text, files: files as never })}
          onStop={stop}
        />
      </section>
    </>
  );
}

function Composer(props: { companyId: string; busy: boolean; onSubmit: (text: string, files: unknown[]) => void; onStop: () => void }) {
  return <PromptInputProvider><ComposerInner {...props} /></PromptInputProvider>;
}

function ComposerInner({ companyId, busy, onSubmit, onStop }: { companyId: string; busy: boolean; onSubmit: (text: string, files: unknown[]) => void; onStop: () => void }) {
  return (
    <PromptInput
      accept="image/*"
      multiple
      maxFiles={6}
      className="rounded-none border-t border-border"
      onSubmit={(m) => {
        const text = m.text.trim();
        if (!text && !m.files.length) return;
        onSubmit(text, m.files);
      }}
    >
      <AttachmentStrip />
      <PromptInputTextarea placeholder="Ask Stormy to do something…" className="min-h-16 text-sm" />
      <PromptInputFooter className="justify-between">
        <PromptInputTools>
          <AttachButton />
        </PromptInputTools>
        <PromptInputSubmit {...(busy ? { status: "streaming" as const } : {})} onStop={onStop} />
      </PromptInputFooter>
    </PromptInput>
  );
}

function MicButton({ companyId }: { companyId: string }) {
  const { textInput } = usePromptInputController();
  const [state, setState] = useState<"idle" | "recording" | "working">("idle");
  const rec = useRef<Awaited<ReturnType<typeof recordWav>> | null>(null);
  const valueRef = useRef(textInput.value);
  valueRef.current = textInput.value;
  useEffect(() => () => rec.current?.cancel(), []);

  const toggle = async () => {
    if (state === "working") return;
    if (state === "idle") {
      try { rec.current = await recordWav(); setState("recording"); }
      catch { toast.error("Stormy can't use your microphone. Allow microphone access in your browser and try again."); }
      return;
    }
    setState("working");
    try {
      const file = await rec.current!.stop();
      rec.current = null;
      const form = new FormData(); form.append("file", file);
      const res = await fetch("/api/transcribe", { method: "POST", headers: await authHeaders(companyId), body: form });
      if (!res.ok || !res.body) {
        const msg = await res.json().then((j: { error?: string | { message?: string } }) => typeof j.error === "string" ? j.error : j.error?.message).catch(() => undefined);
        throw new Error(msg || (res.status === 429 ? "Too many voice requests — wait a minute and try again." : "Couldn't turn that recording into text."));
      }
      const before = valueRef.current ? valueRef.current.trimEnd() + " " : "";
      let text = "";
      let failed = "";
      const parser = createParser({ onEvent: (ev) => {
        if (ev.data === "[DONE]") return;
        try {
          const d = JSON.parse(ev.data) as { type?: string; delta?: string; text?: string; error?: { message?: string } };
          if (d.type === "transcript.text.delta" && d.delta) text += d.delta;
          else if (d.type === "transcript.text.done" && typeof d.text === "string") text = d.text;
          else if (d.error) failed = d.error.message ?? "Transcription failed";
          textInput.setInput(before + text);
        } catch { /* ignore keep-alives */ }
      } });
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) { const { done, value } = await reader.read(); if (done) break; parser.feed(value); }
      if (failed) throw new Error(failed);
      if (!text.trim()) toast.message("I didn't catch any words — try again a little closer to the mic.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Voice failed");
    } finally { setState("idle"); }
  };

  const label = state === "recording" ? "Stop and turn speech into text" : state === "working" ? "Writing out what you said…" : "Talk to Stormy";
  return (
    <PromptInputButton type="button" tooltip={label} aria-label={label} onClick={toggle} className={state === "recording" ? "animate-pulse bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}>
      {state === "recording" ? <Square className="h-4 w-4" /> : state === "working" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
    </PromptInputButton>
  );
}

function AttachButton() {
  const { openFileDialog } = usePromptInputAttachments();
  return (
    <PromptInputButton type="button" tooltip="Attach roof photos" onClick={openFileDialog} aria-label="Attach roof photos">
      <Paperclip className="h-4 w-4" />
    </PromptInputButton>
  );
}

function AttachmentStrip() {
  const { files, remove } = usePromptInputAttachments();
  if (!files.length) return null;
  return (
    <PromptInputHeader>
      {files.map((f) => (
        <span key={f.id} className="flex items-center gap-1 rounded bg-muted px-2 py-1 text-[11px] text-muted-foreground">
          📷 {f.filename ?? "photo"}
          <button type="button" onClick={() => remove(f.id)} aria-label={`Remove ${f.filename ?? "photo"}`} className="hover:text-foreground"><X className="h-3 w-3" /></button>
        </span>
      ))}
    </PromptInputHeader>
  );
}

import { createContext, useCallback, useContext, useEffect, useRef, useState, type Dispatch, type SetStateAction, type ReactNode } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { useCompany } from "@/lib/company";
import { leads as leadSeed, jobs as jobSeed, type Lead, type Job } from "@/lib/demo-data";
import { isSampleRecord } from "@/lib/crm-seed-filter";
import { clientProperties, calendarSeed, vendorSeed, type ClientProperty, type CalendarEvent, type PrivateVendor, type ClientMessage } from "@/lib/crm-demo";

export type CrmKind = "leads" | "jobs" | "customers" | "appointments" | "vendors" | "messages";
export interface RecordMeta { owner_id: string | null; assignees: string[] }

interface CrmState {
  leads: Lead[]; setLeads: Dispatch<SetStateAction<Lead[]>>;
  jobs: Job[]; setJobs: Dispatch<SetStateAction<Job[]>>;
  clients: ClientProperty[]; setClients: Dispatch<SetStateAction<ClientProperty[]>>;
  events: CalendarEvent[]; setEvents: Dispatch<SetStateAction<CalendarEvent[]>>;
  vendors: PrivateVendor[]; setVendors: Dispatch<SetStateAction<PrivateVendor[]>>;
  threads: Record<string, ClientMessage[]>; setThreads: Dispatch<SetStateAction<Record<string, ClientMessage[]>>>;
  /** Who owns / is assigned to each record, keyed "kind:id". */
  meta: Record<string, RecordMeta>;
  assign: (kind: CrmKind, id: string, change: Partial<RecordMeta>) => Promise<boolean>;
  /** Persist one record before a workflow announces success; the debounced saver skips it afterward. */
  saveRecord: (kind: CrmKind, id: string, value: unknown) => Promise<boolean>;
  deleteLead: (id: string) => Promise<boolean>;
  /** Adopt a lead already committed by an authenticated server workflow without inserting it twice. */
  adoptLead: (lead: Lead) => void;
  loaded: boolean;
}
const Context = createContext<CrmState | null>(null);
const sampleThreads: Record<string, ClientMessage[]> = {
  "L-1042": [{ id: "M-1", sender: "client", text: "Hi, could we schedule a roof inspection this week?" }, { id: "M-2", sender: "roofer", text: "Absolutely. We have a Tuesday morning opening." }],
  "L-1041": [{ id: "M-3", sender: "client", text: "Thanks for checking on our home after the storm." }],
};
type Rows = Record<CrmKind, Record<string, string>>; // kind -> id -> JSON of last saved data
const emptyRows = (): Rows => ({ leads: {}, jobs: {}, customers: {}, appointments: {}, vendors: {}, messages: {} });

/**
 * Each lead, job, customer, appointment, vendor and message thread is its own saved record with an owner,
 * so the database can limit people to their own / assigned / team records. Screens keep using simple arrays.
 */
export function CrmProvider({ children }: { children: ReactNode }) {
  const { active, userId } = useCompany();
  const companyId = active.companyId;
  const [leads, setLeads] = useState<Lead[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [clients, setClients] = useState<ClientProperty[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [vendors, setVendors] = useState<PrivateVendor[]>([]);
  const [threads, setThreads] = useState<Record<string, ClientMessage[]>>({});
  const [meta, setMeta] = useState<Record<string, RecordMeta>>({});
  const [loaded, setLoaded] = useState(false);
  const saved = useRef<Rows>(emptyRows());
  const loadedFor = useRef<string | null>(null);

  const load = useCallback(async () => {
    setLoaded(false); loadedFor.current = null;
    const { data, error } = await supabase.from("crm_records").select("kind, rec_id, data, owner_id, assignees").eq("company_id", companyId).neq("kind", "health_reports");
    if (error) { toast.error("Couldn't load your records"); return; }
    const rows = data ?? [];
    const snap = emptyRows(); const m: Record<string, RecordMeta> = {};
    const by: Record<string, unknown[]> = {};
    const th: Record<string, ClientMessage[]> = {};
    let hiddenSamples = 0;
    for (const r of rows) {
      const k = r.kind as CrmKind;
      // Real companies never see fictional sample records. They are skipped entirely (not put in the
      // save snapshot), so the saver will never delete them; cleanup needs an owner decision.
      if (!active.isSandbox && isSampleRecord(k, r.data)) { hiddenSamples++; continue; }
      snap[k][r.rec_id] = JSON.stringify(r.data);
      m[`${k}:${r.rec_id}`] = { owner_id: r.owner_id, assignees: r.assignees ?? [] };
      if (k === "messages") th[r.rec_id] = ((r.data as { list?: ClientMessage[] }).list) ?? [];
      else (by[k] ??= []).push(r.data);
    }
    let seed = false;
    if (rows.length === 0) {
      // Only explicitly provisioned partner sandboxes receive fictional records. Real companies start empty.
      const { data: demo } = await supabase.from("sandbox_users").select("user_id").eq("company_id", companyId).eq("user_id", userId).maybeSingle();
      if (demo) {
        const { count } = await supabase.from("crm_state").select("id", { count: "exact", head: true }).eq("id", companyId);
        seed = !count;
      }
    }
    if (hiddenSamples) console.info(`Hid ${hiddenSamples} built-in sample records from this live company.`);
    saved.current = snap;
    setMeta(m);
    setLeads(seed ? leadSeed : (by["leads"] as Lead[] | undefined) ?? []);
    setJobs(seed ? jobSeed : (by["jobs"] as Job[] | undefined) ?? []);
    setClients(seed ? clientProperties : (by["customers"] as ClientProperty[] | undefined) ?? []);
    setEvents(seed ? calendarSeed : (by["appointments"] as CalendarEvent[] | undefined) ?? []);
    setVendors(seed ? vendorSeed : (by["vendors"] as PrivateVendor[] | undefined) ?? []);
    setThreads(seed ? sampleThreads : th);
    loadedFor.current = companyId;
    setLoaded(true);
  }, [companyId, userId, active.isSandbox]);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!loaded || loadedFor.current !== companyId) return;
    const t = setTimeout(async () => {
      if (loadedFor.current !== companyId) return;
      if(!navigator.onLine){toast.error('Offline: changes are not saved. Keep this screen open; reconnect and save again.');return;}
      const current: Record<CrmKind, Record<string, unknown>> = {
        leads: Object.fromEntries(leads.map((x) => [x.id, x])), jobs: Object.fromEntries(jobs.map((x) => [x.id, x])),
        customers: Object.fromEntries(clients.map((x) => [x.id, x])), appointments: Object.fromEntries(events.map((x) => [x.id, x])),
        vendors: Object.fromEntries(vendors.map((x) => [x.id, x])),
        messages: Object.fromEntries(Object.entries(threads).map(([k, list]) => [k, { leadId: k, list }])),
      };
      let failed = false;
      for (const kind of Object.keys(current) as CrmKind[]) {
        const before = saved.current[kind];
        const changed = Object.entries(current[kind]).filter(([id, v]) => before[id] !== JSON.stringify(v));
        const removed = Object.keys(before).filter((id) => !(id in current[kind]));
        for (const [id, v] of changed) {
          const isNew = !(id in before);
          const q = isNew
            ? supabase.from("crm_records").insert({ company_id: companyId, kind, rec_id: id, data: v as NonNullable<Json> })
            : supabase.from("crm_records").update({ data: v as NonNullable<Json>, updated_at: new Date().toISOString() }).eq("company_id", companyId).eq("kind", kind).eq("rec_id", id);
          const { error } = await q;
          if (error) failed = true; else before[id] = JSON.stringify(v);
        }
        if (removed.length) {
          const { error, data } = await supabase.from("crm_records").delete().eq("company_id", companyId).eq("kind", kind).in("rec_id", removed).select("rec_id");
          if (error || (data ?? []).length < removed.length) failed = true;
          for (const r of data ?? []) delete before[r.rec_id];
        }
      }
      if (failed) { toast.error("Some changes were not saved. Keep this screen open and check your connection and permissions."); }
    }, 600);
    return () => clearTimeout(t);
  }, [loaded, companyId, leads, jobs, clients, events, vendors, threads, load]);

  const saveRecord = useCallback(async (kind: CrmKind, id: string, value: unknown) => {
    if (!loaded || loadedFor.current !== companyId || !navigator.onLine) {
      toast.error("This change was not saved. Reconnect and try again.");
      return false;
    }
    const before = saved.current[kind];
    const isNew = !(id in before);
    const query = isNew
      ? supabase.from("crm_records").insert({ company_id: companyId, kind, rec_id: id, data: value as NonNullable<Json> })
      : supabase.from("crm_records").update({ data: value as NonNullable<Json>, updated_at: new Date().toISOString() }).eq("company_id", companyId).eq("kind", kind).eq("rec_id", id);
    const { error, data } = await query.select("rec_id");
    if (error || !data?.some((row) => row.rec_id === id)) { toast.error("This change was not saved. Check your connection and permissions."); return false; }
    before[id] = JSON.stringify(value);
    return true;
  }, [companyId, loaded]);

  const deleteLead = useCallback(async (id: string) => {
    if (!loaded || loadedFor.current !== companyId || !navigator.onLine) return false;
    const { error, data } = await supabase.from("crm_records").delete()
      .eq("company_id", companyId).eq("kind", "leads").eq("rec_id", id).select("rec_id");
    if (error || !data?.some((row) => row.rec_id === id)) return false;
    delete saved.current.leads[id];
    setLeads((current) => current.filter((lead) => lead.id !== id));
    setMeta((current) => {
      const next = { ...current };
      delete next[`leads:${id}`];
      return next;
    });
    return true;
  }, [companyId, loaded]);

  const adoptLead = useCallback((lead: Lead) => {
    saved.current.leads[lead.id] = JSON.stringify(lead);
    setMeta((current) => ({ ...current, [`leads:${lead.id}`]: current[`leads:${lead.id}`] ?? { owner_id: userId, assignees: [] } }));
    setLeads((current) => current.some((item) => item.id === lead.id) ? current.map((item) => item.id === lead.id ? lead : item) : [lead, ...current]);
  }, [userId]);

  const assign = useCallback(async (kind: CrmKind, id: string, change: Partial<RecordMeta>) => {
    const { error, data } = await supabase.from("crm_records").update(change).eq("company_id", companyId).eq("kind", kind).eq("rec_id", id).select("rec_id");
    if (error || !data?.length) { toast.error("You can't reassign this record."); return false; }
    setMeta((m) => ({ ...m, [`${kind}:${id}`]: { ...(m[`${kind}:${id}`] ?? { owner_id: null, assignees: [] }), ...change } }));
    return true;
  }, [companyId]);

  return <Context.Provider value={{ leads, setLeads, jobs, setJobs, clients, setClients, events, setEvents, vendors, setVendors, threads, setThreads, meta, assign, saveRecord, deleteLead, adoptLead, loaded }}>{children}</Context.Provider>;
}
export function useCrm() {
  const state = useContext(Context);
  if (!state) throw new Error("CRM screens require CrmProvider");
  return state;
}

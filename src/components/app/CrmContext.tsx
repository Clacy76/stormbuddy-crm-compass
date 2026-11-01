import { createContext, useContext, useEffect, useRef, useState, type Dispatch, type SetStateAction, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { leads as leadSeed, jobs as jobSeed, type Lead, type Job } from "@/lib/demo-data";
import { clientProperties, calendarSeed, vendorSeed, type ClientProperty, type CalendarEvent, type PrivateVendor, type ClientMessage } from "@/lib/crm-demo";

interface CrmState {
  leads: Lead[]; setLeads: Dispatch<SetStateAction<Lead[]>>;
  jobs: Job[]; setJobs: Dispatch<SetStateAction<Job[]>>;
  clients: ClientProperty[]; setClients: Dispatch<SetStateAction<ClientProperty[]>>;
  events: CalendarEvent[]; setEvents: Dispatch<SetStateAction<CalendarEvent[]>>;
  vendors: PrivateVendor[]; setVendors: Dispatch<SetStateAction<PrivateVendor[]>>;
  threads: Record<string, ClientMessage[]>; setThreads: Dispatch<SetStateAction<Record<string, ClientMessage[]>>>;
}
const Context = createContext<CrmState | null>(null);
export function CrmProvider({ children }: { children: ReactNode }) {
  const companyId = useCompany().active.companyId;
  const [leads, setLeads] = useState(leadSeed);
  const [jobs, setJobs] = useState(jobSeed);
  const [clients, setClients] = useState(clientProperties);
  const [events, setEvents] = useState(calendarSeed);
  const [vendors, setVendors] = useState(vendorSeed);
  const [threads, setThreads] = useState<Record<string, ClientMessage[]>>({
    "L-1042": [{ id: "M-1", sender: "client", text: "Hi, could we schedule a roof inspection this week?" }, { id: "M-2", sender: "roofer", text: "Absolutely. We have a Tuesday morning opening." }],
    "L-1041": [{ id: "M-3", sender: "client", text: "Thanks for checking on our home after the storm." }],
  });
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    supabase.from("crm_state").select("data").eq("id", companyId).maybeSingle().then(({ data }) => {
      const d = data?.data as Partial<Record<string, unknown>> | undefined;
      if (d) {
        if (d["leads"]) setLeads(d["leads"] as Lead[]);
        if (d["jobs"]) setJobs(d["jobs"] as Job[]);
        if (d["clients"]) setClients(d["clients"] as ClientProperty[]);
        if (d["events"]) setEvents(d["events"] as CalendarEvent[]);
        if (d["vendors"]) setVendors(d["vendors"] as PrivateVendor[]);
        if (d["threads"]) setThreads(d["threads"] as Record<string, ClientMessage[]>);
      }
      setLoaded(true);
    });
  }, [companyId]);
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => {
      const data = JSON.parse(JSON.stringify({ leads, jobs, clients, events, vendors, threads }));
      supabase.from("crm_state").upsert({ id: companyId, company_id: companyId, data, updated_at: new Date().toISOString() }).then(({ error }) => { if (error) console.error("CRM save failed", error); });
    }, 600);
    return () => clearTimeout(t);
  }, [loaded, leads, jobs, clients, events, vendors, threads]);
  return <Context.Provider value={{ leads, setLeads, jobs, setJobs, clients, setClients, events, setEvents, vendors, setVendors, threads, setThreads }}>{children}</Context.Provider>;
}
export function useCrm() {
  const state = useContext(Context);
  if (!state) throw new Error("CRM screens require CrmProvider");
  return state;
}
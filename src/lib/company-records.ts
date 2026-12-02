import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { useCompany } from "@/lib/company";
import type { DashRole } from "@/lib/dashboard-layout";
import { toast } from "sonner";

export type RecordKind = "schedule" | "campaigns" | "customer_jobs" | "job_costs" | "thresholds" | "purchasing" | "books" | "payroll" | "knock_lists" | "tasks";

/** Mirror of the database rule can_record(): who may read / write each kind. The database is the real gate. */
export function recordAccess(kind: RecordKind, role: DashRole): { read: boolean; write: boolean } {
  const managers: DashRole[] = ["owner", "office", "pm"];
  if (kind === "knock_lists") return { read: true, write: true };
  if (kind === "tasks") return { read: true, write: (["owner", "office", "pm", "sales_manager", "admin"] as DashRole[]).includes(role) };
  if (kind === "job_costs" || kind === "thresholds" || kind === "purchasing") { const ok = managers.includes(role); return { read: ok, write: ok }; }
  if (kind === "schedule" || kind === "customer_jobs" || kind === "campaigns") return { read: true, write: managers.includes(role) };
  const ok = role === "owner" || role === "office";
  return { read: ok, write: ok };
}

export function companyRecordSeed<T>(isSandbox: boolean, sandboxSeed: T, liveSeed?: T): T {
  return isSandbox || liveSeed === undefined ? sandboxSeed : liveSeed;
}

/**
 * One shared record per company (schedule, campaigns, …). Loads from the database,
 * uses fictional seeds only in isolated sandboxes, and saves changes shortly after.
 */
export function useCompanyRecord<T>(kind: RecordKind, seed: T, liveSeed?: T): [T, Dispatch<SetStateAction<T>>, boolean] {
  const { active, userId } = useCompany();
  const [value, setValue] = useState<T>(() => companyRecordSeed(active.isSandbox, seed, liveSeed));
  const [loaded, setLoaded] = useState(false);
  const dirty = useRef(false);
  useEffect(() => {
    let alive = true;
    setLoaded(false); dirty.current = false;
    setValue(companyRecordSeed(active.isSandbox, seed, liveSeed));
    supabase.from("company_records").select("data").eq("company_id", active.companyId).eq("kind", kind).maybeSingle().then(({ data, error }) => {
      if (!alive) return;
      if (error) { toast.error("Could not load this company record. Your previous screen data is not shown as current."); return; }
      setValue(data?.data ? data.data as T : companyRecordSeed(active.isSandbox, seed, liveSeed));
      setLoaded(true);
    });
    return () => { alive = false; };
  }, [active.companyId, active.isSandbox, kind]);
  useEffect(() => {
    if (!loaded || !dirty.current) return;
    const t = setTimeout(() => {
      if(!navigator.onLine){toast.error('Offline: changes are not saved. Keep this screen open and reconnect before saving again.');return;}
      supabase.from("company_records").upsert({ company_id: active.companyId, kind, data: value as unknown as NonNullable<Json>, updated_at: new Date().toISOString(), updated_by: userId })
        .then(({ error }) => { if (error) {console.error(`Save ${kind} failed`, error.message);toast.error('Changes were not saved. Keep this screen open and retry while connected.');} });
    }, 500);
    return () => clearTimeout(t);
  }, [value, loaded, kind, active.companyId, userId]);
  const canWrite = recordAccess(kind, active.role).write;
  const set: Dispatch<SetStateAction<T>> = (v) => {
    if (!canWrite) { toast.error("Your role can view this but not change it."); return; }
    dirty.current = true; setValue(v);
  };
  return [value, set, loaded];
}

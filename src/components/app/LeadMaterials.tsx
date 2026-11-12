import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Package } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { WbSlip } from "@/components/app/WorkbenchKit";

type Row = { id: string; po: string; supplier: string; status: string; qxo_state: string | null; created_at: string; delivery_date: string | null; method: string; items: unknown };
const label = (o: Row) => o.supplier === "QXO" && o.qxo_state && o.qxo_state !== "draft"
  ? ({ submitting: "Sending…", confirmed: "Confirmed by QXO", unknown: "Needs checking with QXO", rejected: "Not accepted by QXO" } as Record<string, string>)[o.qxo_state] ?? o.qxo_state
  : o.status === "draft" || !o.status ? "Draft · not sent" : o.status;

/** Material orders saved on this lead's job (same material_orders rows used by Material Order and QXO pages). */
export function LeadMaterials({ jobId, squares, canCreateJob, onHandOff, className = "" }: { jobId: string | null; squares: number | null; canCreateJob: boolean; onHandOff: () => void; className?: string }) {
  const { active } = useCompany();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [denied, setDenied] = useState(false);
  useEffect(() => {
    if (!jobId || !active?.companyId) { setRows([]); return; }
    supabase.from("material_orders").select("id, po, supplier, status, qxo_state, created_at, delivery_date, method, items").eq("company_id", active.companyId).eq("job_rec_id", jobId).order("created_at", { ascending: false }).limit(10)
      .then(({ data, error }) => { if (error) setDenied(true); setRows((data ?? []) as Row[]); });
  }, [jobId, active?.companyId]);
  const search = { job: jobId ?? undefined, squares: squares ?? undefined };
  return <WbSlip title="Materials & orders" className={`wbk-order ${className}`} actions={jobId ? <Link to="/dashboard/materials" search={search} className="wbk-btn wbk-btn-solid"><Package className="h-4 w-4" />New order</Link> : undefined}>
    {!jobId ? <div className="space-y-2 text-sm">
      <p>Material orders are saved on a job. This lead doesn't have a job yet.</p>
      {canCreateJob ? <button type="button" className="wbk-btn" onClick={onHandOff}>Review & hand off to production…</button> : <p className="wbk-muted">The office creates the job once the contract is signed.</p>}
    </div> : rows === null ? <p className="wbk-muted">Loading orders…</p> : denied ? <p className="wbk-muted">Your role can't view material orders.</p> : rows.length === 0 ? <p className="wbk-muted">No material orders on job {jobId} yet.</p> :
      <ul className="space-y-1.5 text-sm">{rows.map((o) => <li key={o.id} className="wbk-row flex-wrap">
        <span className="min-w-0 flex-1"><b>{o.po}</b> · {o.supplier}<span className="block wbk-muted text-xs">{Array.isArray(o.items) ? o.items.length : 0} items · {o.method}{o.delivery_date ? ` · ${o.delivery_date}` : ""} · saved {new Date(o.created_at).toLocaleDateString()}</span></span>
        <span className="wbk-order-state">{label(o)}</span>
      </li>)}</ul>}
    <p className="mt-2 text-xs wbk-muted">Drafts are never sent automatically. QXO sends only after you confirm on the QXO page; SRS and ABC Supply aren't connected, so their orders stay drafts.</p>
    {jobId && <p className="mt-1 text-xs"><Link to="/dashboard/qxo" search={{ job: jobId }} className="wbk-link">Order through QXO »</Link></p>}
  </WbSlip>;
}

import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useCrm } from "@/components/app/CrmContext";
import { usePerms } from "@/lib/dash-role";
import { useCompany } from "@/lib/company";
import { getProductionHandoffs } from "@/lib/production.functions";
import type { Lead } from "@/lib/demo-data";
import { appointmentsForLead } from "@/lib/appointments";

/** Lead → appointment → property inspection → measurements → estimate → proposal → signature → production → commission. */
export function SalesWorkflow({ lead, hasReport, hasMeasurements, hasEstimate, hasProposal, docSigned }: { lead: Lead; hasReport: boolean; hasMeasurements: boolean; hasEstimate: boolean; hasProposal: boolean; docSigned: boolean }) {
  const { events, jobs, leads } = useCrm();
  const { active } = useCompany();
  const listHandoffs = useServerFn(getProductionHandoffs);
  const [productionApproved, setProductionApproved] = useState(false);
  const perms = usePerms();
  const hasAppt = appointmentsForLead(events, lead, leads).length > 0;
  const job = jobs.find((j) => j.address === lead.address);
  useEffect(() => {
    setProductionApproved(false);
    if (!job) return;
    void listHandoffs({ data: { companyId: active.companyId } }).then((result) => {
      setProductionApproved(result.handoffs.some((handoff) => handoff.job_rec_id === job.id && handoff.status === "approved"));
    }).catch(() => setProductionApproved(false));
  }, [active.companyId, job, listHandoffs]);
  const steps: { label: string; done: boolean; action: React.ReactNode }[] = [
    { label: "Lead", done: true, action: null },
    { label: "Appointment", done: hasAppt, action: <Link className="text-primary underline" to="/dashboard/calendar" search={{ new: true, lead: lead.id, category: "Inspection" }}>Schedule</Link> },
    { label: "Property Inspection", done: hasReport, action: <Link className="text-primary underline" to="/dashboard/health-reports" search={{ lead: lead.id, new: true }}>Create</Link> },
    { label: "Measurements", done: hasMeasurements, action: <Link className="text-primary underline" to="/dashboard/leads/$leadId" params={{ leadId: lead.id }} search={{ measurements: true }}>Roof measurement</Link> },
    { label: "Estimate", done: hasEstimate, action: <Link className="text-primary underline" to="/dashboard/estimates" search={{ new: true, lead: lead.id }}>Estimate</Link> },
    { label: "Proposal", done: hasProposal, action: <Link className="text-primary underline" to="/dashboard/proposals" search={{ lead: lead.id }}>Proposals</Link> },
    { label: "Signature", done: docSigned, action: <Link className="text-primary underline" to="/dashboard/agreements">Agreement</Link> },
    { label: "Production", done: productionApproved, action: job ? <Link className="text-primary underline" to="/dashboard/production">Review production handoff</Link> : perms("jobs", "create") === "none" ? <span className="text-muted-foreground">Office creates the job</span> : <span className="text-muted-foreground">Create the job below, then use Ready for Production</span> },
    { label: "Commission", done: false, action: <Link className="text-primary underline" to="/dashboard/accounting">My pay</Link> },
  ];
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="font-display text-sm font-bold text-ink">{lead.name} · {lead.address}</p>
      <ol className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-9">
        {steps.map((s, i) => <li key={s.label} className={`rounded-md border p-2 text-xs ${s.done ? "border-primary/40 bg-primary/5" : "border-border"}`}>
          <p className="flex items-center gap-1 font-semibold">{s.done ? <Check className="h-3 w-3 text-primary" /> : <span className="text-muted-foreground">{i + 1}.</span>}{s.label}</p>
          <div className="mt-1">{s.action}</div>
        </li>)}
      </ol>
      <p className="mt-2 text-xs text-muted-foreground">Pricing exceptions and discounts need manager approval.</p>
    </div>
  );
}

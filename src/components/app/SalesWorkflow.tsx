import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { useCrm } from "@/components/app/CrmContext";
import { usePerms } from "@/lib/dash-role";
import { useCompany } from "@/lib/company";
import { getProductionHandoffs } from "@/lib/production.functions";
import type { Lead } from "@/lib/demo-data";

/** Lead → appointment → health report → measurements → estimate → proposal → signature → production → commission. */
export function SalesWorkflow({ lead, hasReport, hasMeasurements, hasProposal, docSigned }: { lead: Lead; hasReport: boolean; hasMeasurements: boolean; hasProposal: boolean; docSigned: boolean }) {
  const { events, jobs } = useCrm();
  const { active } = useCompany();
  const listHandoffs = useServerFn(getProductionHandoffs);
  const [productionApproved, setProductionApproved] = useState(false);
  const perms = usePerms();
  const hasAppt = events.some((e) => e.client === lead.name);
  const job = jobs.find((j) => j.address === lead.address);
  const steps: { label: string; done: boolean; action: React.ReactNode }[] = [
    { label: "Lead", done: true, action: null },
    { label: "Appointment", done: hasAppt, action: <Link className="text-primary underline" to="/dashboard/calendar">Schedule</Link> },
    { label: "Health report", done: hasReport, action: <Link className="text-primary underline" to="/dashboard/health-reports" search={{ lead: lead.id }}>Create</Link> },
    { label: "Measurements", done: hasMeasurements, action: <Link className="text-primary underline" to="/dashboard/leads/$leadId" params={{ leadId: lead.id }} search={{ measurements: true }}>Roof measurement</Link> },
    { label: "Estimate", done: hasProposal, action: <Link className="text-primary underline" to="/dashboard/buddyscope" search={{ address: lead.address }}>Estimate</Link> },
    { label: "Proposal", done: hasProposal, action: <Link className="text-primary underline" to="/dashboard/proposals">Proposals</Link> },
    { label: "Signature", done: signed, action: <Link className="text-primary underline" to="/dashboard/agreements">Agreement</Link> },
    { label: "Production", done: !!job, action: !job && perms("jobs", "create") === "none" ? <span className="text-muted-foreground">Office creates the job</span> : !job ? <Button size="sm" variant="link" className="h-auto p-0" onClick={() => {
      setJobs((p) => [{ id: `J-${Date.now().toString().slice(-5)}`, customer: lead.name, address: lead.address, type: "Roof replacement", stage: 0, crew: "Unassigned", value: lead.value, start: "TBD" }, ...p]);
      setLeads((p) => p.map((x) => (x.id === lead.id ? { ...x, status: "Won" } : x)));
      toast.success("Handed off to production");
    }}>Hand off</Button> : <Link className="text-primary underline" to="/dashboard/jobs">View job</Link> },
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

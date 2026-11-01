import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CheckCircle2, Circle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { demoPageMeta } from "@/lib/page-meta";
import { customerJobSeed, customerView, MILESTONES, type CustomerJob } from "@/lib/phase2";
import { useCompanyRecord, recordAccess } from "@/lib/company-records";
import { useDashRole } from "@/lib/dash-role";
import { Restricted } from "@/components/app/P2";
import { PageHead, Panel } from "@/components/app/P2";

export const Route = createFileRoute("/_authenticated/dashboard/customer-progress")({
  head: () => demoPageMeta("Customer Progress", "Share project milestones with homeowners — without exposing costs or margins."),
  component: CustomerProgress,
});

function CustomerProgress() {
  const [jobs, setJobs] = useCompanyRecord<CustomerJob[]>("customer_jobs", customerJobSeed);
  const [preview, setPreview] = useState(jobs[0]?.jobId ?? "");
  const set = (id: string, f: (j: CustomerJob) => CustomerJob) => setJobs((l) => l.map((j) => (j.jobId === id ? f(j) : j)));
  const shown = jobs.find((j) => j.jobId === preview);
  const view = shown ? customerView(shown) : null;
  return (
    <div className="flex flex-col gap-4">
      <PageHead title="Customer Progress" sub="You choose what each customer sees. Costs, margins and commissions are never shared." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Contractor controls">
          <ul className="space-y-3">
            {jobs.map((j) => (
              <li key={j.jobId} className="rounded-md border border-border p-3 text-sm">
                <p className="font-semibold">{j.jobId} · {j.customer}</p>
                <p className="text-xs text-muted-foreground">Now: {MILESTONES[j.reached] ?? "Closed out"}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={j.reached >= MILESTONES.length} onClick={() => { set(j.jobId, (x) => ({ ...x, reached: x.reached + 1 })); toast.success(`${j.customer}: "${MILESTONES[j.reached]}" marked done`); }}>Complete current step</Button>
                  {(["documents", "invoices", "appointments"] as const).map((k) => (
                    <label key={k} className="flex items-center gap-1 text-xs"><input type="checkbox" checked={j.share[k]} onChange={(e) => set(j.jobId, (x) => ({ ...x, share: { ...x.share, [k]: e.target.checked } }))} />Share {k}</label>
                  ))}
                  <Button size="sm" variant="ghost" onClick={() => setPreview(j.jobId)}>Preview</Button>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">Text/email updates to customers aren't connected yet.</p>
        </Panel>
        {view && (
          <Panel title={`What the customer sees · ${view.address}`}>
            <ol className="space-y-1">{view.milestones.map((m) => <li key={m.name} className={`flex items-center gap-2 text-sm ${m.current ? "font-bold text-ink-primary" : m.done ? "" : "text-muted-foreground"}`}>{m.done ? <CheckCircle2 className="h-4 w-4 text-success" /> : <Circle className="h-4 w-4" />}{m.name}</li>)}</ol>
            <p className="mt-3 text-xs text-muted-foreground">Shared: {[view.documents && "documents", view.invoices && "invoices", view.appointments && "appointments"].filter(Boolean).join(", ") || "milestones only"}</p>
          </Panel>
        )}
      </div>
    </div>
  );
}

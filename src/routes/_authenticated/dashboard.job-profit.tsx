import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, Lightbulb } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { demoPageMeta } from "@/lib/page-meta";
import { money } from "@/lib/finance-data";
import { budgetAlerts, DEFAULT_THRESHOLDS, jobCostSeed, jobProfit, profitTips, type Thresholds, type JobCost } from "@/lib/phase2";
import { useCompanyRecord, recordAccess } from "@/lib/company-records";
import { useDashRole } from "@/lib/dash-role";
import { Restricted } from "@/components/app/P2";
import { Kpi, PageHead, Panel, pct } from "@/components/app/P2";

export const Route = createFileRoute("/_authenticated/dashboard/job-profit")({
  head: () => demoPageMeta("Job Profitability", "Contract value, costs, margin and budget alerts for every roofing job."),
  component: JobProfit,
});

function JobProfit() {
  const role = useDashRole();
  if (!recordAccess("job_costs", role).read) return <Restricted what="job costs and margins" />;
  return <JobProfitInner />;
}

function JobProfitInner() {
  const [t, setT] = useCompanyRecord<Thresholds>("thresholds", DEFAULT_THRESHOLDS);
  const [costs] = useCompanyRecord<JobCost[]>("job_costs", jobCostSeed, []);
  const rows = costs.map((j) => ({ j, p: jobProfit(j), alerts: budgetAlerts(j, t), tips: profitTips(j) }));
  const total = rows.reduce((a, r) => ({ c: a.c + r.p.current, profit: a.profit + r.p.profit, out: a.out + r.p.outstanding }), { c: 0, profit: 0, out: 0 });
  const num = (k: keyof Thresholds) => (e: React.ChangeEvent<HTMLInputElement>) => setT({ ...t, [k]: Number(e.target.value) || 0 });
  return (
    <div className="flex flex-col gap-4">
      <PageHead title="Job Profitability" sub="Current contract = original + approved change orders. Profit = current contract − forecast costs." />
      <div className="grid gap-3 sm:grid-cols-4">
        <Kpi label="Contract value" value={money(total.c)} />
        <Kpi label="Projected gross profit" value={money(total.profit)} />
        <Kpi label="Projected margin" value={pct(total.c ? (total.profit / total.c) * 100 : null)} />
        <Kpi label="Customer balances" value={money(total.out)} note="Invoiced, not collected" />
      </div>
      <Panel title="Alert thresholds">
        <div className="flex flex-wrap gap-3 text-xs">
          <label>Warn at % of budget<Input type="number" aria-label="Warn threshold" value={t.warn} onChange={num("warn")} className="h-8 w-24" /></label>
          <label>Critical at %<Input type="number" aria-label="Critical threshold" value={t.critical} onChange={num("critical")} className="h-8 w-24" /></label>
          <label>Target margin %<Input type="number" aria-label="Target margin" value={t.targetMargin} onChange={num("targetMargin")} className="h-8 w-24" /></label>
        </div>
      </Panel>
      {rows.map(({ j, p, alerts, tips }) => (
        <Panel key={j.id} title={`${j.id} · ${j.customer} · ${j.address}`}>
          <Table>
            <TableHeader><TableRow><TableHead>Item</TableHead><TableHead>Estimate</TableHead><TableHead>Actual</TableHead></TableRow></TableHeader>
            <TableBody>
              <TableRow><TableCell>Original contract / change orders</TableCell><TableCell>{money(j.original)}</TableCell><TableCell>+{money(j.changeOrders)} = <b>{money(p.current)}</b></TableCell></TableRow>
              <TableRow><TableCell>Materials</TableCell><TableCell>{money(j.estMaterials)}</TableCell><TableCell>{money(j.actMaterials)}</TableCell></TableRow>
              <TableRow><TableCell>Labor</TableCell><TableCell>{money(j.estLabor)}</TableCell><TableCell>{money(j.actLabor)}</TableCell></TableRow>
              <TableRow><TableCell>Subcontractors · commissions · permits/misc</TableCell><TableCell>—</TableCell><TableCell>{money(j.subs)} · {money(j.commissions)} · {money(j.permits)}</TableCell></TableRow>
              <TableRow><TableCell>Actual direct / committed / remaining forecast</TableCell><TableCell>—</TableCell><TableCell>{money(p.actual)} / {money(j.committed)} / {money(j.remaining)}</TableCell></TableRow>
              <TableRow><TableCell className="font-semibold">Projected gross profit · margin</TableCell><TableCell>—</TableCell><TableCell className="font-semibold">{money(p.profit)} · {pct(p.margin)}</TableCell></TableRow>
              <TableRow><TableCell>Invoiced / collected / outstanding</TableCell><TableCell>—</TableCell><TableCell>{money(j.invoiced)} / {money(j.collected)} / {money(p.outstanding)}</TableCell></TableRow>
            </TableBody>
          </Table>
          {alerts.length > 0 && <ul className="mt-3 space-y-1">{alerts.map((a) => <li key={a.text} className={`flex items-center gap-2 text-sm ${a.level === "critical" ? "text-destructive" : "text-warning-ink"}`}><AlertTriangle className="h-4 w-4" />{a.text}</li>)}</ul>}
          {tips.length > 0 && <ul className="mt-2 space-y-1">{tips.map((x) => <li key={x} className="flex items-center gap-2 text-sm"><Lightbulb className="h-4 w-4 text-ink-primary" />{x}</li>)}</ul>}
        </Panel>
      ))}
    </div>
  );
}

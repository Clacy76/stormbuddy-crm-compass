import { createFileRoute } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Kpi, PageHead, Panel, pct } from "@/components/app/P2";
import { useCrm } from "@/components/app/CrmContext";
import { demoPageMeta } from "@/lib/page-meta";
import type { LeadStatus } from "@/lib/demo-data";

export const Route = createFileRoute("/_authenticated/dashboard/analytics")({
  head: () => demoPageMeta("System Analytics", "Real lead, job and pipeline metrics from your accessible company records."),
  component: AnalyticsPage,
});

const money = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
const statuses: LeadStatus[] = ["New", "Contacted", "Inspection", "Proposal", "Won", "Lost"];

function AnalyticsPage() {
  const { leads, jobs, loaded } = useCrm();
  const month = new Date().toISOString().slice(0, 7);
  const monthlyLeads = leads.filter((lead) => lead.created.startsWith(month)).length;
  const won = leads.filter((lead) => lead.status === "Won").length;
  const lost = leads.filter((lead) => lead.status === "Lost").length;
  const activeJobs = jobs.filter((job) => job.stage < 5);
  const valuedJobs = jobs.filter((job) => job.value > 0);
  const averageJob = valuedJobs.length ? valuedJobs.reduce((sum, job) => sum + job.value, 0) / valuedJobs.length : null;
  const pipeline = activeJobs.reduce((sum, job) => sum + job.value, 0);
  const closeRate = won + lost ? (won / (won + lost)) * 100 : null;

  const exportCsv = () => {
    const rows = [
      ["Metric", "Value"],
      ["Leads this month", monthlyLeads],
      ["Decided-lead close rate", closeRate == null ? "Not enough outcomes" : `${closeRate.toFixed(1)}%`],
      ["Average job value", averageJob == null ? "No valued jobs" : averageJob.toFixed(2)],
      ["Active job pipeline", pipeline.toFixed(2)],
      ...statuses.map((status) => [`Leads: ${status}`, leads.filter((lead) => lead.status === status).length]),
    ];
    const text = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `stormbuddy-analytics-${month}.csv`; anchor.click(); URL.revokeObjectURL(url);
    toast.success("Analytics CSV downloaded");
  };

  return <div className="space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><PageHead title="System Analytics" sub="Only saved leads and jobs you are allowed to read are included. Response time is not shown until message timing is available." /><Button variant="outline" disabled={!loaded} onClick={exportCsv}><Download />{loaded ? "Export CSV" : "Loading records…"}</Button></div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Kpi label="Close rate" value={pct(closeRate)} note={`${won} won · ${lost} lost`} />
      <Kpi label="Average job value" value={averageJob == null ? "—" : money(averageJob)} note={`${valuedJobs.length} valued jobs`} />
      <Kpi label="Leads this month" value={String(monthlyLeads)} note={month} />
      <Kpi label="Active job pipeline" value={money(pipeline)} note={`${activeJobs.length} active jobs`} />
    </div>
    <Panel title="Lead pipeline">
      <Table><TableHeader><TableRow><TableHead>Status</TableHead><TableHead>Leads</TableHead><TableHead>Estimated lead value</TableHead></TableRow></TableHeader>
        <TableBody>{statuses.map((status) => { const rows = leads.filter((lead) => lead.status === status); return <TableRow key={status}><TableCell>{status}</TableCell><TableCell>{rows.length}</TableCell><TableCell>{money(rows.reduce((sum, lead) => sum + lead.value, 0))}</TableCell></TableRow>; })}</TableBody>
      </Table>
      {leads.length === 0 && <p className="mt-3 text-sm text-muted-foreground">No leads yet. Add a lead to start building your company analytics.</p>}
    </Panel>
  </div>;
}

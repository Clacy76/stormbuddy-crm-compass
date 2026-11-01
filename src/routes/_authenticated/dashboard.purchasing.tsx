import { createFileRoute } from "@tanstack/react-router";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { demoPageMeta } from "@/lib/page-meta";
import { money } from "@/lib/finance-data";
import { poSeed, purchasingSummary, type PurchaseOrder } from "@/lib/phase2";
import { Kpi, PageHead, Panel, Restricted } from "@/components/app/P2";
import { useCompanyRecord, recordAccess } from "@/lib/company-records";
import { useDashRole } from "@/lib/dash-role";

export const Route = createFileRoute("/_authenticated/dashboard/purchasing")({
  head: () => demoPageMeta("Purchasing", "Material spend by job and supplier, with orders that run over estimate."),
  component: Purchasing,
});

function Purchasing() {
  const role = useDashRole();
  if (!recordAccess("purchasing", role).read) return <Restricted what="purchasing" />;
  return <PurchasingInner />;
}

function PurchasingInner() {
  const [orders] = useCompanyRecord<PurchaseOrder[]>("purchasing", poSeed);
  const s = purchasingSummary(orders);
  return (
    <div className="flex flex-col gap-4">
      <PageHead title="Purchasing" sub="Material orders from QXO, SRS, ABC Supply and other suppliers. Live supplier pricing isn't connected yet." />
      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Ordered" value={money(s.total)} />
        <Kpi label="Over estimate" value={String(s.overEstimate.length)} note="orders" />
        <Kpi label="Delayed" value={String(orders.filter((p) => p.status === "Delayed").length)} note="deliveries" />
      </div>
      <Panel title="Orders">
        <Table>
          <TableHeader><TableRow><TableHead>PO</TableHead><TableHead>Job</TableHead><TableHead>Supplier</TableHead><TableHead>Materials</TableHead><TableHead>Estimate</TableHead><TableHead>Ordered</TableHead><TableHead>Variance</TableHead><TableHead>Status</TableHead><TableHead>Delivery</TableHead></TableRow></TableHeader>
          <TableBody>{orders.map((p) => (
            <TableRow key={p.id}>
              <TableCell>{p.id}</TableCell><TableCell>{p.jobId}</TableCell><TableCell>{p.supplier}</TableCell><TableCell className="text-xs">{p.items}</TableCell>
              <TableCell>{money(p.estimate)}</TableCell><TableCell>{money(p.ordered)}</TableCell>
              <TableCell className={p.ordered > p.estimate ? "text-destructive" : ""}>{money(p.ordered - p.estimate)}</TableCell>
              <TableCell><Badge variant={p.status === "Delayed" ? "destructive" : "outline"}>{p.status}</Badge></TableCell><TableCell>{p.delivery}</TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
      </Panel>
      <Panel title="By supplier">
        <Table>
          <TableHeader><TableRow><TableHead>Supplier</TableHead><TableHead>Orders</TableHead><TableHead>Spend</TableHead><TableHead>vs. estimate</TableHead></TableRow></TableHeader>
          <TableBody>{Object.entries(s.bySupplier).map(([k, v]) => <TableRow key={k}><TableCell>{k}</TableCell><TableCell>{v.orders}</TableCell><TableCell>{money(v.spend)}</TableCell><TableCell>{money(v.variance)}</TableCell></TableRow>)}</TableBody>
        </Table>
      </Panel>
    </div>
  );
}
